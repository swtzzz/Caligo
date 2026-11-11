# Architecture: Payment-Instruction Integrity Module

## 1. Problem Statement
Business Email Compromise (BEC) and invoice manipulation attacks silently redirect accounts payable disbursements to fraudulent bank accounts or email destinations.
This module acts as an invariant gatekeeper that inspects payment instructions prior to disbursement.

## 2. Core Pillars
- **Deterministic Rules Engine**: Pure Python, zero AI, zero network calls. Compares destination against supplier's vetted destination, screens for high-risk urgency language, and detects anomalous amounts.
- **Cryptographic Integrity Sealing**: Generates a deterministic SHA-256 integrity hash:
  `SHA-256(supplier_id | destination | amount | currency)`
  Any post-approval alteration breaks the hash seal and aborts payment.
- **Segregation of Duties**: Hold resolution requires a recorded human verification record (channel, verifier identity, notes).
- **Separation of Domains**:
  - `instruction_integrity`: Owns `IntegrityStatus` (`PENDING_CHECK`, `APPROVED`, `BLOCKED`).
  - `payment_recovery`: Owns execution status and PayPal API interactions.

