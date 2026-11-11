"""
Service Layer for Payment-Instruction Integrity Module.
Orchestrates rule evaluation, cryptographic hashing, database persistence,
idempotent check evaluation, strict hold approvals, and audit logging.
"""

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session

from app.shared.schemas.enums import Decision, HoldStatus, IntegrityStatus
from app.modules.instruction_integrity.exceptions import (
    HoldConflictError,
    HoldNotFoundError,
    InstructionNotFoundError,
    InvalidEvidenceError,
    SegregationOfDutiesError,
    SupplierNotFoundError,
)
from app.modules.instruction_integrity.models import (
    AuditEvent,
    DestinationHistory,
    Hold,
    PaymentInstruction,
    Supplier,
    VerificationRecord,
)
from app.modules.instruction_integrity.rules import (
    compute_integrity_hash,
    evaluate_instruction_rules,
)
from app.modules.instruction_integrity.schemas import (
    HoldDetailRead,
    InstructionCheckRequest,
    InstructionCheckResponse,
    IntegrityStatusResponse,
    SupplierCreate,
    VerificationRecordRead,
)


def log_audit(
    db: Session,
    payment_id: str,
    event_type: str,
    actor: str,
    details: Dict[str, Any],
) -> AuditEvent:
    """Writes an immutable AuditEvent record to the database."""
    audit = AuditEvent(
        payment_id=payment_id,
        event_type=event_type,
        actor=actor,
        details=details,
        created_at=datetime.now(timezone.utc),
    )
    db.add(audit)
    db.flush()
    return audit


def get_supplier_by_id(db: Session, supplier_id: int) -> Optional[Supplier]:
    """Fetches a supplier by ID."""
    return db.query(Supplier).filter(Supplier.id == supplier_id).first()


def list_suppliers(db: Session) -> List[Supplier]:
    """Lists all registered suppliers."""
    return db.query(Supplier).order_by(Supplier.id.asc()).all()


def create_supplier(db: Session, supplier_in: SupplierCreate, approved_by: str = "system") -> Supplier:
    """Registers a new verified supplier and records initial destination history."""
    supplier = Supplier(
        name=supplier_in.name,
        approved_destination=supplier_in.approved_destination.strip(),
    )
    db.add(supplier)
    db.flush()

    history = DestinationHistory(
        supplier_id=supplier.id,
        destination=supplier_in.approved_destination.strip(),
        approved_by=approved_by,
        changed_at=datetime.now(timezone.utc),
    )
    db.add(history)
    db.commit()
    db.refresh(supplier)
    return supplier


def get_supplier_destination_history(db: Session, supplier_id: int) -> List[DestinationHistory]:
    """Returns destination change history for a supplier."""
    supplier = get_supplier_by_id(db, supplier_id)
    if not supplier:
        raise SupplierNotFoundError(f"Supplier with ID {supplier_id} not found.")
    return (
        db.query(DestinationHistory)
        .filter(DestinationHistory.supplier_id == supplier_id)
        .order_by(DestinationHistory.changed_at.desc())
        .all()
    )


