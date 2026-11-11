# Shared Payment Contract [PROPOSED, needs teammate sign-off]

## Status: PROPOSED
**Author**: Payment-Instruction Integrity Module Owner  
**Audience**: Teammate (Payment Recovery & PayPal Adapter Owner)  
**Date**: November 2026  

---

## 1. Architectural Overview & Ownership Division

To preserve strict segregation of duties and security guarantees across our two modules:

| Domain | Responsible Module | Owner | Permitted Actions |
| :--- | :--- | :--- | :--- |
| **Pre-Payment Integrity** | `instruction_integrity` | Me | Evaluates rules, computes SHA-256 seal, places/resolves holds, manages `integrity_status`. |
| **Payment Execution & Adapter** | `integrations/paypal` & `payment_recovery` | Teammate | Invokes PayPal Payouts API, tracks disbursement, manages `payment_status` & `paypal_transaction_id`. |
| **Post-Payment Recovery** | `payment_recovery` | Teammate | Handles disputes, chargebacks, clawbacks, and reconciliation. |

### The Golden Invariant
> **Payment Execution MUST NOT move money unless `integrity_status == APPROVED` and the cryptographic SHA-256 seal validates.**  
> Recovery workflows **MUST NEVER bypass, suppress, or modify an active security hold**.

---

## 2. Proposed Shared Payment Schema

This schema defines the shared entity contract that links a pre-payment instruction to downstream disbursement and recovery:

| Field Name | Type | Nullable | Field Owner | Description |
| :--- | :--- | :--- | :--- | :--- |
| `payment_id` | `String` | No | Shared (ID) | Unique system payment reference (e.g., `PAY-2026-001`). |
| `invoice_id` | `String` | No | Shared (ID) | Supplier invoice identifier (e.g., `INV-88910`). |
| `supplier_id` | `Integer` | No | Integrity | Registered supplier reference. |
| `amount` | `Decimal` | No | Shared | Monetary disbursement amount. |
| `currency` | `String(3)` | No | Shared | ISO 4217 3-letter currency code (e.g., `USD`, `EUR`). |
| `approved_destination` | `String` | No | Integrity | Master on-file payout address / account registered for the supplier. |
| `requested_destination` | `String` | No | Integrity | Destination extracted or requested on the invoice. |
| `integrity_status` | `Enum` | No | **Integrity Module** | `PENDING_CHECK`, `APPROVED`, `BLOCKED`. |
| `integrity_hash` | `String(64)`| No | **Integrity Module** | `SHA256(supplier_id \| destination \| amount \| currency)`. |
| `paypal_transaction_id`| `String` | Yes | **Teammate (Adapter)** | PayPal Payout item ID or transaction hash returned by PayPal. |
| `payment_status` | `Enum` | No | **Teammate (Recovery)**| `PENDING`, `EXECUTED`, `FAILED`, `DISPUTED`, `RECOVERED`. |
| `audit_history` | `List[JSON]`| No | Both (Append-only) | Immutable event log entries. |

---

## 3. Integration API: How Teammate Calls My Module

Teammate's execution endpoint (e.g., in `modules/payment_recovery/` or `integrations/paypal/`) imports **only** from `app.modules.instruction_integrity.public` or `app.modules.instruction_integrity.guards`:

### Option A: FastAPI Guard Dependency (Recommended)
```python
from fastapi import APIRouter, Depends
from app.modules.instruction_integrity.guards import require_integrity_cleared

router = APIRouter(prefix="/payments")

@router.post("/{payment_id}/execute")
def execute_payment(
    payment_id: str,
    integrity = Depends(require_integrity_cleared),
):
    # Integrity is guaranteed:
    # 1. Status is APPROVED
    # 2. SHA-256 seal is valid
    # 3. Not tampered with
    return paypal_adapter.execute_payout(payment_id)
```

### Option B: Python Function Assertion
```python
from app.modules.instruction_integrity.public import assert_payment_cleared, PaymentBlockedError

try:
    assert_payment_cleared(payment_id)
    # Proceed with PayPal payout
except PaymentBlockedError as exc:
    # Stop! Payment is blocked or on hold
    logger.error("Payout blocked: %s (hold_id: %s)", exc.message, exc.hold_id)
```

---

## 4. Error Contract (HTTP 409)

When a payment is not cleared for execution, `require_integrity_cleared` responds with **HTTP 409 Conflict**:

```json
{
  "error": "PAYMENT_BLOCKED",
  "message": "Payment 'PAY-SCAM-01' is blocked from execution. Integrity status is BLOCKED.",
  "hold_id": 42
}
```

If the `payment_id` has never been evaluated or is unknown:
```json
{
  "error": "PAYMENT_BLOCKED",
  "message": "Payment instruction 'PAY-UNKNOWN' has not been evaluated or does not exist.",
  "hold_id": null
}
```

---

## 5. Teammate Sign-off Checklist
- [ ] Confirm `payment_status` enum values (`PENDING`, `EXECUTED`, `FAILED`, `DISPUTED`, `RECOVERED`).
- [ ] Agree that `require_integrity_cleared` wraps the real PayPal execution endpoint.
- [ ] Agree that recovery workflows append to the shared audit trail rather than modifying past integrity records.
- [ ] Sign off on proposed schema fields.

