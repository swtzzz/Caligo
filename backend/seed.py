"""
Root seed runner script for PayPal Hackathon backend.
"""
import sys
import os

backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

from app.modules.instruction_integrity.seed import seed_data

if __name__ == "__main__":
    seed_data()