def check_instruction(
    db: Session,
    data: InstructionCheckRequest,
    actor: str = "system:requester",
) -> InstructionCheckResponse:
    """
    Evaluates payment instruction against integrity rules.
    - Idempotency: If exact payment_id with identical details exists, returns existing result.
    - If details differ for the same payment_id, voids old result, re-evaluates, and logs audit.
    - Never flips HOLD to APPROVED outside of approve_hold.
    """
    existing: Optional[PaymentInstruction] = (
        db.query(PaymentInstruction)
        .filter(PaymentInstruction.payment_id == data.payment_id)
        .order_by(PaymentInstruction.id.desc())
        .first()
    )

    if existing:
        # Check if incoming details are identical (Idempotent call)
        same_supplier = existing.supplier_id == data.supplier_id
        same_destination = (
            existing.requested_destination.strip().lower()
            == data.requested_destination.strip().lower()
        )
        same_amount = Decimal(str(existing.amount)) == Decimal(str(data.amount))
        same_currency = existing.currency.strip().upper() == data.currency.strip().upper()

        if same_supplier and same_destination and same_amount and same_currency:
            # Identical request -> Return existing result without duplicates
            latest_hold = (
                db.query(Hold)
                .filter(Hold.instruction_id == existing.id)
                .order_by(Hold.id.desc())
                .first()
            )
            decision = (
                Decision.HOLD
                if existing.integrity_status == IntegrityStatus.BLOCKED
                else Decision.ALLOW
            )

            log_audit(
                db=db,
                payment_id=data.payment_id,
                event_type="INSTRUCTION_CHECK_IDEMPOTENT_HIT",
                actor=actor,
                details={
                    "instruction_id": existing.id,
                    "integrity_status": existing.integrity_status.value,
                    "hold_id": latest_hold.id if latest_hold else None,
                },
            )
            db.commit()

            return InstructionCheckResponse(
                payment_id=existing.payment_id,
                decision=decision,
                integrity_status=existing.integrity_status,
                risk_flags=latest_hold.risk_flags if latest_hold else [],
                reasons=[latest_hold.reason] if latest_hold and latest_hold.reason else [],
                hold_id=latest_hold.id if latest_hold else None,
                integrity_hash=existing.integrity_hash,
            )

        # Details differ for the same payment_id -> Void old result & re-evaluate
        old_open_hold = (
            db.query(Hold)
            .filter(Hold.instruction_id == existing.id, Hold.status == HoldStatus.OPEN)
            .first()
        )
        if old_open_hold:
            old_open_hold.status = HoldStatus.REJECTED
            old_open_hold.resolved_by = actor
            old_open_hold.resolved_at = datetime.now(timezone.utc)
            old_open_hold.reason = f"{old_open_hold.reason} (Superseded by updated instruction details)"

        log_audit(
            db=db,
            payment_id=data.payment_id,
            event_type="INSTRUCTION_DETAILS_CHANGED_VOIDED",
            actor=actor,
            details={
                "old_supplier_id": existing.supplier_id,
                "new_supplier_id": data.supplier_id,
                "old_destination": existing.requested_destination,
                "new_destination": data.requested_destination,
                "old_amount": str(existing.amount),
                "new_amount": str(data.amount),
                "old_currency": existing.currency,
                "new_currency": data.currency,
            },
        )

        supplier = get_supplier_by_id(db, data.supplier_id)
        eval_result = evaluate_instruction_rules(
            supplier=supplier,
            requested_destination=data.requested_destination,
            amount=data.amount,
            currency=data.currency,
            context_text=data.invoice_text,
        )

        new_status = (
            IntegrityStatus.APPROVED
            if eval_result.decision == Decision.ALLOW
            else IntegrityStatus.BLOCKED
        )

        existing.invoice_id = data.invoice_id
        existing.supplier_id = data.supplier_id
        existing.amount = data.amount
        existing.currency = data.currency
        existing.requested_destination = data.requested_destination
        existing.integrity_hash = eval_result.integrity_hash
        existing.integrity_status = new_status

        hold_id: Optional[int] = None
        if eval_result.decision == Decision.HOLD:
            new_hold = Hold(
                instruction_id=existing.id,
                status=HoldStatus.OPEN,
                reason="; ".join(eval_result.reasons) or "Integrity rule triggered hold",
                risk_flags=[f.value for f in eval_result.risk_flags],
                created_by=actor,
            )
            db.add(new_hold)
            db.flush()
            hold_id = new_hold.id

            log_audit(
                db=db,
                payment_id=data.payment_id,
                event_type="HOLD_PLACED",
                actor=actor,
                details={
                    "hold_id": new_hold.id,
                    "reason": new_hold.reason,
                    "risk_flags": new_hold.risk_flags,
                },
            )

        log_audit(
            db=db,
            payment_id=data.payment_id,
            event_type="INTEGRITY_CHECK_PERFORMED",
            actor=actor,
            details={
                "decision": eval_result.decision.value,
                "integrity_status": new_status.value,
                "risk_flags": [f.value for f in eval_result.risk_flags],
                "reasons": eval_result.reasons,
                "integrity_hash": eval_result.integrity_hash,
            },
        )

        db.commit()
        db.refresh(existing)

        return InstructionCheckResponse(
            payment_id=existing.payment_id,
            decision=eval_result.decision,
            integrity_status=new_status,
            risk_flags=[f.value for f in eval_result.risk_flags],
            reasons=eval_result.reasons,
            hold_id=hold_id,
            integrity_hash=eval_result.integrity_hash,
        )

    # First time seeing this payment_id
    supplier = get_supplier_by_id(db, data.supplier_id)
    eval_result = evaluate_instruction_rules(
        supplier=supplier,
        requested_destination=data.requested_destination,
        amount=data.amount,
        currency=data.currency,
        context_text=data.invoice_text,
    )

    initial_status = (
        IntegrityStatus.APPROVED
        if eval_result.decision == Decision.ALLOW
        else IntegrityStatus.BLOCKED
    )

    instruction = PaymentInstruction(
        payment_id=data.payment_id,
        invoice_id=data.invoice_id,
        supplier_id=data.supplier_id,
        amount=data.amount,
        currency=data.currency,
        requested_destination=data.requested_destination,
        integrity_hash=eval_result.integrity_hash,
        integrity_status=initial_status,
    )
    db.add(instruction)
    db.flush()

    hold_id = None
    if eval_result.decision == Decision.HOLD:
        hold = Hold(
            instruction_id=instruction.id,
            status=HoldStatus.OPEN,
            reason="; ".join(eval_result.reasons) or "Integrity rule triggered hold",
            risk_flags=[f.value for f in eval_result.risk_flags],
            created_by=actor,
        )
        db.add(hold)
        db.flush()
        hold_id = hold.id

        log_audit(
            db=db,
            payment_id=data.payment_id,
            event_type="HOLD_PLACED",
            actor=actor,
            details={
                "hold_id": hold.id,
                "reason": hold.reason,
                "risk_flags": hold.risk_flags,
            },
        )

    log_audit(
        db=db,
        payment_id=data.payment_id,
        event_type="INTEGRITY_CHECK_PERFORMED",
        actor=actor,
        details={
            "decision": eval_result.decision.value,
            "integrity_status": initial_status.value,
            "risk_flags": [f.value for f in eval_result.risk_flags],
            "reasons": eval_result.reasons,
            "integrity_hash": eval_result.integrity_hash,
        },
    )

    db.commit()
    db.refresh(instruction)

    return InstructionCheckResponse(
        payment_id=instruction.payment_id,
        decision=eval_result.decision,
        integrity_status=initial_status,
        risk_flags=[f.value for f in eval_result.risk_flags],
        reasons=eval_result.reasons,
        hold_id=hold_id,
        integrity_hash=eval_result.integrity_hash,
    )


