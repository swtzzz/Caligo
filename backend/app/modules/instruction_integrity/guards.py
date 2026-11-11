"""
FastAPI Guard Dependency for Payment-Instruction Integrity.
==============================================================================
Teammate Integration Guide:
Use `require_integrity_cleared` as a dependency on any endpoint that triggers
money movement or payment execution (e.g., PayPal Payouts API disbursement).

Usage Example:
--------------
from fastapi import APIRouter, Depends
from app.modules.instruction_integrity.guards import require_integrity_cleared

router = APIRouter(prefix="/payments")

@router.post("/{payment_id}/execute")
def execute_payment(
    payment_id: str,
    integrity_decision = Depends(require_integrity_cleared),
):
    # If execution reaches this point, the payment instruction is guaranteed:
    # 1. Evaluated by the integrity rules engine
    # 2. Approved (either clean match or 4-eyes compliance verification)
    # 3. Cryptographically untampered (SHA-256 seal verified)
    #
    # Now disburse payment safely via the PayPal adapter:
    return {"status": "SUCCESS", "payment_id": payment_id}
==============================================================================
"""

from fastapi import Depends, HTTPException, Path, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.instruction_integrity.public import (
    IntegrityDecision,
    PaymentBlockedError,
    assert_payment_cleared,
)


def require_integrity_cleared(
    payment_id: str = Path(..., description="The unique payment identifier"),
    db: Session = Depends(get_db),
) -> IntegrityDecision:
    """
    FastAPI dependency ensuring payment instructions cannot move money unless APPROVED.
    Converts any PaymentBlockedError into an HTTP 409 Conflict response.
    
    Returns:
        IntegrityDecision: (decision, integrity_status, hold_id, integrity_hash)
        
    Raises:
        HTTPException (409):
            {"error": "PAYMENT_BLOCKED", "message": ..., "hold_id": ...}
    """
    try:
        return assert_payment_cleared(payment_id=payment_id, db=db)
    except PaymentBlockedError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "error": "PAYMENT_BLOCKED",
                "message": exc.message,
                "hold_id": exc.hold_id,
            },
        )

