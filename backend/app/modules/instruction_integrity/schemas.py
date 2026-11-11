from datetime import datetime
from decimal import Decimal
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.shared.schemas.enums import Decision, HoldStatus, IntegrityStatus, RiskFlag


# ==========================================
# Generic Error Response
# ==========================================
class ErrorResponse(BaseModel):
    error: str = Field(..., description="Machine-readable error code")
    message: str = Field(..., description="Human-readable error explanation")


# ==========================================
# Supplier Schemas
# ==========================================
class SupplierBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Supplier company name")
    approved_destination: str = Field(..., min_length=3, max_length=255, description="Vetted destination account/email")


class SupplierCreate(SupplierBase):
    pass


class SupplierRead(SupplierBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


# ==========================================
# Destination History Schemas
# ==========================================
class DestinationHistoryBase(BaseModel):
    supplier_id: int
    destination: str
    approved_by: str


class DestinationHistoryCreate(DestinationHistoryBase):
    pass


class DestinationHistoryRead(DestinationHistoryBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    changed_at: datetime


# ==========================================
# Rule Evaluation Schemas
# ==========================================
class RuleEvaluationInput(BaseModel):
    supplier_id: Optional[int] = None
    requested_destination: str
    amount: Decimal
    currency: str = "USD"
    context_text: Optional[str] = None


class RuleEvaluationResult(BaseModel):
    decision: Decision
    risk_flags: List[RiskFlag] = Field(default_factory=list)
    reasons: List[str] = Field(default_factory=list)
    integrity_hash: str


SUPPORTED_CURRENCIES = {"USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "SGD", "HKD", "NZD"}


# ==========================================
# Instruction Check Schemas
# ==========================================
class InstructionCheckRequest(BaseModel):
    payment_id: str = Field(..., min_length=1, max_length=100, description="Unique payment transaction reference")
    invoice_id: str = Field(..., min_length=1, max_length=100, description="Associated invoice number")
    supplier_id: int = Field(..., description="Registered supplier identifier")
    amount: Decimal = Field(..., gt=Decimal("0.00"), description="Payment monetary amount")
    currency: str = Field(default="USD", min_length=3, max_length=3, description="ISO 4217 currency code")
    requested_destination: str = Field(..., min_length=1, max_length=255, description="Payout account / email")
    invoice_text: Optional[str] = Field(None, max_length=100000, description="Invoice notes/memo text for urgency screening")

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, v: str) -> str:
        clean = v.strip().upper()
        if clean not in SUPPORTED_CURRENCIES:
            raise ValueError(f"Unsupported currency '{clean}'. Supported: {', '.join(sorted(SUPPORTED_CURRENCIES))}.")
        return clean

    @field_validator("requested_destination")
    @classmethod
    def validate_destination(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("requested_destination must not be empty or whitespace only.")
        return cleaned


class InstructionCheckResponse(BaseModel):
    payment_id: str
    decision: Decision
    integrity_status: IntegrityStatus
    risk_flags: List[str]
    reasons: List[str]
    hold_id: Optional[int]
    integrity_hash: str


# ==========================================
# Integrity Status Schema
# ==========================================
class IntegrityStatusResponse(BaseModel):
    payment_id: str
    decision: Decision
    integrity_status: IntegrityStatus
    hold_id: Optional[int]
    integrity_hash: str


# ==========================================
# Hold Schemas
# ==========================================
class VerificationRecordRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    hold_id: int
    verifier: str
    channel: str
    notes: str
    created_at: datetime


class HoldRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    instruction_id: int
    status: HoldStatus
    reason: str
    risk_flags: List[str]
    created_by: str
    resolved_by: Optional[str]
    resolved_at: Optional[datetime]


class HoldDetailRead(BaseModel):
    id: int
    instruction_id: int
    payment_id: str
    status: HoldStatus
    reason: str
    risk_flags: List[str]
    ai_explanation: Optional[str] = Field(None, description="Advisory AI risk explanation")
    old_destination: Optional[str] = Field(None, description="Vetted destination from supplier profile")
    requested_destination: str = Field(..., description="Flagged destination on incoming payment instruction")
    created_by: str
    resolved_by: Optional[str]
    resolved_at: Optional[datetime]
    verifications: List[VerificationRecordRead] = Field(default_factory=list)


class VerificationRequestInput(BaseModel):
    channel: str = Field(..., min_length=1, max_length=100, description="Verification channel, e.g. PHONE_CALL")


class VerificationRequestResponse(BaseModel):
    hold_id: int
    channel: str
    checklist: List[str]
    source: str = Field(default="ai", description="Checklist source: 'ai' or 'fallback'")
    created_at: datetime


class HoldApproveRequest(BaseModel):
    channel: str = Field(..., min_length=1, max_length=100, description="Out-of-band verification channel")
    notes: str = Field(..., min_length=1, description="Mandatory evidence and verification notes")


class HoldRejectRequest(BaseModel):
    notes: str = Field(..., min_length=1, description="Mandatory rejection justification notes")


class HoldActionResponse(BaseModel):
    hold_id: int
    status: HoldStatus
    resolved_by: str
    resolved_at: datetime
    notes: str
    integrity_status: IntegrityStatus


# ==========================================
# Audit Event Schemas
# ==========================================
class AuditEventRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    payment_id: str
    event_type: str
    actor: str
    details: Dict[str, Any]
    created_at: datetime
