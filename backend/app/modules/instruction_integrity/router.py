"""
FastAPI Router for Payment-Instruction Integrity Module.
Provides REST API endpoints for instruction evaluation, supplier registry,
hold lifecycle management, verification checklist generation, and audit trail inspection.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.shared.schemas.enums import HoldStatus, IntegrityStatus
from app.modules.instruction_integrity import service
from app.modules.instruction_integrity.ai import service as ai_service
from app.modules.instruction_integrity.ai.schemas import (
    InvoiceExtractionRequest,
    InvoiceExtractionResponse,
    RiskExplanationResponse,
)
from app.modules.instruction_integrity.dependencies import AuthContext, get_auth_context
from app.modules.instruction_integrity.exceptions import ForbiddenRoleError, HoldNotFoundError, SupplierNotFoundError
from app.modules.instruction_integrity.models import Hold
from app.modules.instruction_integrity.schemas import (
    AuditEventRead,
    DestinationHistoryRead,
    ErrorResponse,
    HoldActionResponse,
    HoldApproveRequest,
    HoldDetailRead,
    HoldRead,
    HoldRejectRequest,
    InstructionCheckRequest,
    InstructionCheckResponse,
    IntegrityStatusResponse,
    SupplierCreate,
    SupplierRead,
    VerificationRequestInput,
    VerificationRequestResponse,
)

router = APIRouter(
    prefix="/integrity",
    tags=["Instruction Integrity"],
    responses={
        403: {"model": ErrorResponse, "description": "Forbidden - Insufficient permissions or segregation of duties violation"},
        404: {"model": ErrorResponse, "description": "Resource not found"},
        409: {"model": ErrorResponse, "description": "Conflict - Resource state transition invalid"},
        422: {"model": ErrorResponse, "description": "Unprocessable entity - Validation or evidence error"},
    },
)


def require_roles(auth: AuthContext, allowed: List[str]) -> None:
    """Helper to enforce role constraints consistently."""
    if auth.role not in allowed:
        raise ForbiddenRoleError(
            f"Role '{auth.role}' is not authorized for this operation. Required: {', '.join(allowed)}."
        )


# ==========================================
# 1. Payment Instruction Check
# ==========================================
@router.post(
    "/instructions/check",
    response_model=InstructionCheckResponse,
    summary="Evaluate Payment Instruction Integrity",
    status_code=status.HTTP_200_OK,
)
def check_instruction_endpoint(
    payload: InstructionCheckRequest,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Evaluates an incoming payment instruction against integrity rules.
    - Idempotent: Repeated calls with identical parameters return existing decision.
    - If details differ for the same payment_id, old result is voided and re-checked.
    - Flags destination mismatches, unknown suppliers, urgency language, and anomalous amounts.
    """
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.check_instruction(db=db, data=payload, actor=auth.user_id)


