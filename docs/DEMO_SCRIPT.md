# 3-5 Minute Live Pitch & Demo Script (Scenarios 1, 2 & 5)

**Hackathon Track**: Payments Security, AI Safety & Enterprise Payout Assurance  
**Product**: Payment-Instruction Integrity & Recovery Gatekeeper  
**Target Audience**: Hackathon Judges & Security Architects  

---

## 🕒 Overview & Timing Breakdown

| Segment | Duration | Focus |
| :--- | :--- | :--- |
| **1. The Problem & Architecture** | 0:45 | BEC attacks ($55B global losses), why execution gates must precede payout |
| **2. Scenario 1: Clean vs. BEC Scam** | 1:00 | Deterministic rules engine clearance vs. automatic HOLD on fake destination |
| **3. Scenario 2: Four-Eyes Compliance** | 1:15 | Out-of-band verification protocol, segregation of duties, master update |
| **4. Scenario 5: Downstream Guard** | 0:45 | Pre-payment execution gate (409 block) & hand-off to PayPal adapter |
| **5. Wrap-Up & Safety Invariants** | 0:30 | Cryptographic SHA-256 seal, Advisory AI constraints, fail-closed safety |

---

## 🎬 Step-by-Step Walkthrough

### 0. Pre-Flight Setup
- Open browser at `http://localhost:5173`.
- In Top Bar, confirm user is **Alice (Requester)**.
- If needed, click **"Reset Demo Data"** in the top bar to ensure a pristine database state.

---

### Segment 1: The Problem & Opening Hook (0:00 - 0:45)
**What to Say:**
> *"Judges, according to the FBI, Business Email Compromise accounts for over $55 Billion in losses. Attackers don't break PayPal's cryptography—they compromise a vendor's email and swap payout bank details on an invoice right before disbursement.*
>
> *Today, we present the **Payment-Instruction Integrity** gatekeeper. Our invariant is simple: **No money can ever leave a PayPal balance unless an instruction has been evaluated by our deterministic rules engine, sealed with SHA-256, and verified with 4-eyes compliance.**"*

---

### Segment 2: Scenario 1 — Clean Payment vs. BEC Scam (0:45 - 1:45)

#### Step 1A: Legitimate Payment (Happy Path)
1. Navigate to **New Payment Instruction** (`/instructions/new`).
2. Click **"Run Scenario 1: Legit Payment (ALLOW)"**.
   - Show that destination matches `supplier@business.com` for *Acme Supplies Co*.
3. Click **"Evaluate Payment Instruction"**.
   - **Show:** Status is immediately **APPROVED**, Decision is **ALLOW**, with **0 Risk Flags**.
   - **Point to:** The cryptographic SHA-256 seal generated on the spot.

**What to Say:**
> *"Here, Alice in Accounts Payable submits a routine $500 invoice. The deterministic engine matches the supplier's on-file destination in less than 2 milliseconds, assigns a SHA-256 seal, and clears it immediately for payment."*

#### Step 1B: BEC Phishing Scam (Payment Diversion Attack)
1. On the same page, click **"Run Scenario 2: BEC Scam (HOLD)"**.
   - Point to the invoice text containing urgency words (*"URGENT: bank details changed immediately"*).
2. Click **"Pre-fill from invoice text"** (Advisory AI).
   - Show how the AI extracts `fake-supplier@example.com` into the form.
   - Point out the badge: `[AI IS ADVISORY ONLY — RULES ENGINE DECIDES]`.
3. Click **"Evaluate Payment Instruction"**.
   - **Show:** Decision is **HOLD**, Status is **BLOCKED**.
   - Risk flags flagged: `DESTINATION_CHANGED`, `URGENCY_LANGUAGE`.

**What to Say:**
> *"Now, the attacker compromises Acme's email and sends a lookalike invoice demanding payment to `fake-supplier@example.com`. Our Advisory AI parses the invoice safely, but **the rules engine—not AI—makes the decision**. It catches the altered destination and BEC urgency keywords, locks the payment under Hold #1, and generates a SHA-256 tamper seal."*

