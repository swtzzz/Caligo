# Module Integration Guide: Payment-Instruction Integrity & Payment Recovery

**Target Audience**: Teammate (Owner of `modules/payment_recovery/` and `integrations/paypal/`)  
**Author**: Payment-Instruction Integrity Module Owner  
**Status**: Ready for Integration  

---

## 1. Architectural Invariant & Ownership Matrix

Our platform splits into two clean boundaries to prevent unauthorized fund movements and Business Email Compromise (BEC):

```text
[ Incoming Invoice ]
         │
         ▼
┌──────────────────────────────────────────────┐
│  Payment-Instruction Integrity (My Module)   │
│  - Rules engine & SHA-256 seal computation   │
│  - Places/resolves holds (4-eyes compliance) │
│  - Owns `IntegrityStatus` & `HoldStatus`     │
└──────────────────────┬───────────────────────┘
                       │ MUST be APPROVED
                       ▼
┌──────────────────────────────────────────────┐
│ Payment Recovery & PayPal Adapter (Teammate) │
│  - require_integrity_cleared dependency      │
│  - Disburses money via PayPal Payouts API    │
│  - Owns `PaymentStatus` & PayPal credentials │
│  - Post-disbursement recovery & clawback     │
└──────────────────────────────────────────────┘
```

### Module Ownership Matrix

| Directory / File | Owner | Can Other Module Modify? |
| :--- | :--- | :--- |
| `backend/app/modules/instruction_integrity/` | **My Module** | ❌ **No**. Database tables and service methods are private. |
| `backend/app/modules/instruction_integrity/public.py` | **My Module** | ✅ **Import only**. This is the **ONLY** file your module may import. |
| `backend/app/modules/instruction_integrity/guards.py` | **My Module** | ✅ **Import only**. Contains the FastAPI dependency. |
| `backend/app/modules/payment_recovery/` | **Teammate** | ❌ I will not edit this directory. |
| `backend/app/integrations/paypal/` | **Teammate** | ❌ I will not edit this directory. |
| `backend/app/shared/schemas/` | **Shared** | ⚠️ Mutually agreed schemas only. |
| `frontend/src/api/recovery.ts` | **Teammate** | ✅ Edit this single file to point frontend to your endpoints. |
| `docs/INTEGRATION.md` | **Both** | Integration contract reference. |

---

## 2. The Golden Integration Rule: Zero Bypass

1. **Fail Closed**: If a `payment_id` has never been evaluated or is unknown, it is treated as **BLOCKED**.
2. **Strict Block Override**: Only an authorized human compliance reviewer using out-of-band verification can release an active hold.
3. **No Direct Table Writes**: External modules must never update `payment_instructions`, `holds`, or `suppliers` directly.
4. **Recovery Cannot Clear Holds**: Post-payment recovery workflows must never alter pre-payment integrity decisions.

---

## 3. How to Protect Your Payment Execution Endpoint

Whenever you disburse money (e.g. calling the PayPal Payouts API), protect the route with `require_integrity_cleared`.

### Option A: FastAPI Guard Dependency (Recommended)

```python
from fastapi import APIRouter, Depends, status
from app.modules.instruction_integrity.guards import require_integrity_cleared
from app.modules.instruction_integrity.public import IntegrityDecision

router = APIRouter(prefix="/payments", tags=["Payment Execution"])

@router.post("/{payment_id}/execute", status_code=status.HTTP_200_OK)
def execute_payment(
    payment_id: str,
    integrity_decision: IntegrityDecision = Depends(require_integrity_cleared),
):
    """
    Guaranteed by `require_integrity_cleared`:
    If this code executes, the payment instruction is:
    1. Evaluated by the integrity rules engine
    2. In APPROVED status (no active holds)
    3. Cryptographically untampered (SHA-256 seal verified)
    """
    # Now call your PayPal adapter safely:
    # result = paypal_adapter.disburse_payout(payment_id=payment_id)
    return {
        "payment_id": payment_id,
        "payment_status": "COMPLETED",
        "paypal_transaction_id": "PP-TXN-REAL-12345",
    }
```

### Option B: Python Function Call (Non-FastAPI Context)

If you are executing outside a FastAPI route:

```python
from app.modules.instruction_integrity.public import (
    assert_payment_cleared,
    PaymentBlockedError,
)

try:
    decision = assert_payment_cleared(payment_id)
    # Integrity is guaranteed: proceed with PayPal payout
except PaymentBlockedError as exc:
    # Money movement halted!
    logger.error("Payment %s blocked: %s (hold_id: %s)", payment_id, exc.message, exc.hold_id)
    raise
```

---

## 4. HTTP 409 Error Shape Contract

When an unapproved, held, tampered, or unknown payment is sent for execution, `require_integrity_cleared` returns **HTTP 409 Conflict**:

```json
{
  "error": "PAYMENT_BLOCKED",
  "message": "Payment 'PAY-2026-992' is blocked from execution. Integrity status is BLOCKED.",
  "hold_id": 42
}
```

If the payment was never evaluated (fail closed):
```json
{
  "error": "PAYMENT_BLOCKED",
  "message": "Payment instruction 'PAY-UNKNOWN' has not been evaluated or does not exist.",
  "hold_id": null
}
```

---

## 5. First Real Integration Checklist

When you are ready to connect your real PayPal adapter and Payment Recovery router:

1. **Implement your execute endpoint**:
   - Place your execute route under `app/modules/payment_recovery/` or `app/integrations/paypal/`.
   - Add `require_integrity_cleared` as a dependency.
2. **Mount your router**:
   - In `backend/app/main.py`, mount your router (e.g. `app.include_router(recovery_router, prefix=settings.API_V1_PREFIX)`).
   - Turn off dev stubs (`ENABLE_DEV_STUBS=false` in `.env`).
3. **Verify against tests**:
   - Run the integration test suite:
     ```bash
     pytest tests/test_integration_stub.py -v
     ```
   - All tests must pass against your real endpoint (or mocked PayPal client).
4. **Connect the Frontend**:
   - Open [`frontend/src/api/recovery.ts`](file:///c:/Local%20Projects/PayPal/frontend/src/api/recovery.ts).
   - Point `executePayment` and `getRecoveryEvents` to your real backend endpoints.
   - Set `VITE_USE_MOCK_RECOVERY=false` in `frontend/.env`.

