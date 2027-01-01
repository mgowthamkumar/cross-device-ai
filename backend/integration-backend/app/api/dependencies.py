"""Authentication dependencies for HTTP routes and WebSocket connections (Phases I3–I6).

Supports signed Bearer JWT access tokens bound to an active ``DeviceSession``
and active ``Device``. For backwards compatibility with isolated I3 tests and
local development, ``X-Dev-User-Id`` is accepted ONLY when:
  - ``environment != "production"``
  - ``SYNAPSE_ENABLE_DEV_AUTH_HEADER=true``
  - No ``Authorization`` header is present
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass

from fastapi import Depends, Header, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.database import get_db_session
from app.core.exceptions import (
    ForbiddenError,
    TooManyRequestsError,
    UnauthorizedError,
)
from app.core.security import decode_access_token
from app.models.base import utcnow
from app.models.enums import DeviceStatus, SessionStatus
from app.repositories.device_repository import DeviceRepository
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository

_bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    """Validated caller identity injected into protected routes."""

    user_id: uuid.UUID
    email: str
    is_active: bool
    device_id: uuid.UUID | None = None
    session_id: uuid.UUID | None = None


async def validate_access_token_context(
    token: str,
    session: AsyncSession,
    settings: Settings,
) -> AuthenticatedUser:
    """Verify JWT signature, expiry, active user, active session, and active device."""
    claims = decode_access_token(token, settings)
    now = utcnow()

    device_session = await SessionRepository(session).get_session_by_id_for_user(
        claims.session_id, claims.user_id
    )
    if (
        device_session is None
        or device_session.device_id != claims.device_id
        or device_session.session_status != SessionStatus.ACTIVE.value
        or device_session.expires_at <= now
    ):
        raise UnauthorizedError(
            "Session is invalid, expired, or revoked.",
            error_code="session_invalid",
        )

    user = await UserRepository(session).get_active_by_id(claims.user_id)
    if user is None:
        raise UnauthorizedError(
            "Account is no longer active.",
            error_code="account_inactive",
        )

    device = await DeviceRepository(session).get_by_id_for_owner(
        claims.device_id, claims.user_id
    )
    if device is None or device.status != DeviceStatus.ACTIVE.value:
        raise ForbiddenError(
            "Device is revoked or not active.",
            error_code="device_not_active",
        )

    return AuthenticatedUser(
        user_id=user.id,
        email=user.email,
        is_active=user.is_active,
        device_id=device.id,
        session_id=device_session.id,
    )


async def get_current_user(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
    x_dev_user_id: str | None = Header(default=None, alias="X-Dev-User-Id"),
    session: AsyncSession = Depends(get_db_session),
) -> AuthenticatedUser:
    """Authenticate caller via Bearer JWT or explicitly enabled dev/test header."""
    settings: Settings = request.app.state.settings

    if credentials is not None:
        if credentials.scheme.lower() != "bearer" or not credentials.credentials:
            raise UnauthorizedError(
                "Invalid authorization header.",
                error_code="invalid_credentials",
            )
        return await validate_access_token_context(
            credentials.credentials, session, settings
        )

    if settings.is_production or not settings.allow_dev_auth_header:
        raise UnauthorizedError(
            "Authentication is required."
            if settings.is_production
            else "Authentication is not configured for this environment.",
            error_code="unauthorized" if settings.is_production else "auth_not_configured",
        )

    if not x_dev_user_id or not x_dev_user_id.strip():
        raise UnauthorizedError(
            "Authentication credentials are required.",
            error_code="missing_credentials",
        )

    try:
        user_id = uuid.UUID(x_dev_user_id.strip())
    except ValueError:
        raise UnauthorizedError(
            "Invalid authentication credentials.",
            error_code="invalid_credentials",
        ) from None

    user = await UserRepository(session).get_active_by_id(user_id)
    if user is None:
        raise UnauthorizedError(
            "Invalid authentication credentials.",
            error_code="invalid_credentials",
        )

    return AuthenticatedUser(
        user_id=user.id,
        email=user.email,
        is_active=user.is_active,
    )


def enforce_auth_rate_limit(request: Request, scope: str) -> None:
    """Apply per-IP sliding-window rate limiting on sensitive auth endpoints."""
    client_host = request.client.host if request.client else "unknown"
    limiter = request.app.state.auth_rate_limiter
    allowed, retry_after = limiter.check(f"{scope}:{client_host}")
    if not allowed:
        raise TooManyRequestsError(retry_after_sec=retry_after)
