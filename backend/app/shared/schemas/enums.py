from enum import Enum


class IntegrityStatus(str, Enum):
    """
    Integrity status of a payment instruction.
    Owned exclusively by the Payment-Instruction Integrity module.

    CRITICAL ARCHITECTURAL BOUNDARY:
    Keep integrity status strictly separate from payment execution status
    (e.g., INITIATED, PENDING, COMPLETED, FAILED, REFUNDED), which is owned
    by the Payment Recovery module and PayPal adapter.
    """
    PENDING_CHECK = "PENDING_CHECK"
    APPROVED = "APPROVED"
    BLOCKED = "BLOCKED"


class Decision(str, Enum):
    """
    Automated decision output produced by the integrity rules engine.
    """
    ALLOW = "ALLOW"
    HOLD = "HOLD"


class HoldStatus(str, Enum):
    """
    Lifecycle status of an active hold placed on a payment instruction.
    """
    OPEN = "OPEN"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class RiskFlag(str, Enum):
    """
    Specific risk indicators identified during instruction evaluation.
    """
    DESTINATION_CHANGED = "DESTINATION_CHANGED"
    UNKNOWN_SUPPLIER = "UNKNOWN_SUPPLIER"
    URGENCY_LANGUAGE = "URGENCY_LANGUAGE"
    AMOUNT_ANOMALY = "AMOUNT_ANOMALY"

