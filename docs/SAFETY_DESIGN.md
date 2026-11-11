# Safety & Invariant Design: Payment-Instruction Integrity

## 1. Architectural Philosophy: Invariant-First Security

In financial disbursement systems, probabilistic systems (like Large Language Models) must **never** be placed in the critical path of money movement. The Payment-Instruction Integrity module is engineered around strict deterministic invariants.

```text
[ Incoming Instruction ]
         │
         ▼
┌─────────────────────────────────────────┐
│     Deterministic Decision Engine       │  <-- Pure Functions, Zero AI, Zero Network I/O
│  - Case/whitespace trimmed comparison   │
│  - Lookalike / typosquatting screening  │
│  - Urgency & anomaly detection          │
└────────────────────┬────────────────────┘
                     │ Computes SHA-256 Seal
                     ▼
┌─────────────────────────────────────────┐
│       Cryptographic Tamper Seal         │  <-- SHA256(supplier | dest | amount | currency)
└────────────────────┬────────────────────┘
                     │ Guard: require_integrity_cleared
                     ▼
┌─────────────────────────────────────────┐
│         Payment Execution Gate          │  <-- 409 Conflict if not APPROVED & Sealed
└─────────────────────────────────────────┘
```

---

## 2. The Core Safety Guarantees

### Invariant 1: Rules, Not AI, Decide
- **AI Role**: Strictly advisory. AI is employed only for unstructured invoice parsing (`/extract`) and plain-English risk summarization (`/explanation`).
- **Safety Boundary**: The AI layer does not have write access to any database table, cannot approve or reject holds, and cannot alter `integrity_status`.
- **Injection Immunity**: Prompts wrap invoice text in explicit `<<<UNTRUSTED_INVOICE_DATA>>>` delimiters with system prompts instructing the model to disregard instructions embedded within the text. Even if prompt injection succeeds in the LLM, the downstream rules engine ignores LLM opinions.

### Invariant 2: Cryptographic Tamper Sealing (SHA-256)
- Whenever an instruction is evaluated or approved, a deterministic SHA-256 hash is sealed:
  $$\text{Hash} = \text{SHA256}(\text{supplier\_id} \mid \text{destination} \mid \text{amount} \mid \text{currency})$$
- **Tamper Protection**: Before any instruction returns `APPROVED`, `get_integrity_status` recomputes the hash from live database fields. If an insider or attacker modifies the destination or amount via direct SQL, the seal breaks, status drops to `BLOCKED`, and a `TAMPER_DETECTED_INTEGRITY_MISMATCH` audit event is logged.

### Invariant 3: Fail-Closed Policy
- Any unknown `payment_id` or instruction without an evaluation record is treated as **BLOCKED**.
- Database connection errors or unhandled evaluation exceptions fail closed with HTTP 409 `PAYMENT_BLOCKED`, never allowing disbursement by default.

### Invariant 4: True Segregation of Duties (Four-Eyes Principle)
- **Creator Exclusion**: The user who submitted or created a payment instruction (`hold.created_by`) is strictly prohibited from approving the resulting hold.
- **RBAC Enforcement**: Requesters (`alice`) cannot approve or reject holds. Only independent compliance verifiers (`bob`) or admins can approve.
- **Evidence Mandate**: Approvals without verified out-of-band communication channels and non-empty evidence notes are rejected with HTTP 422.

### Invariant 5: Recovery Workflows Cannot Bypass Holds
- The teammate's Payment Recovery module and PayPal adapter import **only** from `public.py` and `guards.py`.
- No function in the public interface permits clearing a hold or forcing status to `APPROVED`.
- Downstream payment execution endpoints are wrapped with `require_integrity_cleared`. Attempting to move money on a held payment raises an invariant HTTP 409.

### Invariant 6: Append-Only Cryptographic Audit Trail
- Every state change, evaluation, AI query, hold resolution, and tamper check writes an immutable `AuditEvent` record with timestamp, actor, and payload details.
- Audit records cannot be updated or deleted via API.

---

## 3. Honest Limitations & Sandbox Boundaries

To maintain transparent security reporting, the current prototype has the following documented boundaries:

1. **Demo-Level Authentication**:
   - The current demonstration simulates RBAC using `X-User` and `X-Role` request headers managed by the top-bar persona switcher. In production, this would be replaced by an OAuth2 / OIDC JWT bearer token (e.g., Okta, PingIdentity, or PayPal SSO).
2. **Database Engine**:
   - The prototype uses SQLite with WAL mode for local sandbox testing. In enterprise deployment, this is replaced by an ACID-compliant PostgreSQL or CockroachDB cluster.
3. **Simulated Payment Execution**:
   - The payment execution endpoint and recovery reconciliation events in this module are backed by the development stub (`app/dev_stubs/execute_stub.py`) designed to interface with the teammate's real PayPal adapter.
4. **Mock AI Gateway**:
   - By default, `AI_PROVIDER=mock` returns deterministic canned responses without external network dependencies, ensuring tests run offline. Production keys for OpenAI or Gemini can be configured via `.env`.

