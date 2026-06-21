"""Audit log + notifications helpers."""
from typing import Optional
from fastapi import Request

from db import audit_logs, notifications
from models import AuditLog, Notification, UserPublic


async def log_action(
    action: str,
    entity_type: str,
    entity_id: Optional[str] = None,
    user: Optional[UserPublic] = None,
    request: Optional[Request] = None,
    before: Optional[dict] = None,
    after: Optional[dict] = None,
    summary: Optional[str] = None,
):
    entry = AuditLog(
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        user_id=user.id if user else None,
        user_email=user.email if user else None,
        ip=(request.headers.get("x-forwarded-for") or (request.client.host if request and request.client else None)) if request else None,
        user_agent=request.headers.get("user-agent") if request else None,
        before=before,
        after=after,
        summary=summary,
    )
    await audit_logs().insert_one(entry.model_dump())


async def notify(title: str, body: str, ntype: str = "info",
                 entity_type: Optional[str] = None,
                 entity_id: Optional[str] = None,
                 user_id: Optional[str] = None):
    n = Notification(
        title=title,
        body=body,
        type=ntype,
        entity_type=entity_type,
        entity_id=entity_id,
        user_id=user_id,
    )
    await notifications().insert_one(n.model_dump())
