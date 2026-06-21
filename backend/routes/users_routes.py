"""User management — Super Admin manages everyone; Branch Admin manages
editor accounts within their own branch only."""
from typing import List
from fastapi import APIRouter, Depends, HTTPException, Request

from db import users
from models import UserCreate, UserUpdate, UserPublic, UserStored, Role
from auth import hash_password, require_admin
from audit import log_action


router = APIRouter(prefix="/api/users", tags=["users"])


def _clean(doc: dict) -> dict:
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    doc.pop("totp_secret", None)
    doc.pop("totp_pending_secret", None)
    return doc


@router.get("", response_model=List[UserPublic])
async def list_users(admin=Depends(require_admin)):
    q: dict = {}
    if admin.role == Role.BRANCH_ADMIN.value:
        q = {"branch_code": admin.branch_code, "role": Role.EDITOR.value}
    docs = await users().find(q, {"_id": 0, "password_hash": 0, "totp_secret": 0, "totp_pending_secret": 0}).to_list(1000)
    return docs


@router.post("", response_model=UserPublic, status_code=201)
async def create_user(payload: UserCreate, request: Request, admin=Depends(require_admin)):
    if admin.role == Role.BRANCH_ADMIN.value:
        if payload.role != Role.EDITOR:
            raise HTTPException(403, "Branch admins can only create editor accounts")
        if payload.branch_code != admin.branch_code:
            raise HTTPException(403, "You can only create editors for your own branch")
    existing = await users().find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(409, "Email already exists")
    user = UserStored(
        email=payload.email.lower(),
        name=payload.name,
        role=payload.role,
        branch_code=payload.branch_code,
        company_ids=payload.company_ids,
        password_hash=hash_password(payload.password),
    )
    doc = user.model_dump()
    await users().insert_one(doc)
    doc.pop("_id", None)
    await log_action("create", "user", user.id, admin, request, after=_clean(dict(doc)),
                     summary=f"Created user {user.email}")
    return _clean(dict(doc))


@router.patch("/{user_id}", response_model=UserPublic)
async def update_user(user_id: str, payload: UserUpdate, request: Request,
                      admin=Depends(require_admin)):
    before = await users().find_one({"id": user_id}, {"_id": 0})
    if not before:
        raise HTTPException(404, "User not found")
    if admin.role == Role.BRANCH_ADMIN.value:
        if before.get("role") != Role.EDITOR.value or before.get("branch_code") != admin.branch_code:
            raise HTTPException(403, "You can only manage editors in your own branch")
        if payload.role is not None and payload.role != Role.EDITOR:
            raise HTTPException(403, "Branch admins can only manage editor accounts")
        if payload.branch_code is not None and payload.branch_code != admin.branch_code:
            raise HTTPException(403, "You can only assign users to your own branch")
    update = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if update:
        await users().update_one({"id": user_id}, {"$set": update})
    after = await users().find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    await log_action("update", "user", user_id, admin, request,
                     before=_clean(dict(before)), after=after,
                     summary=f"Updated user {after['email']}")
    return after


@router.delete("/{user_id}")
async def delete_user(user_id: str, request: Request, admin=Depends(require_admin)):
    if user_id == admin.id:
        raise HTTPException(400, "Cannot delete yourself")
    before = await users().find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not before:
        raise HTTPException(404, "User not found")
    if admin.role == Role.BRANCH_ADMIN.value:
        if before.get("role") != Role.EDITOR.value or before.get("branch_code") != admin.branch_code:
            raise HTTPException(403, "You can only manage editors in your own branch")
    await users().delete_one({"id": user_id})
    await log_action("delete", "user", user_id, admin, request, before=before,
                     summary=f"Deleted user {before['email']}")
    return {"ok": True}
