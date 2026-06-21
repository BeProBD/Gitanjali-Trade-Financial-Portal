"""Correction-request workflow for locked transactions.

User flow:
  1. Editor submits an entry → it's locked (status: pending → approved).
  2. After approval the editor cannot edit it anymore.
  3. Editor (or anyone with write access) opens a Correction Request on it,
     proposing changes + reason.
  4. Branch Admin or Super Admin reviews and either approves (optionally
     applying the changes immediately) or rejects.
"""
from typing import Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, Request

from db import correction_requests, earnings, expenses, payables, receivables
from models_v2 import CorrectionRequest, CorrectionCreate, CorrectionReview, CorrectionStatus
from auth import require_any, require_admin, branch_scope_for, UserPublic
from audit import log_action, notify


router = APIRouter(prefix="/api/corrections", tags=["corrections"])

_TX_COLS = {
    "earning": earnings,
    "expense": expenses,
    "payable": payables,
    "receivable": receivables,
}


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


@router.get("")
async def list_corrections(
    user: UserPublic = Depends(require_any),
    status: Optional[str] = None,
    mine: bool = False,
    skip: int = 0,
    limit: int = Query(100, le=500),
):
    q: dict = {}
    if status: q["status"] = status
    if mine: q["requested_by"] = user.id
    if user.role == "editor":
        q["requested_by"] = user.id  # editors only ever see their own requests
    s = branch_scope_for(user)
    # Branch scoping: enrich + filter by the related transaction's branch first,
    # then paginate the filtered set (can't filter by branch at the Mongo level
    # since correction_requests don't store branch_code themselves).
    all_docs = await correction_requests().find(q, {"_id": 0}).sort("created_at", -1).to_list(10000)
    out = []
    for d in all_docs:
        col = _TX_COLS.get(d["entity_type"])
        tx = None
        if col is not None:
            tx = await col().find_one({"id": d["entity_id"]}, {"_id": 0})
        if s and tx and tx.get("branch_code") != s:
            continue  # skip out-of-branch
        d["transaction"] = tx
        out.append(d)
    total = len(out)
    page = out[skip: skip + limit]
    return {"total": total, "items": page, "skip": skip, "limit": limit}


@router.post("", status_code=201)
async def create_correction(payload: CorrectionCreate, request: Request, user: UserPublic = Depends(require_any)):
    col = _TX_COLS.get(payload.entity_type)
    if col is None:
        raise HTTPException(400, "Invalid entity_type")
    tx = await col().find_one({"id": payload.entity_id}, {"_id": 0})
    if not tx:
        raise HTTPException(404, "Transaction not found")
    s = branch_scope_for(user)
    if s and tx.get("branch_code") != s:
        raise HTTPException(403, "Out of branch scope")
    # Prevent duplicate pending requests
    existing = await correction_requests().find_one({
        "entity_type": payload.entity_type, "entity_id": payload.entity_id, "status": "pending"
    })
    if existing:
        raise HTTPException(409, "A pending correction request already exists for this entry")

    cr = CorrectionRequest(
        entity_type=payload.entity_type,
        entity_id=payload.entity_id,
        requested_by=user.id,
        requested_by_email=user.email,
        reason=payload.reason,
        proposed_changes=payload.proposed_changes,
    )
    doc = cr.model_dump()
    await correction_requests().insert_one(doc)
    doc.pop("_id", None)
    await log_action("create", "correction_request", cr.id, user, request, after=doc,
                     summary=f"Correction requested on {payload.entity_type} {payload.entity_id}")
    await notify(
        title="Correction request",
        body=f"{user.name} requested a correction on a {payload.entity_type}",
        ntype="correction_pending", entity_type="correction_request", entity_id=cr.id,
    )
    return doc


@router.post("/{cid}/review")
async def review_correction(cid: str, payload: CorrectionReview, request: Request,
                            admin: UserPublic = Depends(require_admin)):
    rec = await correction_requests().find_one({"id": cid}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Correction request not found")
    if rec.get("status") != "pending":
        raise HTTPException(409, "Already reviewed")
    s = branch_scope_for(admin)
    if s:
        col = _TX_COLS.get(rec["entity_type"])
        tx = await col().find_one({"id": rec["entity_id"]}, {"_id": 0}) if col is not None else None
        if tx and tx.get("branch_code") != s:
            raise HTTPException(403, "Out of branch scope")

    update = {
        "status": payload.status.value,
        "reviewed_by": admin.id,
        "reviewed_at": _now_iso(),
        "review_note": payload.review_note,
        "updated_at": _now_iso(),
    }
    # Optionally apply the proposed changes immediately when approved
    applied = None
    if payload.status == CorrectionStatus.APPROVED and payload.apply_changes and rec.get("proposed_changes"):
        col = _TX_COLS.get(rec["entity_type"])
        if col is not None:
            # only allow safe fields to be patched
            allowed = {"purpose","notes","amount","date","ref_no","currency","payment_mode",
                       "category","vendor","client_name","country","status",
                       "due_date","paid_amount","received_amount"}
            patch = {k: v for k, v in rec["proposed_changes"].items() if k in allowed}
            if patch:
                patch["updated_at"] = _now_iso()
                await col().update_one({"id": rec["entity_id"]}, {"$set": patch})
                applied = patch
    await correction_requests().update_one({"id": cid}, {"$set": update})
    await log_action("review", "correction_request", cid, admin, request, before=rec, after={**rec, **update},
                     summary=f"{payload.status.value.title()} correction on {rec['entity_type']}")
    return {"ok": True, "applied": applied}
