from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, List, Optional
from sqlalchemy import (
    Column,
    DateTime,
    Enum as SAEnum,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    JSON,
)
from sqlalchemy.orm import relationship

from app.core.database import Base
from app.shared.schemas.enums import HoldStatus, IntegrityStatus


def utc_now() -> datetime:
    """Returns current UTC datetime with timezone awareness."""
    return datetime.now(timezone.utc)


class Supplier(Base):
    """
    Supplier registry with vetted, approved payment destinations.
    """
    __tablename__ = "suppliers"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(255), nullable=False, index=True)
    approved_destination = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    destination_history = relationship(
        "DestinationHistory",
        back_populates="supplier",
        cascade="all, delete-orphan",
        order_by="desc(DestinationHistory.changed_at)"
    )
    payment_instructions = relationship(
        "PaymentInstruction",
        back_populates="supplier"
    )

    def __repr__(self) -> str:
        return f"<Supplier(id={self.id}, name='{self.name}', destination='{self.approved_destination}')>"


class DestinationHistory(Base):
    """
    Historical audit trail of destination account/address changes for a supplier.
    """
    __tablename__ = "destination_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="CASCADE"), nullable=False)
    destination = Column(String(255), nullable=False)
    changed_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)
    approved_by = Column(String(255), nullable=False)

    # Relationships
    supplier = relationship("Supplier", back_populates="destination_history")

    def __repr__(self) -> str:
        return f"<DestinationHistory(id={self.id}, supplier_id={self.supplier_id}, destination='{self.destination}')>"


class PaymentInstruction(Base):
    """
    Payment instruction record gated by cryptographic integrity and rule evaluations.
    """
    __tablename__ = "payment_instructions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    payment_id = Column(String(100), nullable=False, index=True)
    invoice_id = Column(String(100), nullable=False, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id", ondelete="SET NULL"), nullable=True)
    amount = Column(Numeric(12, 2), nullable=False)
    currency = Column(String(3), nullable=False, default="USD")
    requested_destination = Column(String(255), nullable=False)
    integrity_hash = Column(String(64), nullable=False)
    integrity_status = Column(
        SAEnum(IntegrityStatus, name="integrity_status_enum", native_enum=False),
        default=IntegrityStatus.PENDING_CHECK,
        nullable=False,
        index=True
    )
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    supplier = relationship("Supplier", back_populates="payment_instructions")
    holds = relationship(
        "Hold",
        back_populates="instruction",
        cascade="all, delete-orphan",
        order_by="desc(Hold.id)"
    )

    def __repr__(self) -> str:
        return (
            f"<PaymentInstruction(id={self.id}, payment_id='{self.payment_id}', "
            f"status='{self.integrity_status}', amount={self.amount})>"
        )


class Hold(Base):
    """
    Active compliance/integrity hold placed on a payment instruction.
    Nothing may override a HOLD except a verified approval.
    """
    __tablename__ = "holds"

    id = Column(Integer, primary_key=True, autoincrement=True)
    instruction_id = Column(Integer, ForeignKey("payment_instructions.id", ondelete="CASCADE"), nullable=False)
    status = Column(
        SAEnum(HoldStatus, name="hold_status_enum", native_enum=False),
        default=HoldStatus.OPEN,
        nullable=False,
        index=True
    )
    reason = Column(Text, nullable=False)
    risk_flags = Column(JSON, nullable=False, default=list)
    ai_explanation = Column(Text, nullable=True)
    created_by = Column(String(255), nullable=False, default="system:rules_engine")
    resolved_by = Column(String(255), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    instruction = relationship("PaymentInstruction", back_populates="holds")
    verifications = relationship(
        "VerificationRecord",
        back_populates="hold",
        cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Hold(id={self.id}, instruction_id={self.instruction_id}, status='{self.status}')>"


class VerificationRecord(Base):
    """
    Proof of out-of-band verification required to resolve an active HOLD.
    """
    __tablename__ = "verification_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    hold_id = Column(Integer, ForeignKey("holds.id", ondelete="CASCADE"), nullable=False)
    verifier = Column(String(255), nullable=False)
    channel = Column(String(100), nullable=False)  # e.g., "PHONE_CALL", "VENDOR_PORTAL"
    notes = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    hold = relationship("Hold", back_populates="verifications")

    def __repr__(self) -> str:
        return f"<VerificationRecord(id={self.id}, hold_id={self.hold_id}, verifier='{self.verifier}')>"


class AuditEvent(Base):
    """
    Immutable audit log for security, traceability, and dispute defense.
    """
    __tablename__ = "audit_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    payment_id = Column(String(100), nullable=False, index=True)
    event_type = Column(String(100), nullable=False, index=True)
    actor = Column(String(255), nullable=False)
    details = Column(JSON, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now, nullable=False)

    def __repr__(self) -> str:
        return f"<AuditEvent(id={self.id}, payment_id='{self.payment_id}', type='{self.event_type}')>"

