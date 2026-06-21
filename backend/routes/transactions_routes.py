"""Unified CRUD for all four transaction types.

Earnings / Expenses / Payables / Receivables share most fields. We expose
parallel routes under `/api/earnings`, `/api/expenses`, `/api/payables`,
`/api/receivables` powered by a single factory.
"""
from typing import Optional, List, Type
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from db import earnings, expenses, payables, receivables
from models import (
    Earning, Expense, Payable, Receivable,
    EarningCreate, ExpenseCreate, PayableCreate, ReceivableCreate,
    TransactionUpdate, ApprovalStatus, BranchCode, Role, UserPublic,
)
from auth import (
    get_current_user, require_any, require_admin, branch_scope_for,
)
from audit import log_action, notify


router = APIRouter(tags=["transactions"])


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _apply_branch_scope(query: dict, user: UserPublic) -> dict:
    """Editors and Branch Admins are restricted to their branch."""
    scope = branch_scope_for(user)
    if scope:
        query["branch_code"] = scope
    return query


def _build_filter(
    user: UserPublic,
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    extra_search_fields: Optional[List[str]] = None,
    created_by: Optional[str] = None,
    mine: bool = False,
):
    q: dict = {}
    if company_id:
        q["company_id"] = company_id
    if branch_code:
        q["branch_code"] = branch_code
    if mine:
        q["created_by"] = user.id
    elif created_by:
        q["created_by"] = created_by
    if date_from or date_to:
        date_q = {}
        if date_from:
            date_q["$gte"] = date_from
        if date_to:
            date_q["$lte"] = date_to
        q["date"] = date_q
    if status:
        # might be approval_status (earning/expense) or status (payable/receivable)
        q["$or"] = [{"approval_status": status}, {"status": status}]
    if search:
        fields = ["purpose", "ref_no", "notes"] + (extra_search_fields or [])
        q["$or"] = [{f: {"$regex": search, "$options": "i"}} for f in fields]
    return _apply_branch_scope(q, user)