def generate_verification_checklist(hold: Hold, supplier: Optional[Supplier]) -> List[str]:
    """
    Generates verification checklist from static template.
    ========================================================================
    AI HOOK: An LLM-based agent can be plugged in here to dynamically
    tailor the verification questions and risk countermeasures based on
    supplier anomaly history, transaction velocity, and geopolitical risk.
    ========================================================================
    """
    supp_name = supplier.name if supplier else "the supplier"
    supp_dest = supplier.approved_destination if supplier else "unknown"

    return [
        f"1. Call {supp_name} on a phone number already on file (never a number from the invoice).",
        f"2. Confirm the new destination '{hold.instruction.requested_destination}' verbally with an authorized finance officer.",
        f"3. Confirm that previous destination '{supp_dest}' is deprecated and record the business justification.",
        "4. Obtain verbal confirmation of the exact invoice number, invoice date, and monetary amount.",
        "5. Document verifier identity, date/time of call, and contact's corporate title in verification notes.",
    ]


def request_verification(
    db: Session,
    hold_id: int,
    requested_by: str,
    channel: str,
) -> Dict[str, Any]:
    """
    Records the independent verification channel and returns the verification checklist.
    """
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    if hold.status != HoldStatus.OPEN:
        raise HoldConflictError(
            f"Hold {hold_id} is already in status '{hold.status.value}'. Only OPEN holds can have verification requested."
        )

    if not channel or not channel.strip():
        raise InvalidEvidenceError("Verification channel must be provided and non-empty.")

    # Generate checklist via AI Advisory service with automatic static fallback
    from app.modules.instruction_integrity.ai.service import generate_checklist as ai_generate_checklist
    checklist, source = ai_generate_checklist(db=db, hold_id=hold_id, actor=requested_by)

    log_audit(
        db=db,
        payment_id=hold.instruction.payment_id,
        event_type="VERIFICATION_REQUESTED",
        actor=requested_by,
        details={
            "hold_id": hold.id,
            "channel": channel.strip(),
            "checklist": checklist,
            "source": source,
        },
    )
    db.commit()

    return {
        "hold_id": hold.id,
        "channel": channel.strip(),
        "checklist": checklist,
        "source": source,
        "created_at": datetime.now(timezone.utc),
    }


