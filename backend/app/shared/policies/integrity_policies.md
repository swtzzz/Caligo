# Shared Integrity & Execution Policies

1. **Pre-Execution Integrity Verification Requirement**
   Under no circumstances may the Payment Recovery module or PayPal adapter initiate disbursement for a payment instruction whose `integrity_status` is not `APPROVED`.

2. **Immutable Integrity Hash Seal**
   Any modification to `supplier_id`, `requested_destination`, `amount`, or `currency` immediately invalidates the computed `integrity_hash`.
   Re-verification is strictly mandatory.

3. **Strict Hold Override Policy**
   Any `HOLD` decision triggers `IntegrityStatus.BLOCKED`.
   Nothing may override a `HOLD` except an explicit, verified human approval recorded in `VerificationRecord`.

