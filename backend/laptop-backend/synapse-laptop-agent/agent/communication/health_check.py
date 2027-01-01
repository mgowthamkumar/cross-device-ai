"""Health-check communication module for the Synapse AI Windows Laptop Agent (Phase L2.3).

NOTE ON API CONTRACT:
    The integration backend (`backend/integration-backend/`) is not yet present
    in this repository and has no finalized health-check contract. Therefore:
    - This module does NOT assume `/health` as a hardcoded default endpoint;
      callers must pass an explicit endpoint or set `SYNAPSE_HEALTH_ENDPOINT`.
    - `HealthResponseContract` defines configurable placeholder defaults for
      JSON field name, allowed status tokens, and content types, or callers can
      supply a custom `validator` callable once the contract is finalized.
"""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timezone
from enum import Enum

import httpx

from agent.communication.http_client import (
    HttpClientError,
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    SynapseHttpClient,
    _sanitize_log_path,
    _validate_relative_path,
)

logger = logging.getLogger("synapse.laptop_agent.health")


class HealthStatus(str, Enum):
    """Normalized health-check outcome categories."""

    HEALTHY = "HEALTHY"
    UNHEALTHY = "UNHEALTHY"
    UNAVAILABLE = "UNAVAILABLE"
    INVALID_RESPONSE = "INVALID_RESPONSE"


@dataclass(frozen=True, slots=True)
class HealthResponseContract:
    """Configurable validator settings for health-check JSON responses.

    These defaults are placeholders until the integration backend publishes its
    agreed API specification. Adjust them or pass a custom validator callable.
    """

    status_field: str = "status"
    healthy_values: frozenset[str] = frozenset({"healthy", "ok"})
    unhealthy_values: frozenset[str] = frozenset(
        {"unhealthy", "degraded", "error", "down"}
    )
    allowed_content_types: frozenset[str] = frozenset({"application/json"})


HealthValidator = Callable[[object], HealthStatus]


@dataclass(frozen=True, slots=True)
class HealthCheckResult:
    """Structured, secret-safe health-check outcome."""

    status: HealthStatus
    endpoint: str
    http_status_code: int | None
    response_time_ms: float
    error_category: str | None
    checked_at: datetime

    @property
    def is_healthy(self) -> bool:
        """Return ``True`` only when the backend explicitly reported healthy."""
        return self.status is HealthStatus.HEALTHY


def _extract_media_type(response: httpx.Response) -> str:
    raw = response.headers.get("content-type", "")
    return raw.split(";", 1)[0].strip().lower()


def validate_health_response(
    response: httpx.Response,
    contract: HealthResponseContract,
    validator: HealthValidator | None = None,
) -> tuple[HealthStatus, str | None]:
    """Safely validate an HTTP 2xx health-check response without trusting raw text."""
    media_type = _extract_media_type(response)
    if media_type not in contract.allowed_content_types:
        return HealthStatus.INVALID_RESPONSE, "unexpected_content_type"

    try:
        payload: object = response.json()
    except (ValueError, TypeError):
        return HealthStatus.INVALID_RESPONSE, "malformed_json"

    if validator is not None:
        try:
            verdict = validator(payload)
        except Exception:
            return HealthStatus.INVALID_RESPONSE, "validator_error"
        if not isinstance(verdict, HealthStatus):
            return HealthStatus.INVALID_RESPONSE, "validator_error"
        error_category = (
            "server_reported_unhealthy"
            if verdict is HealthStatus.UNHEALTHY
            else None
            if verdict is HealthStatus.HEALTHY
            else "invalid_status_value"
        )
        return verdict, error_category

    if not isinstance(payload, dict):
        return HealthStatus.INVALID_RESPONSE, "invalid_payload_type"

    if contract.status_field not in payload:
        return HealthStatus.INVALID_RESPONSE, "missing_status_field"

    raw_status = payload[contract.status_field]
    if not isinstance(raw_status, str) or not raw_status.strip():
        return HealthStatus.INVALID_RESPONSE, "invalid_status_type"

    normalized = raw_status.strip().lower()
    if normalized in contract.healthy_values:
        return HealthStatus.HEALTHY, None
    if normalized in contract.unhealthy_values:
        return HealthStatus.UNHEALTHY, "server_reported_unhealthy"
    return HealthStatus.INVALID_RESPONSE, "unknown_status_value"


class HealthChecker:
    """Reusable on-demand health checker backed by an existing ``SynapseHttpClient``.

    Does not create its own HTTP client, does not schedule background polling,
    and does not close the shared client.
    """

    def __init__(
        self,
        http_client: SynapseHttpClient,
        *,
        endpoint: str,
        contract: HealthResponseContract | None = None,
        validator: HealthValidator | None = None,
    ) -> None:
        validated = _validate_relative_path(endpoint)
        self._http_client = http_client
        self._endpoint = validated
        self._log_endpoint = _sanitize_log_path(validated)
        self._contract = contract or HealthResponseContract()
        self._validator = validator

    @property
    def endpoint(self) -> str:
        """Sanitized configured health-check endpoint path."""
        return self._log_endpoint

    @property
    def contract(self) -> HealthResponseContract:
        """Active response validation contract."""
        return self._contract

    async def check(self) -> HealthCheckResult:
        """Execute a single health check using the shared ``SynapseHttpClient``."""
        started = time.monotonic()
        checked_at = datetime.now(timezone.utc)
        http_status_code: int | None = None
        error_category: str | None = None

        try:
            response = await self._http_client.get(self._endpoint)
            http_status_code = response.status_code
            status, error_category = validate_health_response(
                response, self._contract, self._validator
            )
        except (HttpTimeoutError, HttpConnectionError) as exc:
            status = HealthStatus.UNAVAILABLE
            error_category = exc.error_category
        except HttpStatusError as exc:
            http_status_code = exc.status_code
            if exc.is_server_error:
                status = HealthStatus.UNHEALTHY
                error_category = exc.error_category
            else:
                status = HealthStatus.INVALID_RESPONSE
                error_category = exc.error_category
        except HttpClientError as exc:
            status = HealthStatus.UNAVAILABLE
            error_category = exc.error_category

        elapsed_ms = (time.monotonic() - started) * 1000.0
        result = HealthCheckResult(
            status=status,
            endpoint=self._log_endpoint,
            http_status_code=http_status_code,
            response_time_ms=elapsed_ms,
            error_category=error_category,
            checked_at=checked_at,
        )

        log_level = logging.INFO if status is HealthStatus.HEALTHY else logging.WARNING
        logger.log(
            log_level,
            "Health check | result=%s | endpoint=%s | status_code=%s | elapsed=%.1f ms | category=%s",
            result.status.value,
            result.endpoint,
            result.http_status_code if result.http_status_code is not None else "none",
            result.response_time_ms,
            result.error_category or "none",
        )
        return result
