"""Credential-provider abstraction for the Synapse AI Windows Laptop Agent (Phase L2.5).

NOTE ON SECURE OS STORAGE:
    Windows Credential Manager integration is NOT implemented yet. This module
    defines the async ``CredentialProvider`` interface and provides
    ``EnvCredentialProvider`` strictly for development and testing. Do not treat
    environment variables as equivalent to OS-backed encrypted secret storage.

    Note also that Python ``str`` objects are immutable and cannot be reliably
    wiped from process memory after use; future phases backed by OS credential
    storage should minimize token lifetime and scope.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Protocol, runtime_checkable

from agent.config import DISALLOWED_PROD_SECRETS, REDACTED


class CredentialError(RuntimeError):
    """Base exception for safe credential failures (never embeds secret values)."""


class CredentialMissingError(CredentialError):
    """Raised when a required credential is absent or empty."""


class CredentialExpiredError(CredentialError):
    """Raised when a credential has expired."""


@dataclass(frozen=True, slots=True)
class CredentialRecord:
    """In-memory representation of a retrieved authentication credential."""

    token: str = field(repr=False)
    token_type: str = "Bearer"
    expires_at: datetime | None = None
    source: str = "unspecified"

    def __post_init__(self) -> None:
        if not self.token or self.token.strip() != self.token:
            raise CredentialError(
                "Credential token must be non-empty without surrounding whitespace."
            )
        if any(ch in self.token for ch in ("\r", "\n", "\x00", " ", "\t")):
            raise CredentialError(
                "Credential token must not contain whitespace or control characters."
            )
        if not self.token_type or any(
            ch in self.token_type for ch in ("\r", "\n", "\x00", " ", "\t")
        ):
            raise CredentialError("Credential token_type must be a valid HTTP token.")
        if self.expires_at is not None and self.expires_at.tzinfo is None:
            raise CredentialError("Credential expires_at must be timezone-aware (UTC).")

    def is_expired(
        self, *, now: datetime | None = None, skew_seconds: float = 0.0
    ) -> bool:
        """Return ``True`` when the credential is expired (including safety skew)."""
        if self.expires_at is None:
            return False
        current = now if now is not None else datetime.now(timezone.utc)
        if current.tzinfo is None:
            raise CredentialError("Clock timestamp must be timezone-aware (UTC).")
        skew = timedelta(seconds=max(0.0, skew_seconds))
        return current + skew >= self.expires_at.astimezone(timezone.utc)

    def to_safe_dict(self) -> dict[str, object]:
        """Return a log-safe summary with the token masked."""
        return {
            "token": REDACTED,
            "token_type": self.token_type,
            "expires_at": self.expires_at.isoformat() if self.expires_at else None,
            "source": self.source,
        }


@runtime_checkable
class CredentialProvider(Protocol):
    """Async interface for retrieving and clearing device credentials."""

    async def get_credential(self) -> CredentialRecord | None:
        """Return the active credential, or ``None`` if unavailable."""

    async def clear(self) -> None:
        """Clear any in-memory cached credential state on shutdown."""


class EnvCredentialProvider:
    """Development/testing credential provider backed by an environment variable.

    This provider is NOT Windows Credential Manager and must not be represented
    as encrypted OS secret storage. It never substitutes placeholder values.
    """

    def __init__(
        self,
        env_var: str = "SYNAPSE_AGENT_SECRET",
        *,
        is_production: bool = False,
        min_length: int = 8,
        expires_at: datetime | None = None,
    ) -> None:
        if not env_var or not env_var.strip():
            raise ValueError("env_var must be a non-empty environment variable name.")
        if min_length < 1:
            raise ValueError("min_length must be >= 1.")
        if expires_at is not None and expires_at.tzinfo is None:
            raise ValueError("expires_at must be timezone-aware (UTC).")
        self._env_var = env_var.strip()
        self._is_production = is_production
        self._min_length = min_length
        self._expires_at = expires_at

    @property
    def env_var(self) -> str:
        """Configured environment variable name."""
        return self._env_var

    async def get_credential(self) -> CredentialRecord | None:
        raw = os.getenv(self._env_var)
        if raw is None or raw == "":
            return None
        stripped = raw.strip()
        if not stripped:
            raise CredentialError(
                f"Credential in {self._env_var} must not be whitespace-only."
            )
        if len(stripped) < self._min_length:
            raise CredentialError(
                f"Credential in {self._env_var} must be at least {self._min_length} characters."
            )
        if self._is_production and stripped.lower() in DISALLOWED_PROD_SECRETS:
            raise CredentialError(
                f"Credential in {self._env_var} must not use a placeholder value in production."
            )
        return CredentialRecord(
            token=stripped,
            token_type="Bearer",
            expires_at=self._expires_at,
            source=f"env:{self._env_var}",
        )

    async def clear(self) -> None:
        """No-op: environment variables are owned by the host process."""
        return None
