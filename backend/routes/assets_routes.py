"""Fixed assets + straight-line depreciation."""
from datetime import datetime, date
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from db import assets as assets_col
from models_v2 import Asset, AssetCreate
from auth import require_admin, branch_scope_for, UserPublic
from audit import log_action


router = APIRouter(prefix="/api/assets", tags=["assets"])


def _scope(user: UserPublic, base: dict | None = None) -> dict:
    q = dict(base or {})
    s = branch_scope_for(user)
    if s: q["branch_code"] = s
    return q


def _months_between(d1: str, d2: str) -> int:
    a = datetime.strptime(d1, "%Y-%m-%d").date()
    b = datetime.strptime(d2, "%Y-%m-%d").date()
    if b < a: return 0
    return (b.year - a.year) * 12 + (b.month - a.month)


def _compute_depreciation(a: dict, as_of: str | None = None) -> dict:
    as_of = as_of or date.today().isoformat()
    cost = float(a.get("purchase_cost", 0))
    salvage = float(a.get("salvage_value", 0))
    life = int(a.get("useful_life_months", 0)) or 1
    if a.get("depreciation_method", "straight_line") == "none":
        return {"as_of": as_of, "months_elapsed": 0, "accumulated": 0.0, "book_value": cost}
    elapsed = min(life, max(0, _months_between(a["purchase_date"], as_of)))
    per_month = (cost - salvage) / life
    acc = round(per_month * elapsed, 2)
    book = round(cost - acc, 2)
    return {
        "as_of": as_of, "months_elapsed": elapsed, "months_total": life,
        "accumulated": acc, "book_value": book,
        "monthly_depreciation": round(per_month, 2),
    }


@router.get("")
async def list_assets(
    user: UserPublic = Depends(require_admin),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = Query(200, le=1000),
):
    q = _scope(user, {})
    if company_id: q["company_id"] = company_id
    if branch_code: q["branch_code"] = branch_code
    if search:
        q["$or"] = [{"name": {"$regex": search, "$options": "i"}},
                    {"serial_no": {"$regex": search, "$options": "i"}},
                    {"category": {"$regex": search, "$options": "i"}}]
    total = await assets_col().count_documents(q)
    docs = await assets_col().find(q, {"_id": 0}).sort("purchase_date", -1).skip(skip).limit(limit).to_list(limit)
    today = date.today().isoformat()
    for d in docs:
        d["depreciation"] = _compute_depreciation(d, today)
    return {"total": total, "items": docs, "skip": skip, "limit": limit}


@router.post("", status_code=201)
async def create_asset(payload: AssetCreate, request: Request, user: UserPublic = Depends(require_admin)):
    payload_branch = payload.branch_code.value if hasattr(payload.branch_code, "value") else payload.branch_code
    if user.role != "super_admin" and user.branch_code and payload_branch != user.branch_code:
        raise HTTPException(403, "You can only add assets for your own branch")
    asset = Asset(created_by=user.id, **payload.model_dump())
    doc = asset.model_dump()
    await assets_col().insert_one(doc)
    doc.pop("_id", None)
    await log_action("create", "asset", asset.id, user, request, after=doc,
                     summary=f"New asset: {asset.name} ({asset.purchase_cost})")
    doc["depreciation"] = _compute_depreciation(doc)
    return doc


@router.get("/{asset_id}")
async def get_asset(asset_id: str, user: UserPublic = Depends(require_admin)):
    q = _scope(user, {"id": asset_id})
    doc = await assets_col().find_one(q, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Asset not found")
    doc["depreciation"] = _compute_depreciation(doc)
    return doc


@router.delete("/{asset_id}")
async def delete_asset(asset_id: str, request: Request, admin: UserPublic = Depends(require_admin)):
    f = _scope(admin, {"id": asset_id})
    before = await assets_col().find_one(f, {"_id": 0})
    if not before:
        raise HTTPException(404, "Asset not found")
    await assets_col().delete_one({"id": asset_id})
    await log_action("delete", "asset", asset_id, admin, request, before=before)
    return {"ok": True}


@router.get("/summary/totals")
async def asset_totals(user: UserPublic = Depends(require_admin), company_id: Optional[str] = None):
    q = _scope(user, {})
    if company_id: q["company_id"] = company_id
    docs = await assets_col().find(q, {"_id": 0}).to_list(2000)
    today = date.today().isoformat()
    total_cost = sum(float(d.get("purchase_cost", 0)) for d in docs)
    total_acc = sum(_compute_depreciation(d, today)["accumulated"] for d in docs)
    total_book = total_cost - total_acc
    return {
        "count": len(docs),
        "total_purchase_cost": round(total_cost, 2),
        "accumulated_depreciation": round(total_acc, 2),
        "net_book_value": round(total_book, 2),
    }
