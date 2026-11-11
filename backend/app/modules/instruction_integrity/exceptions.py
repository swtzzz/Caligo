"""
Custom exceptions for the Payment-Instruction Integrity module.
These exceptions represent domain rule violations and map directly
to consistent HTTP status codes and error payloads.
"""

from typing import Optional


class IntegrityModuleException(Exception):
    """Base exception for all Instruction Integrity module domain errors."""
    status_code: int = 400
    error_code: str = "INTEGRITY_ERROR"
    message: str = "An integrity module error occurred."

    def __init__(self, message: Optional[str] = None, error_code: Optional[str] = None):
        if message:
            self.message = message
        if error_code:
            self.error_code = error_code
        super().__init__(self.message)


class SegregationOfDutiesError(IntegrityModuleException):
    """Raised when verifier is the same as the creator/requester of the check."""
    status_code = 403
    error_code = "SEGREGATION_OF_DUTIES_VIOLATION"
    message = "The verifier cannot be the same user who created or requested the check."


class InvalidEvidenceError(IntegrityModuleException):
    """Raised when verification evidence is missing or has empty notes."""
    status_code = 422
    error_code = "INVALID_EVIDENCE"
    message = "Approval requires verifier, channel, and non-empty notes as evidence."


class HoldConflictError(IntegrityModuleException):
    """Raised when attempting to approve or reject a hold that is not in OPEN status."""
    status_code = 409
    error_code = "HOLD_CONFLICT"
    message = "Only OPEN holds can be approved or rejected."


class HoldNotFoundError(IntegrityModuleException):
    """Raised when requested hold cannot be found."""
    status_code = 404
    error_code = "HOLD_NOT_FOUND"
    message = "Hold not found."


class InstructionNotFoundError(IntegrityModuleException):
    """Raised when requested payment instruction cannot be found."""
    status_code = 404
    error_code = "INSTRUCTION_NOT_FOUND"
    message = "Payment instruction not found."


class SupplierNotFoundError(IntegrityModuleException):
    """Raised when requested supplier cannot be found."""
    status_code = 404
    error_code = "SUPPLIER_NOT_FOUND"
    message = "Supplier not found."


class ForbiddenRoleError(IntegrityModuleException):
    """Raised when user role does not have permission for an action."""
    status_code = 403
    error_code = "FORBIDDEN"
    message = "Role not authorized for this operation."

