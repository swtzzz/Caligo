"""
Authentication and Role-Based Access Control (RBAC) dependencies.
"""

from typing import List, Optional
from fastapi import Header, HTTPException
from pydantic import BaseModel

# ==============================================================================
# ARCHITECTURE NOTE:
# For this PayPal Hackathon MVP, caller identity and roles are simulated via
# X-User (e.g., 'analyst_alice') and X-Role (e.g., 'requester', 'verifier', 'admin')
# headers.
#
# IN PRODUCTION:
# This simplistic mechanism MUST be replaced with OAuth 2.0 / OpenID Connect (OIDC)
# JSON Web Tokens (JWT) signed by an enterprise identity provider (IdP). Roles
# should be decoded from cryptographically verified claims, with mutual TLS (mTLS)
# protecting service-to-service communication.
# ==============================================================================

VALID_ROLES = {"requester", "verifier", "admin"}


class AuthContext(BaseModel):
    user_id: str
    role: str


def get_auth_context(
    x_user: Optional[str] = Header(None, alias="X-User"),
    x_role: Optional[str] = Header(None, alias="X-Role"),
) -> AuthContext:
    """
    Extracts caller identity and role from headers.
    Defaults to user 'system' and role 'requester' if omitted.
    """
    user = x_user.strip() if x_user and x_user.strip() else "system"
    role = x_role.strip().lower() if x_role and x_role.strip() else "requester"

    if role not in VALID_ROLES:
        raise HTTPException(
            status_code=403,
            detail={
                "error": "FORBIDDEN",
                "message": f"Invalid role '{role}'. Allowed roles: {', '.join(sorted(VALID_ROLES))}",
            },
        )

    return AuthContext(user_id=user, role=role)


def require_role(allowed_roles: List[str]):
    """
    Dependency factory enforcing role permissions on endpoint access.
    """
    def role_checker(auth: AuthContext = None) -> AuthContext:
        if auth is None:
            # Fallback if not injected directly
            raise HTTPException(
                status_code=403,
                detail={"error": "FORBIDDEN", "message": "Authentication context required."},
            )
        if auth.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "FORBIDDEN",
                    "message": (
                        f"Role '{auth.role}' is not authorized for this operation. "
                        f"Required roles: {', '.join(allowed_roles)}."
                    ),
                },
            )
        return auth

    return role_checker

