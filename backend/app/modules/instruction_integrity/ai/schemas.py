"""
Pydantic schemas for Advisory AI inputs and outputs.
"""

from decimal import Decimal
from typing import List, Optional
from pydantic import BaseModel, Field


# ==========================================
# 1. Invoice Extraction Schemas
# ==========================================
class InvoiceExtractionSchema(BaseModel):
    """
    Extracted structured payment instruction fields.
    Missing fields MUST be null, never hallucinated or guessed.
    """
    supplier_name: Optional[str] = Field(None, description="Name of the supplier or vendor")
    invoice_id: Optional[str] = Field(None, description="Reference invoice number")
    amount: Optional[Decimal] = Field(None, description="Monetary sum to disburse")
    currency: Optional[str] = Field(None, description="ISO 4217 currency code (e.g., USD, EUR)")
    payment_destination: Optional[str] = Field(None, description="Recipient payout email or bank account")
    due_date: Optional[str] = Field(None, description="Payment due date if stated")
    urgency_phrases: List[str] = Field(default_factory=list, description="Phrases indicating rush or urgency")
    bank_change_wording: Optional[str] = Field(None, description="Statements regarding altered or updated bank details")


class InvoiceExtractionRequest(BaseModel):
    invoice_text: str = Field(..., min_length=1, description="Raw invoice text, email body, or memo")


class InvoiceExtractionResponse(BaseModel):
    success: bool
    data: Optional[InvoiceExtractionSchema] = None
    error: Optional[str] = None


# ==========================================
# 2. Risk Explanation Schemas
# ==========================================
class RiskExplanationSchema(BaseModel):
    """
    Plain-English explanation of the security flags identified by the rules engine.
    May only explain the flags the rules engine found, not invent new ones.
    """
    explanation: str = Field(..., description="Plain-English explanation of why this instruction is suspicious")
    diversion_risk: str = Field(..., description="Assessed risk level: HIGH, MEDIUM, LOW")
    flag_breakdowns: List[str] = Field(default_factory=list, description="Specific breakdown of each identified flag")


class RiskExplanationResponse(BaseModel):
    hold_id: int
    explanation: str
    cached: bool


# ==========================================
# 3. Verification Checklist Schemas
# ==========================================
class VerificationChecklistSchema(BaseModel):
    """
    4-6 concrete verification steps for compliance reviewers.
    """
    checklist: List[str] = Field(..., min_length=1, description="List of 4-6 actionable verification steps")