---

### Segment 3: Scenario 2 — Out-of-Band Verification & 4-Eyes Approval (1:45 - 3:00)

1. Click **"Review Hold"** to open **Hold Investigation #1**.
   - Show the side-by-side diff:
     - On-file: `supplier@business.com`
     - Requested: `fake-supplier@example.com`
   - Read the Advisory AI explanation box summarizing the payment-diversion vulnerability.
2. Point out the **Segregation of Duties Banner**:
   - Because Alice created this instruction, the **Approve** and **Reject** buttons are disabled.
3. Switch Top Bar persona to **Bob (Verifier)**.
   - The approval controls activate!
4. Click **"Request Verification"** (channel: `Phone (on file)`).
   - Show the generated 5-step verification checklist:
     > *"Step 1: Call supplier on a phone number already on file—never a number from the invoice!"*
5. Fill the approval form:
   - Channel: `Phone (on file)`
   - Notes: `Spoke to Controller Jane Smith at primary corporate number on file (+1-555-0199); verified authorized account update.`
6. Click **"Approve & Update Destination"**.
   - Status updates to **APPROVED**.
   - Supplier master record destination is updated.
   - Click into **Suppliers** (`/suppliers`) to show the updated destination in the audit drawer.

**What to Say:**
> *"Notice our strict enterprise guardrails: Alice cannot approve her own payment. Bob, our compliance reviewer, switches in. He generates an independent out-of-band verification checklist, calls the phone on file, enters the evidence notes, and approves. Only then does the master record update."*

---

### Segment 4: Scenario 5 — Pre-Payment Guard & PayPal Execution (3:00 - 3:45)

1. Navigate to **Payment Journey** (`/journey?payment_id=...`).
2. Search or select a payment currently on **HOLD** (e.g. click **Scenario 2 (Scam)**).
3. Click the button: **"Test Execute Guard (Expect 409)"**.
   - **Show:** The system immediately blocks execution and displays:
     > `409 PAYMENT_BLOCKED: Payment instruction is on HOLD. Pre-payment guard halts execution before money can move.`
4. Now select an **APPROVED** payment (e.g. from Scenario 2 or Scenario 1).
5. Click **"Execute payment (stub)"**:
   - **Show:** Payout disburses with a PayPal Transaction ID (`STUB-PP-TXN-...`).
   - Downstream timeline populates with disbursement and ledger reconciliation records!

**What to Say:**
> *"Now we demonstrate how this integrates with my teammate's PayPal execution adapter. If anyone tries to trigger payment on a held instruction, our FastAPI guard throws an invariant `409 PAYMENT_BLOCKED`. Money cannot move. Once cleared, execution disburses cleanly and flows into the downstream reconciliation ledger."*

---

### Segment 5: Conclusion & Security Guarantees (3:45 - 4:15)
**What to Say:**
> *"In summary, our architecture guarantees:
> 1. **Rules, not AI, decide**: AI only explains and extracts; it cannot flip a status.
> 2. **Cryptographic Sealing**: Tampering with the database voids the SHA-256 seal.
> 3. **Fail-Closed**: Unknown instructions default to BLOCKED.
> 4. **True Segregation of Duties**: Requesters cannot approve their own payments.
>
> Thank you, and we're ready for your questions!"*

---

## 🛟 Live Demo Backup Plan (If UI or Network Fails)

If a browser glitch, projector freeze, or local UI failure occurs during the live presentation, execute the automated runner in your terminal:

```powershell
python scripts/run_demo.py
```

- This script executes Scenarios 1, 2, and 5 programmatically through the FastAPI test engine in **< 1.5 seconds**.
- It prints rich console banners showing every step, HTTP status code, cryptographic seal, and audit log event.
- Point to the terminal output to prove that all invariants, RBAC checks, and guards pass!

