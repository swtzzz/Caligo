"""
Public Integration Interface for Payment-Instruction Integrity Module.
==============================================================================
NOTICE TO COLLABORATING MODULES (Payment Recovery & PayPal Integrations):
1. THIS IS THE ONLY FILE external modules (e.g., payment_recovery, paypal adapter)
   are permitted to import from instruction_integrity.
2. NO OTHER MODULE MAY WRITE TO INSTRUCTION INTEGRITY TABLES.
   Database tables (PaymentInstruction, Hold, Supplier, DestinationHistory,
   VerificationRecord, AuditEvent) are strictly owned by this module.
3. This interface exposes READ-ONLY and ASSERTION capabilities.
   NO FUNCTION IS EXPOSED THAT CAN CHANGE A HOLD OR ALTER INTEGRITY STATUS.
   Recovery workflows MUST NEVER bypass, suppress, or modify an active security hold.
==============================================================================
"""

from typing import Any, Dict, List, NamedTuple, Optional
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.shared.schemas.enums import Decision, IntegrityStatus
from app.modules.instruction_integrity import service
from app.modules.instruction_integrity.exceptions import InstructionNotFoundError


class PaymentBlockedError(Exception):
    """
    Raised when assert_payment_cleared encounters a payment that is not
    in APPROVED integrity status, has failed tamper verification, or does not exist.
    """

    def __init__(
        self,
        message: str,
        hold_id: Optional[int] = None,
        reason: Optional[str] = None,
    ):
        super().__init__(message)
        self.message = message
        self.hold_id = hold_id
        self.reason = reason or message


class IntegrityDecision(NamedTuple):
    """
    Immutable representation of an integrity check decision.
    Can be unpacked as a tuple or accessed by attribute name.
    """
    decision: Decision
    integrity_status: IntegrityStatus
    hold_id: Optional[int]
    integrity_hash: Optional[str]


def get_integrity_decision(
    payment_id: str,
    db: Optional[Session] = None,
) -> IntegrityDecision:
    """
    Retrieves the integrity decision and status for a given payment_id.
    Includes the cryptographic tamper-hash recheck.
    
    If the payment instruction does not exist, fails closed by returning:
    (Decision.HOLD, IntegrityStatus.BLOCKED, None, None).
    """
    session = db or SessionLocal()
    try:
        status_resp = service.get_integrity_status(
            db=session,
            payment_id=payment_id,
            actor="public_interface",
        )
        return IntegrityDecision(
            decision=status_resp.decision,
            integrity_status=status_resp.integrity_status,
            hold_id=status_resp.hold_id,
            integrity_hash=status_resp.integrity_hash,
        )
    except InstructionNotFoundError:
        # Fail closed on unknown payment
        return IntegrityDecision(
            decision=Decision.HOLD,
            integrity_status=IntegrityStatus.BLOCKED,
            hold_id=None,
            integrity_hash=None,
        )
    finally:
        if db is None:
            session.close()


def assert_payment_cleared(
    payment_id: str,
    db: Optional[Session] = None,
) -> IntegrityDecision:
    """
    Guarantees pre-payment integrity invariance before money can move.
    
    Returns normally ONLY IF:
    1. The payment instruction exists.
    2. Its integrity_status is APPROVED.
    3. The SHA-256 seal is cryptographically valid against current instruction parameters.
    
    Otherwise raises PaymentBlockedError (fail closed) with reason and hold_id.
    """
    session = db or SessionLocal()
    try:
        try:
            status_resp = service.get_integrity_status(
                db=session,
                payment_id=payment_id,
                actor="public_interface:assert_cleared",
            )
        except InstructionNotFoundError:
            raise PaymentBlockedError(
                message=f"Payment instruction '{payment_id}' has not been evaluated or does not exist.",
                hold_id=None,
                reason="UNKNOWN_PAYMENT",
            )

        # Check integrity status
        if status_resp.integrity_status != IntegrityStatus.APPROVED:
            raise PaymentBlockedError(
                message=f"Payment '{payment_id}' is blocked from execution. Integrity status is {status_resp.integrity_status.value}.",
                hold_id=status_resp.hold_id,
                reason=f"STATUS_{status_resp.integrity_status.value}",
            )

        # Double check decision
        if status_resp.decision != Decision.ALLOW:
            raise PaymentBlockedError(
                message=f"Payment '{payment_id}' is on hold and cannot be executed.",
                hold_id=status_resp.hold_id,
                reason="DECISION_HOLD",
            )

        return IntegrityDecision(
            decision=status_resp.decision,
            integrity_status=status_resp.integrity_status,
            hold_id=status_resp.hold_id,
            integrity_hash=status_resp.integrity_hash,
        )
    finally:
        if db is None:
            session.close()


def list_integrity_events(
    payment_id: str,
    db: Optional[Session] = None,
) -> List[Dict[str, Any]]:
    """
    Read-only helper for populating shared payment journey timelines.
    Returns immutable audit events recorded by the integrity module for a payment.
    """
    session = db or SessionLocal()
    try:
        events = service.list_audit_events(db=session, payment_id=payment_id)
        return [
            {
                "id": evt.id,
                "payment_id": evt.payment_id,
                "event_type": evt.event_type,
                "actor": evt.actor,
                "details": evt.details,
                "created_at": evt.created_at.isoformat() if evt.created_at else None,
            }
            for evt in events
        ]
    finally:
        if db is None:
            session.close()

