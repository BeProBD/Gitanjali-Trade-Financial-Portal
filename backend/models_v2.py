"""Models for v1.1 features — 2FA, password reset, FX, Assets, Liabilities, corrections."""
from __future__ import annotations
from typing import Optional, List
from datetime import datetime, timezone
from enum import Enum
import uuid

from pydantic import BaseModel, Field, EmailStr, ConfigDict

from models import BranchCode, Attachment, _now_iso, _uuid


class BaseDocV2(BaseModel):
    model_config = ConfigDict(extra="ignore", use_enum_values=True)
    id: str = Field(default_factory=_uuid)
    created_at: str = Field(default_factory=_now_iso)
    updated_at: str = Field(default_factory=_now_iso)


# ---- Password reset --------------------------------------------------------
class PasswordResetToken(BaseDocV2):
    user_id: str
    token_hash: str   # sha256 of the raw token
    expires_at: str   # ISO
    used_at: Optional[str] = None
    ip: Optional[str] = None


# ---- 2FA -------------------------------------------------------------------
class TwoFAEnrollResponse(BaseModel):
    secret: str
    otpauth_uri: str
    qr_png_base64: str


class TwoFAVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=8)


class LoginRequest2FA(BaseModel):
    email: EmailStr
    password: str
    code: Optional[str] = None  # TOTP code when 2FA is enabled


class TwoFAChallengeResponse(BaseModel):
    """Returned when the user has 2FA on but didn't send a code."""
    requires_2fa: bool = True
    challenge_token: str  # short-lived JWT marker so the second call doesn't need password again


# ---- Forgot password payloads ---------------------------------------------
class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    password: str = Field(min_length=6)


# ---- FX Rates --------------------------------------------------------------
class FxRate(BaseDocV2):
    """1 unit of `from_currency` = `rate` units of `to_currency` on `date`."""
    date: str               # YYYY-MM-DD
    from_currency: str      # e.g. USD
    to_currency: str        # base (e.g. BDT)
    rate: float
    source: str = "manual"  # manual | api
    note: Optional[str] = None
    created_by: Optional[str] = None


class FxRateCreate(BaseModel):
    date: str
    from_currency: str
    to_currency: str
    rate: float
    source: str = "manual"
    note: Optional[str] = None


# ---- Correction Requests ---------------------------------------------------
class CorrectionStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class CorrectionRequest(BaseDocV2):
    entity_type: str        # earning | expense | payable | receivable
    entity_id: str
    requested_by: str       # user id
    requested_by_email: Optional[str] = None
    reason: str
    proposed_changes: Optional[dict] = None
    status: CorrectionStatus = CorrectionStatus.PENDING
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[str] = None
    review_note: Optional[str] = None


class CorrectionCreate(BaseModel):
    entity_type: str
    entity_id: str
    reason: str
    proposed_changes: Optional[dict] = None


class CorrectionReview(BaseModel):
    status: CorrectionStatus
    review_note: Optional[str] = None
    apply_changes: bool = False


# ---- Fixed Assets ----------------------------------------------------------
class DepreciationMethod(str, Enum):
    STRAIGHT_LINE = "straight_line"
    NONE = "none"


class Asset(BaseDocV2):
    company_id: str
    branch_code: BranchCode
    name: str
    category: Optional[str] = None
    purchase_date: str          # YYYY-MM-DD
    purchase_cost: float
    salvage_value: float = 0.0
    useful_life_months: int = 60
    depreciation_method: DepreciationMethod = DepreciationMethod.STRAIGHT_LINE
    location: Optional[str] = None
    serial_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []
    disposed_at: Optional[str] = None
    created_by: Optional[str] = None


class AssetCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    name: str
    category: Optional[str] = None
    purchase_date: str
    purchase_cost: float
    salvage_value: float = 0.0
    useful_life_months: int = 60
    depreciation_method: DepreciationMethod = DepreciationMethod.STRAIGHT_LINE
    location: Optional[str] = None
    serial_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []


# ---- Liabilities (long-term debt, loans, leases, accrued items) -----------
class LiabilityKind(str, Enum):
    LOAN = "loan"
    LEASE = "lease"
    ACCRUED = "accrued"
    OTHER = "other"


class LiabilityStatus(str, Enum):
    ACTIVE = "active"
    PAID = "paid"
    DEFAULTED = "defaulted"


class Liability(BaseDocV2):
    company_id: str
    branch_code: BranchCode
    name: str
    kind: LiabilityKind = LiabilityKind.LOAN
    lender: Optional[str] = None
    principal: float
    interest_rate: float = 0.0   # percent annual
    start_date: str
    end_date: Optional[str] = None
    outstanding: float            # current outstanding balance
    currency: str = "BDT"
    status: LiabilityStatus = LiabilityStatus.ACTIVE
    notes: Optional[str] = None
    attachments: List[Attachment] = []
    created_by: Optional[str] = None


class LiabilityCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    name: str
    kind: LiabilityKind = LiabilityKind.LOAN
    lender: Optional[str] = None
    principal: float
    interest_rate: float = 0.0
    start_date: str
    end_date: Optional[str] = None
    outstanding: float
    currency: str = "BDT"
    notes: Optional[str] = None
    attachments: List[Attachment] = []
