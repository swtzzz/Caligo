# Shared API Contracts

This directory contains shared API specifications and contract documentation between team modules:
- **Instruction Integrity Module**: Verifies payment instruction integrity before execution.
- **Payment Recovery Module**: Handles execution failures, reconciliation, and fund recovery via the shared PayPal adapter.

## Modules Interaction Model

```
   [ERP / AP System]
           │
           ▼
┌───────────────────────────────┐
│ Payment-Instruction Integrity │  ──► Blocks or Verifies instruction
└───────────────────────────────┘
           │ (Only when APPROVED with valid integrity_hash)
           ▼
┌───────────────────────────────┐
│      Payment Recovery         │  ──► Interacts with PayPal Adapter
└───────────────────────────────┘
```

