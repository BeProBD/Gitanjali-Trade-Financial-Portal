"""Long-term liabilities — loans, leases, accrued, other."""
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from db import liabilities as col
from models_v2 import Liability, LiabilityCreate, LiabilityStatus
from auth import require_admin, branch_scope_for, UserPublic
from audit import log_action


router = APIRouter(prefix="/api/liabilities", tags=["liabilities"])


def _scope(user: UserPublic, base: dict | None = None) -> dict:
    q = dict(base or {})
    s = branch_scope_for(user)
    if s: q["branch_code"] = s
    return q


@router.get("")
async def list_liabilities(
    user: UserPublic = Depends(require_admin),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = 0,
    limit: int = Query(200, le=1000),
):
    q = _scope(user, {})
    if company_id: q["company_id"] = company_id
    if branch_code: q["branch_code"] = branch_code
    if status: q["status"] = status
    total = await col().count_documents(q)
    docs = await col().find(q, {"_id": 0}).sort("start_date", -1).skip(skip).limit(limit).to_list(limit)
    return {"total": total, "items": docs, "skip": skip, "limit": limit}


@router.post("", status_code=201)
async def create_liability(payload: LiabilityCreate, request: Request, user: UserPublic = Depends(require_admin)):
    payload_branch = payload.branch_code.value if hasattr(payload.branch_code, "value") else payload.branch_code
    if user.role != "super_admin" and user.branch_code and payload_branch != user.branch_code:
        raise HTTPException(403, "You can only add liabilities for your own branch")
    rec = Liability(created_by=user.id, **payload.model_dump())
    doc = rec.model_dump()
    await col().insert_one(doc)
    doc.pop("_id", None)
    await log_action("create", "liability", rec.id, user, request, after=doc,
                     summary=f"New liability: {rec.name} {rec.principal}")
    return doc


@router.patch("/{liab_id}")
async def update_liability(liab_id: str, payload: dict, request: Request,
                           admin: UserPublic = Depends(require_admin)):
    f = _scope(admin, {"id": liab_id})
    before = await col().find_one(f, {"_id": 0})
    if not before:
        raise HTTPException(404, "Liability not found")
    allowed = {"outstanding", "status", "interest_rate", "end_date", "notes", "lender", "name"}
    update = {k: v for k, v in payload.items() if k in allowed and v is not None}
    if update:
        await col().update_one({"id": liab_id}, {"$set": update})
    after = await col().find_one({"id": liab_id}, {"_id": 0})
    await log_action("update", "liability", liab_id, admin, request, before=before, after=after)
    return after


@router.delete("/{liab_id}")
async def delete_liability(liab_id: str, request: Request, admin: UserPublic = Depends(require_admin)):
    f = _scope(admin, {"id": liab_id})
    before = await col().find_one(f, {"_id": 0})
    if not before:
        raise HTTPException(404, "Liability not found")
    await col().delete_one({"id": liab_id})
    await log_action("delete", "liability", liab_id, admin, request, before=before)
    return {"ok": True}


@router.get("/summary/totals")
async def liability_totals(user: UserPublic = Depends(require_admin), company_id: Optional[str] = None):
    q = _scope(user, {})
    if company_id: q["company_id"] = company_id
    docs = await col().find(q, {"_id": 0}).to_list(2000)
    total_principal = sum(float(d.get("principal", 0)) for d in docs)
    total_outstanding = sum(float(d.get("outstanding", 0)) for d in docs if d.get("status", "active") == "active")
    by_kind = {}
    for d in docs:
        k = d.get("kind", "other")
        by_kind[k] = round(by_kind.get(k, 0.0) + float(d.get("outstanding", 0)), 2)
    return {
        "count": len(docs),
        "total_principal": round(total_principal, 2),
        "total_outstanding": round(total_outstanding, 2),
        "by_kind": by_kind,
    }