@router.post(
    "/instructions/extract",
    response_model=InvoiceExtractionResponse,
    summary="Extract Payment Instruction Fields from Invoice Text (Advisory AI)",
    status_code=status.HTTP_200_OK,
)
def extract_instruction_endpoint(
    payload: InvoiceExtractionRequest,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Advisory AI extraction of payment instruction fields from raw invoice text.
    - Advisory only: Does not create instructions or holds.
    - Missing fields are returned as null, never guessed.
    - Used by frontend to pre-fill the instruction check form.
    """
    require_roles(auth, ["requester", "verifier", "admin"])
    return ai_service.extract_instruction_from_text(db=db, payload=payload, actor=auth.user_id)


# ==========================================
# 2. Payment Integrity Status
# ==========================================
@router.get(
    "/payments/{payment_id}/integrity-status",
    response_model=IntegrityStatusResponse,
    summary="Get Payment Integrity Status",
)
def get_payment_integrity_status_endpoint(
    payment_id: str,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Returns the integrity status for a payment.
    TAMPER PROTECTION: Re-verifies stored data against the SHA-256 seal.
    If database tampering occurred, returns BLOCKED status.
    """
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.get_integrity_status(db=db, payment_id=payment_id, actor=auth.user_id)


# ==========================================
# 3. Supplier Registry Endpoints
# ==========================================
@router.post(
    "/suppliers",
    response_model=SupplierRead,
    status_code=status.HTTP_201_CREATED,
    summary="Register a Verified Supplier",
)
def create_supplier_endpoint(
    payload: SupplierCreate,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Registers a new supplier with an approved payout destination."""
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.create_supplier(db=db, supplier_in=payload, approved_by=auth.user_id)


@router.get(
    "/suppliers",
    response_model=List[SupplierRead],
    summary="List Registered Suppliers",
)
def list_suppliers_endpoint(
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Lists all registered suppliers."""
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.list_suppliers(db=db)


@router.get(
    "/suppliers/{supplier_id}",
    response_model=SupplierRead,
    summary="Get Supplier Details",
)
def get_supplier_endpoint(
    supplier_id: int,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Fetches a single supplier by ID."""
    require_roles(auth, ["requester", "verifier", "admin"])
    supplier = service.get_supplier_by_id(db, supplier_id)
    if not supplier:
        raise SupplierNotFoundError(f"Supplier with ID {supplier_id} not found.")
    return supplier


@router.get(
    "/suppliers/{supplier_id}/destination-history",
    response_model=List[DestinationHistoryRead],
    summary="Get Supplier Destination Change History",
)
def get_supplier_history_endpoint(
    supplier_id: int,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Returns the historical audit trail of destination changes for a supplier."""
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.get_supplier_destination_history(db=db, supplier_id=supplier_id)


# ==========================================
# 4. Hold Lifecycle Endpoints
# ==========================================
@router.get(
    "/holds",
    response_model=List[HoldRead],
    summary="List Holds",
)
def list_holds_endpoint(
    status_filter: Optional[HoldStatus] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Lists compliance holds, optionally filtered by status (OPEN, APPROVED, REJECTED)."""
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.list_holds(db=db, status=status_filter)


@router.get(
    "/holds/{hold_id}",
    response_model=HoldDetailRead,
    summary="Get Hold Details",
)
def get_hold_detail_endpoint(
    hold_id: int,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Returns complete details of a hold including flagged vs approved destination,
    risk flags, reasons, and verification records.
    """
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.get_hold_detail(db=db, hold_id=hold_id)


@router.get(
    "/holds/{hold_id}/explanation",
    response_model=RiskExplanationResponse,
    summary="Get Advisory AI Risk Explanation",
)
def get_hold_explanation_endpoint(
    hold_id: int,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Returns a plain-English explanation of why this payment instruction looks suspicious.
    - Generated on first call, cached on subsequent calls.
    - Advisory only: Never changes hold or instruction status.
    """
    require_roles(auth, ["requester", "verifier", "admin"])
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    was_cached = bool(hold.ai_explanation and hold.ai_explanation.strip())
    explanation = ai_service.explain_hold(db=db, hold_id=hold_id, actor=auth.user_id)

    return RiskExplanationResponse(
        hold_id=hold_id,
        explanation=explanation,
        cached=was_cached,
    )


@router.post(
    "/holds/{hold_id}/verification-request",
    response_model=VerificationRequestResponse,
    summary="Request Verification & Generate Checklist",
)
def request_verification_endpoint(
    hold_id: int,
    payload: VerificationRequestInput,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Initiates independent verification for a hold.
    Returns standard operating verification checklist for compliance reviewer.
    """
    require_roles(auth, ["verifier", "admin"])
    return service.request_verification(
        db=db,
        hold_id=hold_id,
        requested_by=auth.user_id,
        channel=payload.channel,
    )


@router.post(
    "/holds/{hold_id}/approve",
    response_model=HoldActionResponse,
    summary="Approve Hold with Verification Evidence",
)
def approve_hold_endpoint(
    hold_id: int,
    payload: HoldApproveRequest,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Approves a held payment instruction.
    - Requires verifier, channel, and non-empty notes evidence.
    - Enforces Segregation of Duties: Verifier cannot be the creator of the check.
    - Updates supplier approved destination and records DestinationHistory and VerificationRecord.
    """
    require_roles(auth, ["verifier", "admin"])
    hold = service.approve_hold(
        db=db,
        hold_id=hold_id,
        verifier=auth.user_id,
        channel=payload.channel,
        notes=payload.notes,
    )
    return HoldActionResponse(
        hold_id=hold.id,
        status=hold.status,
        resolved_by=hold.resolved_by or auth.user_id,
        resolved_at=hold.resolved_at,
        notes=payload.notes,
        integrity_status=hold.instruction.integrity_status,
    )


@router.post(
    "/holds/{hold_id}/reject",
    response_model=HoldActionResponse,
    summary="Reject Hold",
)
def reject_hold_endpoint(
    hold_id: int,
    payload: HoldRejectRequest,
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """
    Rejects a held payment instruction.
    - Sets Hold to REJECTED.
    - Keeps instruction permanently BLOCKED.
    - Requires non-empty justification notes.
    """
    require_roles(auth, ["verifier", "admin"])
    hold = service.reject_hold(
        db=db,
        hold_id=hold_id,
        verifier=auth.user_id,
        notes=payload.notes,
    )
    return HoldActionResponse(
        hold_id=hold.id,
        status=hold.status,
        resolved_by=hold.resolved_by or auth.user_id,
        resolved_at=hold.resolved_at,
        notes=payload.notes,
        integrity_status=hold.instruction.integrity_status,
    )


# ==========================================
# 5. Audit Log Inspection
# ==========================================
@router.get(
    "/audit",
    response_model=List[AuditEventRead],
    summary="Query Immutable Audit Trail",
)
def get_audit_trail_endpoint(
    payment_id: Optional[str] = Query(None, description="Optional payment reference filter"),
    db: Session = Depends(get_db),
    auth: AuthContext = Depends(get_auth_context),
):
    """Inspects immutable audit logs for compliance, auditing, and dispute defense."""
    require_roles(auth, ["requester", "verifier", "admin"])
    return service.list_audit_events(db=db, payment_id=payment_id)
