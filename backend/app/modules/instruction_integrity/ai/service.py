"""
AI Advisory Service for Payment-Instruction Integrity.
================================================================================
CRITICAL ARCHITECTURAL GUARANTEE:
The AI layer is strictly advisory.
Under NO CIRCUMSTANCES may any function in this module:
  - Call approve_hold() or reject_hold()
  - Change Hold.status or PaymentInstruction.integrity_status
  - Decide whether a payment instruction is ALLOW or HOLD
All compliance decisions remain 100% deterministic, governed solely by rules.py.
================================================================================
"""

from datetime import datetime, timezone
import logging
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.modules.instruction_integrity.ai.client import AIServiceError, get_ai_client
from app.modules.instruction_integrity.ai.prompts import (
    INVOICE_EXTRACTION_SYSTEM_PROMPT,
    RISK_EXPLANATION_SYSTEM_PROMPT,
    VERIFICATION_CHECKLIST_SYSTEM_PROMPT,
    build_invoice_extraction_user_prompt,
    build_risk_explanation_user_prompt,
    build_verification_checklist_user_prompt,
)
from app.modules.instruction_integrity.ai.schemas import (
    InvoiceExtractionRequest,
    InvoiceExtractionResponse,
    InvoiceExtractionSchema,
    RiskExplanationSchema,
    VerificationChecklistSchema,
)
from app.modules.instruction_integrity.exceptions import HoldNotFoundError
from app.modules.instruction_integrity.models import AuditEvent, Hold

logger = logging.getLogger(__name__)


def _log_ai_audit(
    db: Session,
    payment_id: str,
    actor: str,
    details: Dict[str, Any],
) -> None:
    """Helper to record AI_ASSIST audit events without circular dependencies."""
    audit = AuditEvent(
        payment_id=payment_id,
        event_type="AI_ASSIST",
        actor=actor,
        details=details,
        created_at=datetime.now(timezone.utc),
    )
    db.add(audit)
    db.flush()


def generate_static_checklist(hold: Hold, supplier: Optional[Any]) -> List[str]:
    """
    Static verification checklist template fallback.
    """
    supp_name = supplier.name if supplier else "the supplier"
    supp_dest = supplier.approved_destination if supplier else "unknown"

    return [
        f"1. Call {supp_name} on a phone number already on file (never a number from the invoice).",
        f"2. Confirm the new destination '{hold.instruction.requested_destination}' verbally with an authorized finance officer.",
        f"3. Confirm that previous destination '{supp_dest}' is deprecated and record the business justification.",
        "4. Obtain verbal confirmation of the exact invoice number, invoice date, and monetary amount.",
        "5. Document verifier identity, date/time of call, and contact's corporate title in verification notes.",
    ]


def extract_instruction_from_text(
    db: Session,
    payload: InvoiceExtractionRequest,
    actor: str = "system:ai_assistant",
) -> InvoiceExtractionResponse:
    """
    Extracts structured payment instruction fields from raw invoice text.
    - Advisory only: Does not create any PaymentInstruction or Hold in the database.
    - Sanitizes and isolates untrusted text to prevent prompt injection.
    - If AI fails or returns invalid schema, returns an error response, never a hallucinated guess.
    - Writes an AI_ASSIST audit event without logging the full raw invoice text.
    """
    client = get_ai_client()
    user_prompt = build_invoice_extraction_user_prompt(payload.invoice_text)

    try:
        raw_dict = client.complete_json(
            system_prompt=INVOICE_EXTRACTION_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            schema=InvoiceExtractionSchema,
        )
        extraction = InvoiceExtractionSchema.model_validate(raw_dict)

        # Audit event without logging raw invoice text or sensitive secrets
        _log_ai_audit(
            db=db,
            payment_id="PRE_CHECK_EXTRACTION",
            actor=actor,
            details={
                "feature": "invoice_extraction",
                "fallback": False,
                "text_length": len(payload.invoice_text),
                "extracted_fields": {
                    "has_supplier": extraction.supplier_name is not None,
                    "has_invoice_id": extraction.invoice_id is not None,
                    "has_amount": extraction.amount is not None,
                    "has_destination": extraction.payment_destination is not None,
                    "urgency_count": len(extraction.urgency_phrases),
                },
            },
        )
        db.commit()

        return InvoiceExtractionResponse(
            success=True,
            data=extraction,
            error=None,
        )

    except Exception as e:
        logger.warning(f"Invoice extraction AI failure: {type(e).__name__}: {str(e)}")
        _log_ai_audit(
            db=db,
            payment_id="PRE_CHECK_EXTRACTION",
            actor=actor,
            details={
                "feature": "invoice_extraction",
                "fallback": True,
                "text_length": len(payload.invoice_text),
                "error": f"{type(e).__name__}: {str(e)}",
            },
        )
        db.commit()

        return InvoiceExtractionResponse(
            success=False,
            data=None,
            error="Failed to extract structured fields from invoice text.",
        )


