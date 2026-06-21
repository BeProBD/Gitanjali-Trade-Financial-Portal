"""Auth routes — login (+2FA), refresh, me, logout, forgot/reset password, 2FA enrollment."""
import os
import hashlib
import secrets
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, HTTPException, Depends, Request, status
import jwt

from db import users, password_reset_tokens
from models import UserPublic
from models_v2 import (
    ForgotPasswordRequest, ResetPasswordRequest, LoginRequest2FA,
    TwoFAEnrollResponse, TwoFAVerifyRequest, PasswordResetToken,
)
from auth import (
    verify_password, hash_password, create_access_token, create_refresh_token,
    decode_token, get_current_user, JWT_SECRET, JWT_ALG,
)
from audit import log_action
from mailer import send_email, password_reset_email, two_fa_enabled_email, is_configured as mail_configured
from totp_utils import generate_secret, otpauth_uri, qr_png_base64, verify_code


router = APIRouter(prefix="/api/auth", tags=["auth"])

RESET_TOKEN_TTL_MIN = 30
CHALLENGE_TTL_MIN = 5


def _hash_token(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _client_ip(request: Request) -> str:
    return (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "")).split(",")[0].strip()


# ---------------------------------------------------------------------------
# Login (with optional 2FA)
# ---------------------------------------------------------------------------
@router.post("/login")
async def login(payload: LoginRequest2FA, request: Request):
    doc = await users().find_one({"email": payload.email.lower()}, {"_id": 0})
    if not doc or not verify_password(payload.password, doc.get("password_hash", "")):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    if not doc.get("is_active", True):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is disabled")

    # 2FA gate ---------------------------------------------------------------
    if doc.get("totp_enabled"):
        if not payload.code:
            # Issue a short-lived challenge token so the second call only needs the TOTP
            challenge = jwt.encode(
                {
                    "sub": doc["id"], "kind": "2fa_challenge",
                    "exp": int((datetime.now(timezone.utc) + timedelta(minutes=CHALLENGE_TTL_MIN)).timestamp()),
                }, JWT_SECRET, algorithm=JWT_ALG,
            )
            return {"requires_2fa": True, "challenge_token": challenge, "email": doc["email"]}
        if not verify_code(doc.get("totp_secret", ""), payload.code):
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid 2FA code")

    user_public = UserPublic(**{k: v for k, v in doc.items() if k not in ("password_hash", "totp_secret")})
    access = create_access_token(user_public.id)
    refresh = create_refresh_token(user_public.id)

    await users().update_one({"id": user_public.id}, {"$set": {"last_login_at": _now_iso()}})
    await log_action("login", "user", user_public.id, user_public, request,
                     summary=f"{user_public.email} logged in")

    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "user": user_public.model_dump()}


@router.post("/login/2fa")
async def login_2fa(body: dict, request: Request):
    """Second step of 2FA login — supply challenge_token + code."""
    challenge_token = body.get("challenge_token")
    code = body.get("code", "")
    if not challenge_token:
        raise HTTPException(400, "challenge_token required")
    try:
        data = jwt.decode(challenge_token, JWT_SECRET, algorithms=[JWT_ALG])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired challenge")
    if data.get("kind") != "2fa_challenge":
        raise HTTPException(401, "Wrong token type")

    doc = await users().find_one({"id": data["sub"]}, {"_id": 0})
    if not doc or not doc.get("is_active", True):
        raise HTTPException(401, "User not found or inactive")
    if not verify_code(doc.get("totp_secret", ""), code):
        raise HTTPException(401, "Invalid 2FA code")

    user_public = UserPublic(**{k: v for k, v in doc.items() if k not in ("password_hash", "totp_secret")})
    access = create_access_token(user_public.id)
    refresh = create_refresh_token(user_public.id)
    await users().update_one({"id": user_public.id}, {"$set": {"last_login_at": _now_iso()}})
    await log_action("login", "user", user_public.id, user_public, request,
                     summary=f"{user_public.email} logged in (2FA)")
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer", "user": user_public.model_dump()}


# ---------------------------------------------------------------------------
# Refresh / me / logout
# ---------------------------------------------------------------------------
@router.post("/refresh")
async def refresh(body: dict):
    token = body.get("refresh_token")
    if not token:
        raise HTTPException(400, "refresh_token required")
    data = decode_token(token)
    if data.get("kind") != "refresh":
        raise HTTPException(401, "Wrong token type")
    user = await users().find_one({"id": data["sub"]}, {"_id": 0, "password_hash": 0, "totp_secret": 0})
    if not user or not user.get("is_active", True):
        raise HTTPException(401, "User not found or inactive")
    return {
        "access_token": create_access_token(user["id"]),
        "refresh_token": create_refresh_token(user["id"]),
        "token_type": "bearer",
    }


@router.get("/me", response_model=UserPublic)
async def me(current=Depends(get_current_user)):
    return current


