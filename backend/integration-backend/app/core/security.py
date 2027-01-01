"""Cryptographic security helpers for Phase I4 authentication and rate limiting.

Uses Argon2id (via ``argon2-cffi``) for password hashing, SHA-256 digests for
high-entropy refresh tokens, HS256 JWTs (via ``PyJWT``) for short-lived access
tokens, and an in-memory sliding-window rate limiter for auth and WebSocket routes.
"""

from __future__ import annotations

import hashlib
import secrets
import time
import uuid
from collections import deque
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

from app.core.config import Settings
from app.core.exceptions import UnauthorizedError

_PASSWORD_HASHER = PasswordHasher()
# Precomputed dummy Argon2id hash to reduce user-enumeration timing differences.
_DUMMY_PASSWORD_HASH = _PASSWORD_HASHER.hash(secrets.token_urlsafe(32))


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _PASSWORD_HASHER.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    """Verify a password against an Argon2id hash in constant-work fashion."""
    target = password_hash if password_hash else _DUMMY_PASSWORD_HASH
    try:
        valid = _PASSWORD_HASHER.verify(target, password)
    except (VerifyMismatchError, InvalidHashError):
        return False
    return bool(valid and password_hash is not None)


def generate_refresh_token() -> str:
    """Generate a cryptographically secure 256-bit refresh token."""
    return secrets.token_urlsafe(32)


def hash_token(raw_token: str) -> str:
    """Return the SHA-256 hex digest of an opaque high-entropy token."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


@dataclass(frozen=True, slots=True)
class AccessTokenClaims:
    """Validated claims extracted from a signed JWT access token."""

    user_id: uuid.UUID
    device_id: uuid.UUID
    session_id: uuid.UUID
    jti: str
    issued_at: datetime
    expires_at: datetime


def create_access_token(
    *,
    user_id: uuid.UUID,
    device_id: uuid.UUID,
    session_id: uuid.UUID,
    settings: Settings,
    now: datetime | None = None,
) -> tuple[str, str, datetime]:
    """Create a signed short-lived JWT access token returning ``(token, jti, expires_at)``."""
    issued = now if now is not None else datetime.now(timezone.utc)
    expires = issued + timedelta(seconds=settings.access_token_ttl_sec)
    jti = secrets.token_hex(16)
    payload = {
        "sub": str(user_id),
        "did": str(device_id),
        "sid": str(session_id),
        "jti": jti,
        "iss": settings.jwt_issuer,
        "aud": settings.jwt_audience,
        "typ": "access",
        "iat": int(issued.timestamp()),
        "exp": int(expires.timestamp()),
    }
    encoded = jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    return encoded, jti, expires


def decode_access_token(token: str, settings: Settings) -> AccessTokenClaims:
    """Strictly verify a signed JWT access token and return parsed UUID claims."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            issuer=settings.jwt_issuer,
            audience=settings.jwt_audience,
            options={"require": ["sub", "did", "sid", "jti", "iat", "exp", "typ"]},
        )
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError(
            "Access token has expired.",
            error_code="token_expired",
        ) from None
    except jwt.InvalidTokenError:
        raise UnauthorizedError(
            "Invalid access token.",
            error_code="invalid_token",
        ) from None

    if payload.get("typ") != "access":
        raise UnauthorizedError(
            "Invalid access token.",
            error_code="invalid_token",
        )

    try:
        user_id = uuid.UUID(str(payload["sub"]))
        device_id = uuid.UUID(str(payload["did"]))
        session_id = uuid.UUID(str(payload["sid"]))
        jti = str(payload["jti"])
        iat = datetime.fromtimestamp(int(payload["iat"]), tz=timezone.utc)
        exp = datetime.fromtimestamp(int(payload["exp"]), tz=timezone.utc)
    except (ValueError, TypeError):
        raise UnauthorizedError(
            "Invalid access token.",
            error_code="invalid_token",
        ) from None

    return AccessTokenClaims(
        user_id=user_id,
        device_id=device_id,
        session_id=session_id,
        jti=jti,
        issued_at=iat,
        expires_at=exp,
    )


class SlidingWindowRateLimiter:
    """Bounded in-memory sliding-window rate limiter (per-process)."""

    def __init__(self, *, max_requests: int, window_sec: float, max_keys: int = 4096) -> None:
        self._max_requests = max_requests
        self._window_sec = window_sec
        self._max_keys = max_keys
        self._buckets: dict[str, deque[float]] = {}

    def check(self, key: str, *, now: float | None = None) -> tuple[bool, int]:
        """Return ``(allowed, retry_after_sec)`` and record the hit when allowed."""
        current = now if now is not None else time.monotonic()
        cutoff = current - self._window_sec

        if len(self._buckets) >= self._max_keys and key not in self._buckets:
            # Evict stale empty buckets before inserting a new key.
            stale = [k for k, dq in self._buckets.items() if not dq or dq[-1] <= cutoff]
            for stale_key in stale:
                del self._buckets[stale_key]
            if len(self._buckets) >= self._max_keys:
                oldest = next(iter(self._buckets))
                del self._buckets[oldest]

        bucket = self._buckets.setdefault(key, deque())
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= self._max_requests:
            retry_after = max(1, int(self._window_sec - (current - bucket[0])) + 1)
            return False, retry_after

        bucket.append(current)
        return True, 0
