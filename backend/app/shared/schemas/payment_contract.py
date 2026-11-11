from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field

from .enums import IntegrityStatus


class SharedPaymentContract(BaseModel):
    """
    Contract defining the payment instruction boundary between
    Payment-Instruction Integrity and Payment Recovery / PayPal integrations.
    """
    model_config = ConfigDict(from_attributes=True)

    payment_id: str = Field(..., description="Unique system payment identifier")
    invoice_id: str = Field(..., description="Associated invoice number")
    supplier_id: int = Field(..., description="Registered supplier identifier")
    amount: Decimal = Field(..., gt=Decimal("0.00"), description="Payment monetary amount")
    currency: str = Field(..., min_length=3, max_length=3, description="ISO 4217 3-letter currency code")
    requested_destination: str = Field(..., description="Destination account or payout email")
    integrity_status: IntegrityStatus = Field(
        default=IntegrityStatus.PENDING_CHECK,
        description="Integrity status; MUST be APPROVED before payout execution"
    )
    integrity_hash: Optional[str] = Field(
        None,
        description="SHA-256 seal: SHA256(supplier_id | destination | amount | currency)"
    )