def approve_hold(
    db: Session,
    hold_id: int,
    verifier: str,
    channel: str,
    notes: str,
) -> Hold:
    """
    Approves a HOLD after verified out-of-band confirmation.
    ENFORCES STRICT RULES:
    1. Verifier must be different from hold.created_by (Segregation of Duties).
    2. Approval requires verifier, channel, and non-empty notes as evidence (422 on failure).
    3. Only OPEN holds can be approved (409 on conflict).
    4. Updates hold to APPROVED, instruction to APPROVED, updates supplier approved destination,
       adds DestinationHistory row, writes VerificationRecord, and records AuditEvent.
    5. Never let any code path flip HOLD to APPROVED other than approve_hold.
    """
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    # Rule 3: Only OPEN holds can be approved
    if hold.status != HoldStatus.OPEN:
        raise HoldConflictError(
            f"Hold {hold_id} is in status '{hold.status.value}'. Only OPEN holds can be approved."
        )

    # Rule 1: Verifier must be different from the creator (Segregation of duties)
    if verifier.strip().lower() == hold.created_by.strip().lower():
        raise SegregationOfDutiesError(
            f"User '{verifier}' cannot approve hold created by '{hold.created_by}'. "
            "Approval requires an independent verifier."
        )

    # Rule 2: Evidence validation
    if not verifier or not verifier.strip():
        raise InvalidEvidenceError("Verifier name/identifier is required.")
    if not channel or not channel.strip():
        raise InvalidEvidenceError("Verification channel is required.")
    if not notes or not notes.strip():
        raise InvalidEvidenceError("Approval requires non-empty notes as verification evidence.")

    instruction = hold.instruction
    now = datetime.now(timezone.utc)

    # Update hold
    hold.status = HoldStatus.APPROVED
    hold.resolved_by = verifier.strip()
    hold.resolved_at = now

    # Update instruction
    instruction.integrity_status = IntegrityStatus.APPROVED

    # Update supplier's approved destination and add DestinationHistory row
    supplier = instruction.supplier or (
        get_supplier_by_id(db, instruction.supplier_id) if instruction.supplier_id else None
    )
    if supplier:
        supplier.approved_destination = instruction.requested_destination.strip()
        history = DestinationHistory(
            supplier_id=supplier.id,
            destination=instruction.requested_destination.strip(),
            approved_by=verifier.strip(),
            changed_at=now,
        )
        db.add(history)

    # Write VerificationRecord
    verification = VerificationRecord(
        hold_id=hold.id,
        verifier=verifier.strip(),
        channel=channel.strip(),
        notes=notes.strip(),
        created_at=now,
    )
    db.add(verification)

    # Seal new integrity hash with approved parameters
    supp_id = supplier.id if supplier else "UNKNOWN"
    instruction.integrity_hash = compute_integrity_hash(
        supplier_id=supp_id,
        destination=instruction.requested_destination,
        amount=instruction.amount,
        currency=instruction.currency,
    )

    # Log audit event
    log_audit(
        db=db,
        payment_id=instruction.payment_id,
        event_type="HOLD_APPROVED",
        actor=verifier.strip(),
        details={
            "hold_id": hold.id,
            "channel": channel.strip(),
            "notes": notes.strip(),
            "updated_destination": instruction.requested_destination.strip(),
            "integrity_hash": instruction.integrity_hash,
        },
    )

    db.commit()
    db.refresh(hold)
    return hold


def reject_hold(
    db: Session,
    hold_id: int,
    verifier: str,
    notes: str,
) -> Hold:
    """
    Rejects a HOLD, leaving the payment instruction permanently BLOCKED.
    ENFORCES RULES:
    1. Only OPEN holds can be rejected (409 on conflict).
    2. Non-empty notes are required as justification (422 on failure).
    """
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    if hold.status != HoldStatus.OPEN:
        raise HoldConflictError(
            f"Hold {hold_id} is in status '{hold.status.value}'. Only OPEN holds can be rejected."
        )

    if not notes or not notes.strip():
        raise InvalidEvidenceError("Rejection justification notes must not be empty.")

    now = datetime.now(timezone.utc)
    hold.status = HoldStatus.REJECTED
    hold.resolved_by = verifier.strip()
    hold.resolved_at = now

    # Instruction remains BLOCKED
    instruction = hold.instruction
    instruction.integrity_status = IntegrityStatus.BLOCKED

    log_audit(
        db=db,
        payment_id=instruction.payment_id,
        event_type="HOLD_REJECTED",
        actor=verifier.strip(),
        details={
            "hold_id": hold.id,
            "notes": notes.strip(),
        },
    )

    db.commit()
    db.refresh(hold)
    return hold


