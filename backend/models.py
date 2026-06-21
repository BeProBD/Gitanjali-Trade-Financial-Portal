"""Pydantic models for the Gitanjali Trade Accounting Portal."""
from __future__ import annotations
from datetime import datetime, timezone
from enum import Enum
from typing import Optional, List
import uuid

from pydantic import BaseModel, Field, EmailStr, ConfigDict


# ---- Enums -----------------------------------------------------------------
class Role(str, Enum):
    SUPER_ADMIN = "super_admin"
    BRANCH_ADMIN = "branch_admin"
    EDITOR = "editor"


class BranchCode(str, Enum):
    DHAKA = "dhaka"
    KHULNA = "khulna"


class ApprovalStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"


class PaymentMode(str, Enum):
    CASH = "cash"
    BANK_TRANSFER = "bank_transfer"
    CARD = "card"
    MOBILE_BANKING = "mobile_banking"
    CHEQUE = "cheque"


class PayableStatus(str, Enum):
    PENDING = "pending"
    PARTIAL = "partial"
    PAID = "paid"
    OVERDUE = "overdue"


class ReceivableStatus(str, Enum):
    PENDING = "pending"
    PARTIAL = "partial"
    RECEIVED = "received"
    OVERDUE = "overdue"


EXPENSE_CATEGORIES = [
    "Rent", "Electricity", "Salary", "Internet", "Software",
    "Tax", "Marketing", "Travel", "Maintenance", "Miscellaneous",
]


# ---- Helpers ---------------------------------------------------------------
def _uuid() -> str: return str(uuid.uuid4())
def _now() -> datetime: return datetime.now(timezone.utc)
def _now_iso() -> str: return _now().isoformat()


class BaseDoc(BaseModel):
    """Base model — strips Mongo's _id and uses string UUIDs."""
    model_config = ConfigDict(extra="ignore", use_enum_values=True)
    id: str = Field(default_factory=_uuid)
    created_at: str = Field(default_factory=_now_iso)
    updated_at: str = Field(default_factory=_now_iso)


# ---- User ------------------------------------------------------------------
class User(BaseDoc):
    email: EmailStr
    name: str
    role: Role = Role.EDITOR
    branch_code: Optional[BranchCode] = None     # required for branch_admin/editor
    company_ids: List[str] = Field(default_factory=list)  # empty == all companies
    is_active: bool = True
    last_login_at: Optional[str] = None
    avatar_url: Optional[str] = None


class UserPublic(BaseModel):
    id: str
    email: str
    name: str
    role: str
    branch_code: Optional[str] = None
    company_ids: List[str] = []
    is_active: bool = True
    last_login_at: Optional[str] = None
    avatar_url: Optional[str] = None


class UserStored(User):
    password_hash: str


class UserCreate(BaseModel):
    email: EmailStr
    name: str
    password: str = Field(min_length=6)
    role: Role = Role.EDITOR
    branch_code: Optional[BranchCode] = None
    company_ids: List[str] = []


class UserUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[Role] = None
    branch_code: Optional[BranchCode] = None
    company_ids: Optional[List[str]] = None
    is_active: Optional[bool] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenPair(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserPublic


# ---- Branch / Company ------------------------------------------------------
class Branch(BaseDoc):
    code: BranchCode
    name: str
    address: Optional[str] = None
    is_active: bool = True


class Company(BaseDoc):
    name: str
    slug: str
    description: Optional[str] = None
    logo_url: Optional[str] = None
    color: Optional[str] = None
    is_active: bool = True


class CompanyCreate(BaseModel):
    name: str
    slug: str
    description: Optional[str] = None
    logo_url: Optional[str] = None
    color: Optional[str] = None


class CompanyUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    color: Optional[str] = None
    is_active: Optional[bool] = None


# ---- Attachment ------------------------------------------------------------
class Attachment(BaseModel):
    public_id: str
    secure_url: str
    resource_type: str = "image"   # image | raw | video
    original_filename: Optional[str] = None
    bytes: Optional[int] = None
    format: Optional[str] = None


# ---- Transactions ----------------------------------------------------------
class TransactionBase(BaseDoc):
    company_id: str
    branch_code: BranchCode
    date: str                     # ISO date YYYY-MM-DD
    time: Optional[str] = None    # HH:MM
    amount: float
    currency: str = "BDT"
    purpose: str
    ref_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = Field(default_factory=list)
    created_by: str               # user id
    approval_status: ApprovalStatus = ApprovalStatus.PENDING
    approved_by: Optional[str] = None
    approved_at: Optional[str] = None


class Earning(TransactionBase):
    client_name: str
    country: Optional[str] = None
    payment_mode: PaymentMode = PaymentMode.CASH


class Expense(TransactionBase):
    category: str
    vendor: Optional[str] = None
    payment_mode: PaymentMode = PaymentMode.CASH


class Payable(TransactionBase):
    vendor: str
    due_date: Optional[str] = None
    status: PayableStatus = PayableStatus.PENDING
    paid_amount: float = 0.0


class Receivable(TransactionBase):
    client_name: str
    due_date: Optional[str] = None
    status: ReceivableStatus = ReceivableStatus.PENDING
    received_amount: float = 0.0


# ---- Create payloads (no id/created_by — server fills) --------------------
class EarningCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    date: str
    time: Optional[str] = None
    purpose: str
    client_name: str
    country: Optional[str] = None
    currency: str = "BDT"
    amount: float
    payment_mode: PaymentMode = PaymentMode.CASH
    ref_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []


class ExpenseCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    date: str
    time: Optional[str] = None
    category: str
    purpose: str
    vendor: Optional[str] = None
    amount: float
    currency: str = "BDT"
    payment_mode: PaymentMode = PaymentMode.CASH
    ref_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []


class PayableCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    date: str
    vendor: str
    purpose: str
    amount: float
    currency: str = "BDT"
    due_date: Optional[str] = None
    status: PayableStatus = PayableStatus.PENDING
    paid_amount: float = 0.0
    ref_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []


class ReceivableCreate(BaseModel):
    company_id: str
    branch_code: BranchCode
    date: str
    client_name: str
    purpose: str
    amount: float
    currency: str = "BDT"
    due_date: Optional[str] = None
    status: ReceivableStatus = ReceivableStatus.PENDING
    received_amount: float = 0.0
    ref_no: Optional[str] = None
    notes: Optional[str] = None
    attachments: List[Attachment] = []


class TransactionUpdate(BaseModel):
    """Generic partial update for any transaction type."""
    model_config = ConfigDict(extra="allow")
    approval_status: Optional[ApprovalStatus] = None


# ---- Audit / Notification --------------------------------------------------
class AuditLog(BaseDoc):
    action: str                    # create | update | delete | approve | login | logout
    entity_type: str               # earning | expense | payable | receivable | user | company...
    entity_id: Optional[str] = None
    user_id: Optional[str] = None
    user_email: Optional[str] = None
    ip: Optional[str] = None
    user_agent: Optional[str] = None
    before: Optional[dict] = None
    after: Optional[dict] = None
    summary: Optional[str] = None


class Notification(BaseDoc):
    user_id: Optional[str] = None  # None == broadcast
    type: str                      # transaction_added | approval_pending | payable_due | receivable_overdue | spending_spike
    title: str
    body: Optional[str] = None
    entity_type: Optional[str] = None
    entity_id: Optional[str] = None
    is_read: bool = False