@router.post("/logout")
async def logout(request: Request, current=Depends(get_current_user)):
    await log_action("logout", "user", current.id, current, request,
                     summary=f"{current.email} logged out")
    return {"ok": True}


# ---------------------------------------------------------------------------
# Forgot password / reset
# ---------------------------------------------------------------------------
@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest, request: Request):
    """Always returns ok, even when the email doesn't exist (prevents enumeration)."""
    user = await users().find_one({"email": payload.email.lower()}, {"_id": 0})
    if user and user.get("is_active", True):
        raw_token = secrets.token_urlsafe(32)
        token_hash = _hash_token(raw_token)
        rec = PasswordResetToken(
            user_id=user["id"],
            token_hash=token_hash,
            expires_at=(datetime.now(timezone.utc) + timedelta(minutes=RESET_TOKEN_TTL_MIN)).isoformat(),
            ip=_client_ip(request),
        )
        doc = rec.model_dump()
        await password_reset_tokens().insert_one(doc)
        doc.pop("_id", None)

        app_url = os.environ.get("APP_URL", "").rstrip("/")
        reset_url = f"{app_url}/reset-password?token={raw_token}"
        subject, html, text = password_reset_email(user.get("name", ""), reset_url)
        send_email(user["email"], subject, html, text)
        await log_action("password_reset_request", "user", user["id"], None, request,
                         summary=f"Password reset link emailed to {user['email']}")
    return {"ok": True, "mail_configured": mail_configured()}


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest, request: Request):
    th = _hash_token(payload.token)
    rec = await password_reset_tokens().find_one({"token_hash": th}, {"_id": 0})
    if not rec or rec.get("used_at"):
        raise HTTPException(400, "Invalid or already used token")
    if datetime.fromisoformat(rec["expires_at"]) < datetime.now(timezone.utc):
        raise HTTPException(400, "Token expired — request a new reset link")

    new_hash = hash_password(payload.password)
    await users().update_one({"id": rec["user_id"]}, {"$set": {"password_hash": new_hash}})
    await password_reset_tokens().update_one({"id": rec["id"]}, {"$set": {"used_at": _now_iso()}})
    await log_action("password_reset", "user", rec["user_id"], None, request,
                     summary="Password reset completed")
    return {"ok": True}


# ---------------------------------------------------------------------------
# 2FA enrollment / disable
# ---------------------------------------------------------------------------
@router.post("/2fa/enroll", response_model=TwoFAEnrollResponse)
async def enroll_2fa(current=Depends(get_current_user)):
    """Generate a pending TOTP secret. Not active until /2fa/verify succeeds."""
    secret = generate_secret()
    uri = otpauth_uri(secret, current.email)
    png_b64 = qr_png_base64(uri)
    await users().update_one(
        {"id": current.id},
        {"$set": {"totp_pending_secret": secret, "totp_pending_at": _now_iso()}},
    )
    return TwoFAEnrollResponse(secret=secret, otpauth_uri=uri, qr_png_base64=png_b64)


@router.post("/2fa/verify")
async def verify_2fa_enroll(payload: TwoFAVerifyRequest, request: Request, current=Depends(get_current_user)):
    user = await users().find_one({"id": current.id}, {"_id": 0})
    pending = (user or {}).get("totp_pending_secret")
    if not pending:
        raise HTTPException(400, "No pending 2FA enrolment — start with /2fa/enroll")
    if not verify_code(pending, payload.code):
        raise HTTPException(400, "Invalid code — try again")
    await users().update_one(
        {"id": current.id},
        {"$set": {"totp_enabled": True, "totp_secret": pending},
         "$unset": {"totp_pending_secret": "", "totp_pending_at": ""}},
    )
    subject, html, text = two_fa_enabled_email(current.name)
    send_email(current.email, subject, html, text)
    await log_action("2fa_enable", "user", current.id, current, request, summary="2FA enabled")
    return {"ok": True, "totp_enabled": True}


@router.post("/2fa/disable")
async def disable_2fa(payload: TwoFAVerifyRequest, request: Request, current=Depends(get_current_user)):
    user = await users().find_one({"id": current.id}, {"_id": 0})
    if not user or not user.get("totp_enabled"):
        return {"ok": True, "totp_enabled": False}
    if not verify_code(user.get("totp_secret", ""), payload.code):
        raise HTTPException(400, "Invalid code")
    await users().update_one(
        {"id": current.id},
        {"$set": {"totp_enabled": False},
         "$unset": {"totp_secret": "", "totp_pending_secret": "", "totp_pending_at": ""}},
    )
    await log_action("2fa_disable", "user", current.id, current, request, summary="2FA disabled")
    return {"ok": True, "totp_enabled": False}


@router.get("/2fa/status")
async def status_2fa(current=Depends(get_current_user)):
    user = await users().find_one({"id": current.id}, {"_id": 0})
    return {"totp_enabled": bool((user or {}).get("totp_enabled"))}
