"""
Seed script for Payment-Instruction Integrity module.
Creates an initial verified supplier with approved_destination 'supplier@business.com'.
"""

import sys
import os

# Ensure backend root is on sys.path if run directly
current_dir = os.path.dirname(os.path.abspath(__file__))
backend_dir = os.path.abspath(os.path.join(current_dir, "../../.."))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.core.database import SessionLocal, init_db
from app.modules.instruction_integrity.models import DestinationHistory, Supplier


def seed_data() -> Supplier:
    """Initializes tables and seeds default verified supplier."""
    print("Initializing database tables...")
    init_db()

    db = SessionLocal()
    try:
        approved_email = "supplier@business.com"
        supplier_name = "Acme Supplies Co"

        existing = db.query(Supplier).filter(
            Supplier.approved_destination == approved_email
        ).first()

        if existing:
            print(f"Supplier already exists: ID={existing.id}, Name='{existing.name}', Approved Destination='{existing.approved_destination}'")
            return existing

        supplier = Supplier(
            name=supplier_name,
            approved_destination=approved_email,
        )
        db.add(supplier)
        db.flush()

        history = DestinationHistory(
            supplier_id=supplier.id,
            destination=approved_email,
            approved_by="seed_script",
        )
        db.add(history)
        db.commit()
        db.refresh(supplier)

        print(f"Successfully seeded supplier: ID={supplier.id}, Name='{supplier.name}', Destination='{supplier.approved_destination}'")
        return supplier
    finally:
        db.close()


if __name__ == "__main__":
    seed_data()