def get_integrity_status(
    db: Session,
    payment_id: str,
    actor: str = "system",
) -> IntegrityStatusResponse:
    """
    Retrieves the integrity status for a payment instruction.
    TAMPER PROTECTION:
    Before returning APPROVED, recomputes the hash from the stored instruction
    and compares it to the stored integrity_hash. If it differs, returns BLOCKED.
    """
    instruction = (
        db.query(PaymentInstruction)
        .filter(PaymentInstruction.payment_id == payment_id)
        .order_by(PaymentInstruction.id.desc())
        .first()
    )
    if not instruction:
        raise InstructionNotFoundError(f"Payment instruction '{payment_id}' not found.")

    latest_hold = (
        db.query(Hold)
        .filter(Hold.instruction_id == instruction.id)
        .order_by(Hold.id.desc())
        .first()
    )
    hold_id = latest_hold.id if latest_hold else None

    # Tamper Protection Invariant
    supp_id = instruction.supplier_id if instruction.supplier_id is not None else "UNKNOWN"
    recomputed_hash = compute_integrity_hash(
        supplier_id=supp_id,
        destination=instruction.requested_destination,
        amount=instruction.amount,
        currency=instruction.currency,
    )

    if instruction.integrity_status == IntegrityStatus.APPROVED:
        if recomputed_hash != instruction.integrity_hash:
            # Stored instruction data was altered/tampered with!
            log_audit(
                db=db,
                payment_id=payment_id,
                event_type="TAMPER_DETECTED_INTEGRITY_MISMATCH",
                actor=actor,
                details={
                    "stored_hash": instruction.integrity_hash,
                    "recomputed_hash": recomputed_hash,
                    "stored_amount": str(instruction.amount),
                    "stored_destination": instruction.requested_destination,
                },
            )
            db.commit()

            return IntegrityStatusResponse(
                payment_id=payment_id,
                decision=Decision.HOLD,
                integrity_status=IntegrityStatus.BLOCKED,
                hold_id=hold_id,
                integrity_hash=instruction.integrity_hash,
            )

    decision = (
        Decision.ALLOW
        if instruction.integrity_status == IntegrityStatus.APPROVED
        else Decision.HOLD
    )

    log_audit(
        db=db,
        payment_id=payment_id,
        event_type="INTEGRITY_STATUS_RETRIEVED",
        actor=actor,
        details={
            "integrity_status": instruction.integrity_status.value,
            "decision": decision.value,
            "hold_id": hold_id,
        },
    )
    db.commit()

    return IntegrityStatusResponse(
        payment_id=payment_id,
        decision=decision,
        integrity_status=instruction.integrity_status,
        hold_id=hold_id,
        integrity_hash=instruction.integrity_hash,
    )


def list_holds(db: Session, status: Optional[HoldStatus] = None) -> List[Hold]:
    """Lists holds, optionally filtered by status."""
    query = db.query(Hold).order_by(Hold.id.desc())
    if status is not None:
        query = query.filter(Hold.status == status)
    return query.all()


def get_hold_detail(db: Session, hold_id: int) -> HoldDetailRead:
    """Returns detailed hold information including old vs requested destination and verifications."""
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    instruction = hold.instruction
    old_dest = instruction.supplier.approved_destination if instruction.supplier else None

    verifications = [
        VerificationRecordRead.model_validate(v) for v in hold.verifications
    ]

    return HoldDetailRead(
        id=hold.id,
        instruction_id=instruction.id,
        payment_id=instruction.payment_id,
        status=hold.status,
        reason=hold.reason,
        risk_flags=hold.risk_flags,
        ai_explanation=hold.ai_explanation,
        old_destination=old_dest,
        requested_destination=instruction.requested_destination,
        created_by=hold.created_by,
        resolved_by=hold.resolved_by,
        resolved_at=hold.resolved_at,
        verifications=verifications,
    )


def list_audit_events(db: Session, payment_id: Optional[str] = None) -> List[AuditEvent]:
    """Returns audit log records, optionally filtered by payment_id."""
    query = db.query(AuditEvent).order_by(AuditEvent.id.asc())
    if payment_id:
        query = query.filter(AuditEvent.payment_id == payment_id)
    return query.all()
