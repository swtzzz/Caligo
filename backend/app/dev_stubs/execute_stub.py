"""
Temporary Development Stubs for Payment Execution & Recovery Simulation.
==============================================================================
WARNING: TEMPORARY TESTING ENDPOINTS ONLY!
These stubs exist solely to facilitate local frontend testing and end-to-end
guard verification while the teammate builds the real Payment Recovery module
and PayPal adapter in `modules/payment_recovery/` and `integrations/paypal/`.

This router is mounted ONLY when `ENABLE_DEV_STUBS=true` in settings.
It performs NO network calls and holds NO PayPal credentials.
==============================================================================
"""

from datetime import datetime, timezone
from typing import Any, Dict, List
from fastapi import APIRouter, Depends, Path, status
from pydantic import BaseModel, Field

from app.modules.instruction_integrity.guards import require_integrity_cleared
from app.modules.instruction_integrity.public import IntegrityDecision


router = APIRouter(
    prefix="/dev",
    tags=["Development Stubs (Temporary)"],
)


class DevPaymentExecuteResponse(BaseModel):
    payment_id: str
    payment_status: str = "COMPLETED"
    paypal_transaction_id: str
    executed_at: str
    message: str = "Payment executed successfully via PayPal stub adapter."


class DevRecoveryEvent(BaseModel):
    event_id: str
    payment_id: str
    event_type: str
    status: str
    paypal_reference: str
    amount: float
    currency: str
    timestamp: str
    notes: str


@router.post(
    "/payments/{payment_id}/execute",
    response_model=DevPaymentExecuteResponse,
    status_code=status.HTTP_200_OK,
    summary="[STUB] Execute Payment Disbursement (Guarded by Integrity Clearance)",
    description=(
        "Simulates payment execution via the PayPal adapter. "
        "Enforces `require_integrity_cleared` so execution fails with HTTP 409 if "
        "the payment instruction is on hold, blocked, tampered, or unknown."
    ),
)
def stub_execute_payment(
    payment_id: str = Path(..., description="Payment ID to disburse"),
    integrity_decision: IntegrityDecision = Depends(require_integrity_cleared),
):
    """
    Executes a simulated payment disbursement.
    Guaranteed by `require_integrity_cleared`:
    If this function body executes, integrity_status is APPROVED and hash is sealed.
    """
    now_iso = datetime.now(timezone.utc).isoformat()
    clean_suffix = payment_id.replace("-", "").replace("_", "")[-6:] or "999001"
    stub_txn_id = f"STUB-PP-TXN-{clean_suffix.upper()}"

    return DevPaymentExecuteResponse(
        payment_id=payment_id,
        payment_status="COMPLETED",
        paypal_transaction_id=stub_txn_id,
        executed_at=now_iso,
        message="[DEV STUB] Payment executed successfully; pre-payment integrity clearance verified.",
    )


@router.get(
    "/payments/{payment_id}/recovery-events",
    response_model=List[DevRecoveryEvent],
    status_code=status.HTTP_200_OK,
    summary="[STUB] Get Simulated Payment State Divergence & Recovery Events",
    description="Simulates downstream ledger and recovery events for frontend timeline inspection.",
)
def stub_get_recovery_events(
    payment_id: str = Path(..., description="Payment ID to query"),
):
    """
    Returns simulated downstream recovery and ledger reconciliation events.
    Used by the frontend when VITE_USE_MOCK_RECOVERY=false to test live API polling.
    """
    now = datetime.now(timezone.utc)
    clean_suffix = payment_id.replace("-", "").replace("_", "")[-6:] or "999001"

    return [
        DevRecoveryEvent(
            event_id=f"REC-EVT-01-{clean_suffix}",
            payment_id=payment_id,
            event_type="PAYOUT_DISBURSED",
            status="COMPLETED",
            paypal_reference=f"PP-TXN-{clean_suffix}",
            amount=1500.0,
            currency="USD",
            timestamp=now.isoformat(),
            notes="[DEV STUB] PayPal Payouts API disbursement completed under verified integrity hash.",
        ),
        DevRecoveryEvent(
            event_id=f"REC-EVT-02-{clean_suffix}",
            payment_id=payment_id,
            event_type="RECONCILIATION_CONFIRMED",
            status="SETTLED",
            paypal_reference=f"PP-REC-{clean_suffix}",
            amount=1500.0,
            currency="USD",
            timestamp=now.isoformat(),
            notes="[DEV STUB] Enterprise ERP ledger matched transaction hash with PayPal balance.",
        ),
    ]


@router.post(
    "/reset",
    status_code=status.HTTP_200_OK,
    summary="[STUB] Reset Demo Database to Fresh Seeded State",
    description="Wipes all payment instructions, holds, verifications, and audit logs, and re-seeds clean demo suppliers.",
)
def stub_reset_database():
    """
    Resets the database for reliable, repeatable live demos.
    Available ONLY in dev stub mode.
    """
    from scripts.seed_demo import seed_demo_data
    seed_demo_data(wipe=True)
    return {
        "status": "RESET_SUCCESS",
        "message": "Demo data wiped and re-seeded successfully.",
        "suppliers_seeded": 3,
    }


