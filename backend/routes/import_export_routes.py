"""CSV bulk-import + Excel/CSV export for transactions."""
import io
import csv
from datetime import datetime, timezone
from typing import Optional, List
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, Request
from fastapi.responses import StreamingResponse
from openpyxl import Workbook

from db import earnings, expenses, payables, receivables
from models import (
    Earning, Expense, Payable, Receivable,
    EarningCreate, ExpenseCreate, PayableCreate, ReceivableCreate,
)
from auth import require_any, require_admin, branch_scope_for, UserPublic
from audit import log_action


router = APIRouter(tags=["import-export"])

_TX_COLS = {
    "earning":    (earnings, Earning, EarningCreate),
    "expense":    (expenses, Expense, ExpenseCreate),
    "payable":    (payables, Payable, PayableCreate),
    "receivable": (receivables, Receivable, ReceivableCreate),
}

CSV_FIELDS = {
    "earning":    ["date","time","company_id","branch_code","purpose","client_name","country","currency","amount","payment_mode","ref_no","notes"],
    "expense":    ["date","time","company_id","branch_code","category","purpose","vendor","currency","amount","payment_mode","ref_no","notes"],
    "payable":    ["date","company_id","branch_code","vendor","purpose","currency","amount","due_date","status","paid_amount","ref_no","notes"],
    "receivable": ["date","company_id","branch_code","client_name","purpose","currency","amount","due_date","status","received_amount","ref_no","notes"],
}


@router.get("/api/import-templates/{kind}.csv")
async def template_csv(kind: str, _: UserPublic = Depends(require_any)):
    if kind not in CSV_FIELDS:
        raise HTTPException(400, "Invalid kind")
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(CSV_FIELDS[kind])
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={kind}_template.csv"},
    )


@router.post("/api/{kind}s/import")
async def import_csv(kind: str, request: Request, file: UploadFile = File(...),
                     user: UserPublic = Depends(require_any)):
    if kind not in _TX_COLS:
        raise HTTPException(400, "Invalid kind")
    col_fn, model_cls, create_cls = _TX_COLS[kind]
    content = (await file.read()).decode("utf-8-sig")
    reader = csv.DictReader(io.StringIO(content))

    # Cache existing company ids for validation
    from db import companies as companies_col
    company_ids = {c["id"] async for c in companies_col().find({}, {"id": 1})}

    inserted, errors = 0, []
    for i, row in enumerate(reader, start=2):  # row 1 is the header
        try:
            row = {k.strip(): (v.strip() if isinstance(v, str) else v) for k, v in row.items() if k}
            # Coerce numerics
            for f in ("amount", "paid_amount", "received_amount"):
                if f in row and row[f]:
                    row[f] = float(row[f])
            # Validate company_id refers to a real company
            if row.get("company_id") not in company_ids:
                raise ValueError(f"unknown company_id '{row.get('company_id')}'")
            # Branch scoping for non-super-admins
            if user.role != "super_admin" and user.branch_code and row.get("branch_code") != user.branch_code:
                raise ValueError(f"branch_code must be {user.branch_code}")

            payload = create_cls(**row)
            item = model_cls(created_by=user.id, **payload.model_dump())
            doc = item.model_dump()
            await col_fn().insert_one(doc)
            doc.pop("_id", None)
            inserted += 1
        except Exception as e:
            errors.append({"row": i, "error": str(e), "data": row})

    await log_action("bulk_import", kind, None, user, request,
                     summary=f"Imported {inserted} {kind}s (errors={len(errors)})")
    return {"inserted": inserted, "errors": errors}


# ---- Exports ---------------------------------------------------------------
async def _query_records(kind: str, params: dict, user: UserPublic) -> list:
    col_fn, _, _ = _TX_COLS[kind]
    q: dict = {}
    s = branch_scope_for(user)
    if s: q["branch_code"] = s
    for k in ("company_id", "branch_code", "status"):
        if params.get(k): q[k] = params[k]
    if params.get("date_from") or params.get("date_to"):
        d = {}
        if params.get("date_from"): d["$gte"] = params["date_from"]
        if params.get("date_to"): d["$lte"] = params["date_to"]
        q["date"] = d
    return await col_fn().find(q, {"_id": 0}).sort("date", -1).limit(5000).to_list(5000)


@router.get("/api/{kind}s/export.xlsx")
async def export_xlsx(kind: str, user: UserPublic = Depends(require_admin),
                      company_id: Optional[str] = None,
                      branch_code: Optional[str] = None,
                      status: Optional[str] = None,
                      date_from: Optional[str] = None,
                      date_to: Optional[str] = None):
    if kind not in _TX_COLS:
        raise HTTPException(400, "Invalid kind")
    rows = await _query_records(kind, {
        "company_id": company_id, "branch_code": branch_code, "status": status,
        "date_from": date_from, "date_to": date_to,
    }, user)
    wb = Workbook()
    ws = wb.active
    ws.title = kind.title()
    headers = CSV_FIELDS[kind] + ["approval_status", "id"]
    ws.append(headers)
    for r in rows:
        ws.append([r.get(h) for h in headers])
    # Bold header
    for c in ws[1]:
        c.font = c.font.copy(bold=True)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={kind}s_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M')}.xlsx"},
    )


@router.get("/api/reports/pnl.xlsx")
async def pnl_xlsx(user: UserPublic = Depends(require_admin),
                   period: str = "monthly",
                   company_id: Optional[str] = None,
                   branch_code: Optional[str] = None,
                   date_from: Optional[str] = None,
                   date_to: Optional[str] = None):
    from routes.misc_routes import pnl_report
    data = await pnl_report(
        user=user, period=period, company_id=company_id, branch_code=branch_code,
        date_from=date_from, date_to=date_to,
    )
    wb = Workbook()
    ws = wb.active
    ws.title = "P&L"
    ws.append(["Period", "Revenue", "Expense", "Profit"])
    for r in data.get("rows", []):
        ws.append([r["period"], r["revenue"], r["expense"], r["profit"]])
    t = data.get("totals", {})
    ws.append([])
    ws.append(["TOTAL", t.get("revenue", 0), t.get("expense", 0), t.get("profit", 0)])
    for c in ws[1]:
        c.font = c.font.copy(bold=True)
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename=pnl_{period}_{datetime.now(timezone.utc).strftime('%Y%m%d')}.xlsx"},
    )