def explain_hold(
    db: Session,
    hold_id: int,
    actor: str = "system:ai_assistant",
) -> str:
    """
    Generates and caches a plain-English explanation for why a hold was placed.
    - Caches output on the Hold model (hold.ai_explanation) so repeated calls do not hit the AI.
    - Explains ONLY the flags the rules engine found.
    - Never changes hold or instruction status.
    - If AI fails, returns a safe fallback message without crashing (never 500).
    """
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    # Cache hit: Return existing explanation
    if hold.ai_explanation and hold.ai_explanation.strip():
        return hold.ai_explanation

    client = get_ai_client()
    instruction = hold.instruction
    supplier = instruction.supplier
    old_dest = supplier.approved_destination if supplier else None

    user_prompt = build_risk_explanation_user_prompt(
        risk_flags=hold.risk_flags,
        reasons=[hold.reason],
        old_destination=old_dest,
        requested_destination=instruction.requested_destination,
        amount=str(instruction.amount),
        currency=instruction.currency,
        supplier_name=supplier.name if supplier else None,
    )

    try:
        raw_dict = client.complete_json(
            system_prompt=RISK_EXPLANATION_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            schema=RiskExplanationSchema,
        )
        parsed = RiskExplanationSchema.model_validate(raw_dict)
        explanation_text = parsed.explanation

        # Store explanation in database cache
        hold.ai_explanation = explanation_text

        _log_ai_audit(
            db=db,
            payment_id=instruction.payment_id,
            actor=actor,
            details={
                "feature": "risk_explanation",
                "fallback": False,
                "hold_id": hold.id,
                "diversion_risk": parsed.diversion_risk,
            },
        )
        db.commit()
        return explanation_text

    except Exception as e:
        logger.warning(f"AI Risk Explanation failed for hold {hold_id}: {type(e).__name__}: {str(e)}")
        fallback_msg = (
            "Risk explanation is currently unavailable. "
            f"Review flagged risk indicators directly: {', '.join(hold.risk_flags)}."
        )

        _log_ai_audit(
            db=db,
            payment_id=instruction.payment_id,
            actor=actor,
            details={
                "feature": "risk_explanation",
                "fallback": True,
                "hold_id": hold.id,
                "error": f"{type(e).__name__}: {str(e)}",
            },
        )
        db.commit()
        return fallback_msg


def generate_checklist(
    db: Session,
    hold_id: int,
    actor: str = "system:ai_assistant",
) -> Tuple[List[str], str]:
    """
    Generates verification checklist for a held payment instruction.
    Returns: (checklist, source) where source is 'ai' or 'fallback'.
    If the AI fails, times out, or returns invalid schema, automatically falls back to static template.
    """
    hold = db.query(Hold).filter(Hold.id == hold_id).first()
    if not hold:
        raise HoldNotFoundError(f"Hold with ID {hold_id} not found.")

    instruction = hold.instruction
    supplier = instruction.supplier
    old_dest = supplier.approved_destination if supplier else None

    client = get_ai_client()
    user_prompt = build_verification_checklist_user_prompt(
        supplier_name=supplier.name if supplier else None,
        old_destination=old_dest,
        requested_destination=instruction.requested_destination,
        amount=str(instruction.amount),
        currency=instruction.currency,
        risk_flags=hold.risk_flags,
    )

    try:
        raw_dict = client.complete_json(
            system_prompt=VERIFICATION_CHECKLIST_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            schema=VerificationChecklistSchema,
        )
        parsed = VerificationChecklistSchema.model_validate(raw_dict)

        if not parsed.checklist or len(parsed.checklist) < 2:
            raise AIServiceError("AI checklist returned insufficient steps.")

        _log_ai_audit(
            db=db,
            payment_id=instruction.payment_id,
            actor=actor,
            details={
                "feature": "verification_checklist",
                "fallback": False,
                "hold_id": hold.id,
                "step_count": len(parsed.checklist),
            },
        )
        db.commit()
        return parsed.checklist, "ai"

    except Exception as e:
        logger.warning(
            f"AI Checklist generation failed for hold {hold_id}: {type(e).__name__}: {str(e)}. "
            "Falling back to static template."
        )

        # Fallback to static template
        fallback_checklist = generate_static_checklist(hold, supplier)

        _log_ai_audit(
            db=db,
            payment_id=instruction.payment_id,
            actor=actor,
            details={
                "feature": "verification_checklist",
                "fallback": True,
                "hold_id": hold.id,
                "error": f"{type(e).__name__}: {str(e)}",
            },
        )
        db.commit()
        return fallback_checklist, "fallback"
