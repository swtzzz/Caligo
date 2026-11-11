# Payment Instruction Integrity Contract

## Overview
Before any payment instruction is sent to the PayPal adapter for execution, it MUST be evaluated and sealed by the Payment-Instruction Integrity module.

## Integrity Contract Fields

| Field | Type | Description |
|---|---|---|
| `payment_id` | String | Unique system payment reference |
| `invoice_id` | String | Commercial invoice identifier |
| `supplier_id` | Integer / String | Registered supplier reference |
| `amount` | Decimal / Float | Payment amount |
| `currency` | String (ISO 4217) | 3-letter currency code (e.g. `USD`, `EUR`) |
| `requested_destination` | String | Destination account / email |
| `integrity_hash` | String (SHA-256) | `SHA256(supplier_id \| destination \| amount \| currency)` |
| `integrity_status` | Enum | `PENDING_CHECK`, `APPROVED`, `BLOCKED` |

## Enforcement Invariants
1. **Segregation of Concerns**: Payment execution status is strictly decoupled from integrity status.
2. **Immutability via Hash**: If the destination, amount, or currency changes after approval, the integrity hash is invalidated.
3. **Strict Block Override Policy**: Any `HOLD` condition strictly blocks execution. Only a verified human compliance approval can release an active hold.

