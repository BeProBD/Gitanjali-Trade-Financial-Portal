"""Reports, notifications, audit log read, Cloudinary signature."""
from typing import Optional, List
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Body

from db import earnings, expenses, payables, receivables, audit_logs, notifications, companies, branches
from auth import require_any, require_admin, require_super_admin, branch_scope_for
from models import UserPublic
from cloudinary_utils import generate_signed_params, is_configured, destroy as cloud_destroy
from audit import log_action


router = APIRouter(tags=["misc"])


# ----------------------------------------------------------------------------
# Reports
# ----------------------------------------------------------------------------
@router.get("/api/reports/pnl")
async def pnl_report(
    user: UserPublic = Depends(require_admin),
    period: str = Query("monthly", pattern="^(daily|weekly|monthly|quarterly|yearly)$"),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
):
    """Profit & Loss report aggregated by period."""
    base: dict = {}
    s = branch_scope_for(user)
    if s: base["branch_code"] = s
    if company_id: base["company_id"] = company_id
    if branch_code: base["branch_code"] = branch_code
    if date_from or date_to:
        date_q = {}
        if date_from: date_q["$gte"] = date_from
        if date_to: date_q["$lte"] = date_to
        base["date"] = date_q

    group_expr = {
        "daily":     {"$substr": ["$date", 0, 10]},
        "weekly":    {"$substr": ["$date", 0, 10]},
        "monthly":   {"$substr": ["$date", 0, 7]},
        "quarterly": {"$substr": ["$date", 0, 7]},
        "yearly":    {"$substr": ["$date", 0, 4]},
    }[period]

    async def _bucket(col):
        out = {}
        async for row in col().aggregate([
            {"$match": base},
            {"$group": {"_id": group_expr, "total": {"$sum": "$amount"}, "count": {"$sum": 1}}},
        ]):
            out[row["_id"]] = {"total": float(row["total"]), "count": int(row["count"])}
        return out

    rev = await _bucket(earnings)
    exp = await _bucket(expenses)
    keys = sorted(set(list(rev.keys()) + list(exp.keys())))
    rows = []
    total_rev = total_exp = 0.0
    for k in keys:
        r = rev.get(k, {"total": 0, "count": 0})["total"]
        e = exp.get(k, {"total": 0, "count": 0})["total"]
        total_rev += r
        total_exp += e
        rows.append({"period": k, "revenue": r, "expense": e, "profit": r - e})
    return {
        "period": period,
        "rows": rows,
        "totals": {
            "revenue": total_rev,
            "expense": total_exp,
            "profit": total_rev - total_exp,
        },
    }


@router.get("/api/reports/cashflow")
async def cashflow_report(user: UserPublic = Depends(require_admin),
                          company_id: Optional[str] = None,
                          branch_code: Optional[str] = None,
                          months: int = 6):
    """Simple cash flow series: inflow (earnings + receivables collected) - outflow."""
    base: dict = {}
    s = branch_scope_for(user)
    if s: base["branch_code"] = s
    if company_id: base["company_id"] = company_id
    if branch_code: base["branch_code"] = branch_code

    async def _by_month(col, field="amount"):
        out = {}
        async for row in col().aggregate([
            {"$match": base},
            {"$group": {"_id": {"$substr": ["$date", 0, 7]}, "total": {"$sum": f"${field}"}}},
        ]):
            out[row["_id"]] = float(row["total"])
        return out

    earn = await _by_month(earnings)
    exp = await _by_month(expenses)
    recv = await _by_month(receivables, field="received_amount")
    pay = await _by_month(payables, field="paid_amount")

    keys = sorted(set(list(earn.keys()) + list(exp.keys()) + list(recv.keys()) + list(pay.keys())))[-months:]
    rows = []
    for k in keys:
        inflow = earn.get(k, 0) + recv.get(k, 0)
        outflow = exp.get(k, 0) + pay.get(k, 0)
        rows.append({"period": k, "inflow": inflow, "outflow": outflow, "net": inflow - outflow})
    return {"rows": rows}


# ----------------------------------------------------------------------------
# Notifications
# ----------------------------------------------------------------------------
@router.get("/api/notifications")
async def list_notifications(user: UserPublic = Depends(require_any),
                             limit: int = 50, unread_only: bool = False):
    q = {"$or": [{"user_id": None}, {"user_id": user.id}]}
    if unread_only:
        q["is_read"] = False
    docs = await notifications().find(q, {"_id": 0}).sort("created_at", -1).limit(limit).to_list(limit)
    unread = await notifications().count_documents({**q, "is_read": False})
    return {"items": docs, "unread": unread}


@router.post("/api/notifications/{nid}/read")
async def mark_read(nid: str, user: UserPublic = Depends(require_any)):
    await notifications().update_one({"id": nid}, {"$set": {"is_read": True}})
    return {"ok": True}


@router.post("/api/notifications/mark-all-read")
async def mark_all_read(user: UserPublic = Depends(require_any)):
    await notifications().update_many(
        {"$or": [{"user_id": None}, {"user_id": user.id}]},
        {"$set": {"is_read": True}},
    )
    return {"ok": True}


# ----------------------------------------------------------------------------
# Audit logs (Super Admin only)
# ----------------------------------------------------------------------------
@router.get("/api/audit-logs")
async def list_audit(user=Depends(require_super_admin),
                     skip: int = 0, limit: int = Query(100, le=500),
                     entity_type: Optional[str] = None, action: Optional[str] = None):
    q: dict = {}
    if entity_type: q["entity_type"] = entity_type
    if action: q["action"] = action
    total = await audit_logs().count_documents(q)
    docs = await audit_logs().find(q, {"_id": 0}).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    return {"total": total, "items": docs, "skip": skip, "limit": limit}


# ----------------------------------------------------------------------------
# Cloudinary signature
# ----------------------------------------------------------------------------
@router.get("/api/uploads/signature")
async def cloudinary_signature(
    folder: str = Query("uploads/general"),
    resource_type: str = Query("auto"),
    user: UserPublic = Depends(require_any),
):
    if not is_configured():
        raise HTTPException(503, "Cloudinary not configured on the server")
    allowed_prefixes = ("uploads/",)
    if not folder.startswith(allowed_prefixes):
        raise HTTPException(400, "Invalid folder")
    return generate_signed_params(folder=folder, resource_type=resource_type)


@router.post("/api/uploads/delete")
async def cloudinary_delete(payload: dict = Body(...), user: UserPublic = Depends(require_any)):
    public_id = payload.get("public_id")
    resource_type = payload.get("resource_type", "image")
    if not public_id:
        raise HTTPException(400, "public_id required")
    res = cloud_destroy(public_id, resource_type=resource_type)
    return res
