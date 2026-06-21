"""Per-company document repository — aggregates attachments across all transaction types and assets/liabilities."""
from typing import Optional
from fastapi import APIRouter, Depends, Query

from db import earnings, expenses, payables, receivables, assets, liabilities
from auth import require_any, branch_scope_for, UserPublic


router = APIRouter(prefix="/api/documents", tags=["documents"])


SOURCES = [
    ("earning",    earnings),
    ("expense",    expenses),
    ("payable",    payables),
    ("receivable", receivables),
    ("asset",      assets),
    ("liability",  liabilities),
]


@router.get("")
async def list_documents(
    user: UserPublic = Depends(require_any),
    company_id: Optional[str] = None,
    branch_code: Optional[str] = None,
    skip: int = 0,
    limit: int = Query(200, le=1000),
):
    s = branch_scope_for(user)
    docs = []
    for kind, col in SOURCES:
        q: dict = {"attachments": {"$exists": True, "$ne": []}}
        if company_id: q["company_id"] = company_id
        if branch_code: q["branch_code"] = branch_code
        if s: q["branch_code"] = s  # force-override: scoped users can't widen via branch_code param
        if user.role == "editor": q["created_by"] = user.id
        cur = col().find(q, {"_id": 0}).limit(2000)
        async for it in cur:
            for a in (it.get("attachments") or []):
                docs.append({
                    "source_type": kind,
                    "source_id": it.get("id"),
                    "company_id": it.get("company_id"),
                    "branch_code": it.get("branch_code"),
                    "date": it.get("date") or it.get("purchase_date") or it.get("start_date"),
                    "purpose": it.get("purpose") or it.get("name"),
                    "amount": it.get("amount") or it.get("purchase_cost") or it.get("principal"),
                    "secure_url": a.get("secure_url"),
                    "public_id": a.get("public_id"),
                    "original_filename": a.get("original_filename"),
                    "resource_type": a.get("resource_type"),
                    "format": a.get("format"),
                    "bytes": a.get("bytes"),
                })
    docs.sort(key=lambda d: (d.get("date") or ""), reverse=True)
    total = len(docs)
    return {"total": total, "items": docs[skip: skip + limit], "skip": skip, "limit": limit}
