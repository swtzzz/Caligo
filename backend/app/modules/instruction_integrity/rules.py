"""
Decision Engine for Payment-Instruction Integrity.
Pure functions only: deterministic, zero AI, zero network calls, zero external I/O.
"""

from decimal import Decimal, InvalidOperation
import hashlib
from typing import Any, List, Optional

from app.shared.schemas.enums import Decision, RiskFlag
from app.modules.instruction_integrity.schemas import RuleEvaluationResult

# Standard high-risk urgency & BEC pattern phrases
DEFAULT_URGENCY_KEYWORDS = [
    "urgent",
    "immediately",
    "new bank details",
]


def compute_integrity_hash(
    supplier_id: Any,
    destination: str,
    amount: float | Decimal | str,
    currency: str,
) -> str:
    """
    Computes a cryptographic SHA-256 seal of the critical payment instruction fields:
        SHA-256(supplier_id | destination | amount | currency)

    If any of these fields change later, this hash becomes invalid,
    ensuring that no previous approval can be replayed or hijacked.
    """
    norm_supplier = str(supplier_id).strip() if supplier_id is not None else "NONE"
    norm_destination = str(destination).strip().lower() if destination else ""

    # Normalize monetary amount to 2 decimal places for consistent hashing
    try:
        dec_amount = Decimal(str(amount))
        norm_amount = f"{dec_amount:.2f}"
    except (InvalidOperation, ValueError, TypeError):
        norm_amount = str(amount).strip()

    norm_currency = str(currency).strip().upper() if currency else "USD"

    payload = f"{norm_supplier}|{norm_destination}|{norm_amount}|{norm_currency}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def check_urgency_language(
    text: Optional[str],
    keywords: Optional[List[str]] = None,
) -> bool:
    """
    Pure keyword scanner for social engineering and urgency indicators
    commonly seen in Business Email Compromise (BEC) attacks.
    """
    if not text:
        return False

    cleaned_text = text.lower()
    search_keywords = keywords if keywords is not None else DEFAULT_URGENCY_KEYWORDS

    return any(keyword.lower() in cleaned_text for keyword in search_keywords)


def check_amount_anomaly(
    amount: float | Decimal | str,
    threshold: float = 100000.00,
) -> bool:
    """
    Stub for detecting anomalous payment amounts.
    Flags amounts exceeding threshold or invalid non-positive amounts.
    """
    try:
        val = float(amount)
        return val <= 0 or val >= threshold
    except (ValueError, TypeError):
        return True


def evaluate_instruction_rules(
    supplier: Optional[Any],
    requested_destination: str,
    amount: float | Decimal | str,
    currency: str = "USD",
    context_text: Optional[str] = None,
    amount_threshold: float = 100000.00,
) -> RuleEvaluationResult:
    """
    Evaluates payment instruction fields against deterministic security rules.

    Pure function:
    1. Compares requested_destination to supplier.approved_destination (case-insensitive, trimmed).
    2. Identifies unknown suppliers.
    3. Screens context text for urgency keywords.
    4. Evaluates amount anomaly stub.
    5. Computes SHA-256 integrity hash.
    6. Returns Decision (ALLOW or HOLD), risk_flags, human-readable reasons, and integrity_hash.

    Invariant: Any HOLD flag means the payment is blocked. Nothing may override a HOLD except a verified approval.
    """
    risk_flags: List[RiskFlag] = []
    reasons: List[str] = []

    # 1. Supplier Existence & Destination Comparison
    clean_requested = requested_destination.strip().lower() if requested_destination else ""

    if supplier is None:
        risk_flags.append(RiskFlag.UNKNOWN_SUPPLIER)
        reasons.append("Supplier is unknown or not registered in the approved supplier database.")
        supplier_id_for_hash = "UNKNOWN"
    else:
        supplier_id_for_hash = getattr(supplier, "id", "UNKNOWN")
        approved_dest_raw = getattr(supplier, "approved_destination", "") or ""
        clean_approved = approved_dest_raw.strip().lower()

        if clean_requested != clean_approved:
            risk_flags.append(RiskFlag.DESTINATION_CHANGED)
            reasons.append(
                f"Requested destination '{requested_destination.strip()}' does not match "
                f"the approved destination '{approved_dest_raw.strip()}'."
            )

    # 2. Urgency Language Screen
    if context_text and check_urgency_language(context_text):
        risk_flags.append(RiskFlag.URGENCY_LANGUAGE)
        reasons.append(
            "High-risk urgency keywords or bank update language detected in instruction memo/context."
        )

    # 3. Amount Anomaly Check (stub)
    if check_amount_anomaly(amount, threshold=amount_threshold):
        risk_flags.append(RiskFlag.AMOUNT_ANOMALY)
        reasons.append(
            f"Payment amount '{amount}' exceeds standard threshold of {amount_threshold:,.2f} "
            "or is non-positive."
        )

    # 4. Cryptographic Integrity Hash
    integrity_hash = compute_integrity_hash(
        supplier_id=supplier_id_for_hash,
        destination=requested_destination,
        amount=amount,
        currency=currency,
    )

    # 5. Core Decision Rule: Any HOLD flag means the payment is blocked.
    decision = Decision.HOLD if len(risk_flags) > 0 else Decision.ALLOW

    return RuleEvaluationResult(
        decision=decision,
        risk_flags=risk_flags,
        reasons=reasons,
        integrity_hash=integrity_hash,
    )