def _make_routes(
    prefix: str,
    label: str,
    collection_fn,
    model_cls: Type,
    create_cls: Type,
    extra_search_fields: List[str],
):
    sub = APIRouter(prefix=f"/api/{prefix}", tags=[prefix])

    @sub.get("")
    async def list_all(
        request: Request,
        user: UserPublic = Depends(require_any),
        company_id: Optional[str] = None,
        branch_code: Optional[str] = None,
        date_from: Optional[str] = None,
        date_to: Optional[str] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
        created_by: Optional[str] = None,
        mine: bool = False,
        skip: int = 0,
        limit: int = Query(100, le=500),
    ):
        f = _build_filter(user, company_id, branch_code, date_from, date_to,
                          status, search, extra_search_fields,
                          created_by=created_by, mine=mine)
        total = await collection_fn().count_documents(f)
        docs = (
            await collection_fn()
            .find(f, {"_id": 0})
            .sort("date", -1)
            .skip(skip)
            .limit(limit)
            .to_list(limit)
        )
        return {"total": total, "items": docs, "skip": skip, "limit": limit}

    @sub.post("", status_code=201)
    async def create_item(payload: create_cls, request: Request,
                          user: UserPublic = Depends(require_any)):
        # Editors / Branch admins restricted to their own branch
        payload_branch = payload.branch_code.value if hasattr(payload.branch_code, "value") else payload.branch_code
        if user.role != Role.SUPER_ADMIN.value and user.branch_code and payload_branch != user.branch_code:
            raise HTTPException(403, "You can only add entries for your own branch")
        item = model_cls(created_by=user.id, **payload.model_dump())
        doc = item.model_dump()
        await collection_fn().insert_one(doc)
        doc.pop("_id", None)
        await log_action("create", label, item.id, user, request, after=doc,
                         summary=f"New {label}: {item.purpose} ({item.amount} {item.currency})")
        await notify(
            title=f"New {label} added",
            body=f"{user.name} added {item.purpose} — {item.amount} {item.currency}",
            ntype="transaction_added", entity_type=label, entity_id=item.id,
        )
        return doc

    @sub.get("/{item_id}")
    async def get_item(item_id: str, user: UserPublic = Depends(require_any)):
        f = _apply_branch_scope({"id": item_id}, user)
        doc = await collection_fn().find_one(f, {"_id": 0})
        if not doc:
            raise HTTPException(404, f"{label} not found")
        return doc

    @sub.patch("/{item_id}")
    async def update_item(item_id: str, payload: TransactionUpdate, request: Request,
                          user: UserPublic = Depends(require_any)):
        f = _apply_branch_scope({"id": item_id}, user)
        before = await collection_fn().find_one(f, {"_id": 0})
        if not before:
            raise HTTPException(404, f"{label} not found")
        if user.role == Role.EDITOR.value:
            if before.get("approval_status") == "approved":
                raise HTTPException(403, "Editors cannot edit approved entries")
            if before.get("created_by") != user.id:
                raise HTTPException(403, "You can only edit your own submissions")
        update = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
        update["updated_at"] = _now_iso()
        await collection_fn().update_one({"id": item_id}, {"$set": update})
        after = await collection_fn().find_one({"id": item_id}, {"_id": 0})
        await log_action("update", label, item_id, user, request, before=before, after=after,
                         summary=f"Updated {label} {item_id}")
        return after

    @sub.post("/{item_id}/approve")
    async def approve_item(item_id: str, request: Request, admin: UserPublic = Depends(require_admin)):
        f = _apply_branch_scope({"id": item_id}, admin)
        before = await collection_fn().find_one(f, {"_id": 0})
        if not before:
            raise HTTPException(404, f"{label} not found")
        update = {
            "approval_status": ApprovalStatus.APPROVED.value,
            "approved_by": admin.id,
            "approved_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        await collection_fn().update_one({"id": item_id}, {"$set": update})
        after = await collection_fn().find_one({"id": item_id}, {"_id": 0})
        await log_action("approve", label, item_id, admin, request, before=before, after=after,
                         summary=f"Approved {label} {item_id}")
        return after

    @sub.post("/{item_id}/reject")
    async def reject_item(item_id: str, request: Request, admin: UserPublic = Depends(require_admin)):
        f = _apply_branch_scope({"id": item_id}, admin)
        before = await collection_fn().find_one(f, {"_id": 0})
        if not before:
            raise HTTPException(404, f"{label} not found")
        update = {
            "approval_status": ApprovalStatus.REJECTED.value,
            "approved_by": admin.id,
            "approved_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        await collection_fn().update_one({"id": item_id}, {"$set": update})
        after = await collection_fn().find_one({"id": item_id}, {"_id": 0})
        await log_action("reject", label, item_id, admin, request, before=before, after=after)
        return after

    @sub.delete("/{item_id}")
    async def delete_item(item_id: str, request: Request,
                          admin: UserPublic = Depends(require_admin)):
        before = await collection_fn().find_one({"id": item_id}, {"_id": 0})
        if not before:
            raise HTTPException(404, f"{label} not found")
        if admin.role == Role.BRANCH_ADMIN.value and before.get("branch_code") != admin.branch_code:
            raise HTTPException(403, "Out of branch scope")
        await collection_fn().delete_one({"id": item_id})
        await log_action("delete", label, item_id, admin, request, before=before,
                         summary=f"Deleted {label} {item_id}")
        return {"ok": True}

    return sub


# Register the four transaction routers ------------------------------------
router.include_router(_make_routes(
    "earnings", "earning", earnings, Earning, EarningCreate,
    extra_search_fields=["client_name", "country"],
))
router.include_router(_make_routes(
    "expenses", "expense", expenses, Expense, ExpenseCreate,
    extra_search_fields=["category", "vendor"],
))
router.include_router(_make_routes(
    "payables", "payable", payables, Payable, PayableCreate,
    extra_search_fields=["vendor"],
))
router.include_router(_make_routes(
    "receivables", "receivable", receivables, Receivable, ReceivableCreate,
    extra_search_fields=["client_name"],
))
