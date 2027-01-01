"""Authentication and request-signing abstractions (Phase L2.5 preparation).

Does NOT implement a login flow, token refresh endpoint, or finalized backend
authentication protocol. Defines reusable interfaces and a safe ``BearerTokenAuth``
strategy for future integration with ``SynapseHttpClient``.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping
from datetime import datetime, timezone
from typing import Protocol, runtime_checkable
from urllib.parse import parse_qsl, urlsplit

from agent.config import REDACTED
from agent.security.credentials import CredentialProvider, CredentialRecord

SENSITIVE_HEADER_NAMES = frozenset(
    {
        "authorization",
        "proxy-authorization",
        "cookie",
        "set-cookie",
        "x-api-key",
        "x-auth-token",
    }
)

SENSITIVE_QUERY_PARAMS = frozenset(
    {
        "token",
        "access_token",
        "auth_token",
        "x_auth_token",
        "api_key",
        "apikey",
        "x_api_key",
        "secret",
        "password",
        "authorization",
    }
)


class AuthenticationError(RuntimeError):
    """Base exception for authentication failures (separate from network errors)."""

    def __init__(self, message: str, *, error_category: str = "auth_error") -> None:
        self.error_category = error_category
        super().__init__(message)


class MissingCredentialError(AuthenticationError):
    """Raised when required authentication credentials are missing."""

    def __init__(self, message: str = "Authentication credentials are missing.") -> None:
        super().__init__(message, error_category="missing_credential")


class ExpiredCredentialError(AuthenticationError):
    """Raised when credentials are expired and cannot be refreshed."""

    def __init__(self, message: str = "Authentication credential has expired.") -> None:
        super().__init__(message, error_category="expired_credential")


class TokenRefreshError(AuthenticationError):
    """Raised when a configured ``TokenRefresher`` fails to renew a credential."""

    def __init__(self, message: str = "Authentication token refresh failed.") -> None:
        super().__init__(message, error_category="token_refresh_failed")


@runtime_checkable
class TokenRefresher(Protocol):
    """Interface for future backend-defined token refresh integrations."""

    async def refresh(self, expired: CredentialRecord) -> CredentialRecord:
        """Obtain a fresh credential for an expired one."""


@runtime_checkable
class RequestSigner(Protocol):
    """Reserved interface for future request-signing strategies (no algorithm assumed)."""

    async def sign_headers(
        self, method: str, path: str, headers: Mapping[str, str]
    ) -> Mapping[str, str]:
        """Return additional signature headers for an outbound request."""


@runtime_checkable
class AuthStrategy(Protocol):
    """Async interface attaching authentication headers to outbound requests."""

    async def build_headers(self) -> dict[str, str]:
        """Return authentication headers for a single outbound request."""

    async def clear(self) -> None:
        """Clear any cached credential material on client shutdown."""


def redact_headers(headers: Mapping[str, str]) -> dict[str, str]:
    """Return a copy of ``headers`` with sensitive values masked."""
    return {
        key: REDACTED if key.lower() in SENSITIVE_HEADER_NAMES else value
        for key, value in headers.items()
    }


def ensure_no_token_in_query(
    path: str,
    params: Mapping[str, str | int | float | bool] | None = None,
) -> None:
    """Reject sensitive credential names passed in URL query strings or ``params``."""
    query_pairs = parse_qsl(urlsplit(path).query, keep_blank_values=True)
    for key, _value in query_pairs:
        normalized = key.strip().lower().replace("-", "_")
        if normalized in SENSITIVE_QUERY_PARAMS:
            raise AuthenticationError(
                "Authentication credentials must not be sent in URL query parameters.",
                error_category="token_in_query",
            )
    if params:
        for key in params:
            normalized = str(key).strip().lower().replace("-", "_")
            if normalized in SENSITIVE_QUERY_PARAMS:
                raise AuthenticationError(
                    "Authentication credentials must not be sent in request query parameters.",
                    error_category="token_in_query",
                )


class BearerTokenAuth:
    """Bearer-token authentication strategy backed by a ``CredentialProvider``."""

    def __init__(
        self,
        provider: CredentialProvider,
        *,
        refresher: TokenRefresher | None = None,
        expiry_skew_seconds: float = 30.0,
        clock: Callable[[], datetime] | None = None,
        required: bool = True,
    ) -> None:
        if not callable(getattr(provider, "get_credential", None)) or not callable(
            getattr(provider, "clear", None)
        ):
            raise ValueError("provider must implement CredentialProvider.")
        if not math.isfinite(expiry_skew_seconds) or expiry_skew_seconds < 0:
            raise ValueError("expiry_skew_seconds must be a finite number >= 0.")
        self._provider = provider
        self._refresher = refresher
        self._expiry_skew_seconds = expiry_skew_seconds
        self._clock = clock or (lambda: datetime.now(timezone.utc))
        self._required = required

    async def build_headers(self) -> dict[str, str]:
        try:
            credential = await self._provider.get_credential()
        except Exception:
            raise AuthenticationError(
                "Failed to retrieve authentication credential.",
                error_category="credential_retrieval_failed",
            ) from None

        if credential is None:
            if self._required:
                raise MissingCredentialError()
            return {}

        if credential.token_type.lower() != "bearer":
            raise AuthenticationError(
                "Unsupported credential token type for BearerTokenAuth.",
                error_category="unsupported_token_type",
            )

        now = self._clock()
        if credential.is_expired(now=now, skew_seconds=self._expiry_skew_seconds):
            if self._refresher is None:
                raise ExpiredCredentialError()
            try:
                refreshed = await self._refresher.refresh(credential)
            except Exception:
                raise TokenRefreshError() from None
            if not isinstance(refreshed, CredentialRecord):
                raise TokenRefreshError(
                    "Authentication token refresher returned an invalid credential."
                )
            if (
                refreshed.token_type.lower() != "bearer"
                or refreshed.is_expired(now=now, skew_seconds=self._expiry_skew_seconds)
            ):
                raise ExpiredCredentialError(
                    "Refreshed authentication credential is invalid or still expired."
                )
            credential = refreshed

        return {"Authorization": f"Bearer {credential.token}"}

    async def clear(self) -> None:
        await self._provider.clear()
