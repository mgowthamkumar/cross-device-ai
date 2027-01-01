"""Asynchronous HTTP client built on HTTPX (Phases L2.1, L2.2, L2.4 & L2.5).

Provides a reusable, TLS-verified ``httpx.AsyncClient`` wrapper configured from
``AgentConfig`` with consistent connect/read/write/pool timeouts, secret-safe
error classification, bounded safe retries with exponential backoff and jitter,
optional ``AuthStrategy`` header preparation, and cancellation-safe lifecycle
management. WebSocket communication, background polling, and remote command
execution are not implemented.
"""

from __future__ import annotations

import asyncio
import logging
import math
import random
import socket
import ssl
import time
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from types import TracebackType
from typing import Any
from urllib.parse import urlsplit

import httpx

from agent import __version__
from agent.config import AgentConfig
from agent.security.auth import (
    AuthStrategy,
    AuthenticationError,
    ensure_no_token_in_query,
)

logger = logging.getLogger("synapse.laptop_agent.http")
# Prevent third-party HTTPX/httpcore loggers from emitting raw URLs with query
# secrets at INFO/DEBUG level; SynapseHttpClient logs sanitized paths instead.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

QueryParams = Mapping[str, str | int | float | bool]
SleepFn = Callable[[float], Awaitable[None]]
JitterFn = Callable[[float, float], float]

DEFAULT_RETRYABLE_STATUS_CODES = frozenset({502, 503, 504})
DEFAULT_RETRYABLE_CONNECTION_CATEGORIES = frozenset(
    {"connection_refused", "dns_failure", "network_error"}
)


class HttpClientError(RuntimeError):
    """Base exception for safe, structured HTTP client failures."""

    error_category: str = "http_error"

    def __init__(
        self,
        message: str,
        *,
        method: str,
        path: str,
        error_category: str,
        elapsed_ms: float | None = None,
    ) -> None:
        self.method = method
        self.path = path
        self.error_category = error_category
        self.elapsed_ms = elapsed_ms
        super().__init__(message)


class HttpTimeoutError(HttpClientError):
    """Raised when an HTTP request exceeds the configured timeout."""

    def __init__(
        self,
        *,
        method: str,
        path: str,
        timeout_type: str = "timeout",
        elapsed_ms: float | None = None,
    ) -> None:
        self.timeout_type = timeout_type
        super().__init__(
            f"HTTP {method} {path} timed out ({timeout_type}).",
            method=method,
            path=path,
            error_category=timeout_type,
            elapsed_ms=elapsed_ms,
        )


class HttpConnectionError(HttpClientError):
    """Raised when the client cannot reach or complete a request to the server."""

    def __init__(
        self,
        *,
        method: str,
        path: str,
        reason: str,
        error_category: str = "network_error",
        elapsed_ms: float | None = None,
    ) -> None:
        self.reason = reason
        super().__init__(
            f"HTTP {method} {path} connection failed ({error_category}, {reason}).",
            method=method,
            path=path,
            error_category=error_category,
            elapsed_ms=elapsed_ms,
        )


class HttpStatusError(HttpClientError):
    """Raised when the server returns a non-success (4xx/5xx) HTTP status."""

    def __init__(
        self,
        *,
        method: str,
        path: str,
        status_code: int,
        elapsed_ms: float | None = None,
    ) -> None:
        self.status_code = status_code
        category = (
            "http_server_error"
            if 500 <= status_code < 600
            else "http_client_error"
        )
        super().__init__(
            f"HTTP {method} {path} returned status {status_code}.",
            method=method,
            path=path,
            error_category=category,
            elapsed_ms=elapsed_ms,
        )

    @property
    def is_client_error(self) -> bool:
        """Return ``True`` for HTTP 4xx responses."""
        return 400 <= self.status_code < 500

    @property
    def is_server_error(self) -> bool:
        """Return ``True`` for HTTP 5xx responses."""
        return 500 <= self.status_code < 600


@dataclass(frozen=True, slots=True)
class RetryPolicy:
    """Bounded, safety-first retry configuration for ``SynapseHttpClient``.

    Defaults to ``max_retries=0`` when constructed from default ``AgentConfig``
    so Phase L2.2 no-retry behavior is preserved unless explicitly enabled.
    """

    max_retries: int = 0
    initial_delay_sec: float = 0.5
    max_delay_sec: float = 8.0
    jitter_ratio: float = 0.2
    retryable_status_codes: frozenset[int] = DEFAULT_RETRYABLE_STATUS_CODES
    retryable_connection_categories: frozenset[str] = (
        DEFAULT_RETRYABLE_CONNECTION_CATEGORIES
    )
    allow_post_retry: bool = False

    def __post_init__(self) -> None:
        if not (0 <= self.max_retries <= 10):
            raise ValueError("max_retries must be between 0 and 10.")
        if not math.isfinite(self.initial_delay_sec) or self.initial_delay_sec <= 0:
            raise ValueError("initial_delay_sec must be a positive finite number.")
        if (
            not math.isfinite(self.max_delay_sec)
            or self.max_delay_sec < self.initial_delay_sec
        ):
            raise ValueError("max_delay_sec must be finite and >= initial_delay_sec.")
        if not math.isfinite(self.jitter_ratio) or not (0.0 <= self.jitter_ratio <= 0.5):
            raise ValueError("jitter_ratio must be a finite number between 0.0 and 0.5.")
        # Never allow retrying 4xx (including 400/401/403/404/422) or non-5xx codes.
        if any(not (500 <= code < 600) for code in self.retryable_status_codes):
            raise ValueError("retryable_status_codes may only contain 5xx codes.")
        if "tls_error" in self.retryable_connection_categories:
            raise ValueError("tls_error must never be retried.")

    @classmethod
    def from_config(cls, config: AgentConfig) -> RetryPolicy:
        """Build a ``RetryPolicy`` using ``AgentConfig`` retry fields."""
        return cls(
            max_retries=config.http_max_retries,
            initial_delay_sec=config.http_retry_initial_delay_sec,
            max_delay_sec=config.http_retry_max_delay_sec,
            jitter_ratio=config.http_retry_jitter_ratio,
        )


def parse_retry_after(header_value: str | None) -> float | None:
    """Safely parse a ``Retry-After`` header (delta-seconds or HTTP-date)."""
    if header_value is None:
        return None
    stripped = header_value.strip()
    if not stripped:
        return None
    try:
        seconds = float(stripped)
    except ValueError:
        try:
            parsed_dt = parsedate_to_datetime(stripped)
        except (TypeError, ValueError, IndexError):
            return None
        if parsed_dt.tzinfo is None:
            parsed_dt = parsed_dt.replace(tzinfo=timezone.utc)
        delta = (parsed_dt - datetime.now(timezone.utc)).total_seconds()
        return max(0.0, delta)
    if not math.isfinite(seconds) or seconds < 0.0:
        return None
    return seconds


def compute_retry_delay(
    retry_attempt: int,
    policy: RetryPolicy,
    *,
    retry_after_sec: float | None = None,
    jitter_fn: JitterFn = random.uniform,
) -> float:
    """Compute a bounded retry delay using exponential backoff, jitter, and Retry-After."""
    if retry_after_sec is not None:
        return max(0.0, min(policy.max_delay_sec, retry_after_sec))

    base_delay = min(
        policy.max_delay_sec,
        policy.initial_delay_sec * (2 ** max(0, retry_attempt - 1)),
    )
    spread = base_delay * policy.jitter_ratio
    if spread == 0.0:
        return base_delay
    jitter = jitter_fn(-spread, spread)
    return max(0.0, min(policy.max_delay_sec, base_delay + jitter))


def _classify_timeout(exc: httpx.TimeoutException) -> str:
    if isinstance(exc, httpx.ConnectTimeout):
        return "connect_timeout"
    if isinstance(exc, httpx.ReadTimeout):
        return "read_timeout"
    if isinstance(exc, httpx.WriteTimeout):
        return "write_timeout"
    if isinstance(exc, httpx.PoolTimeout):
        return "pool_timeout"
    return "timeout"


def _classify_connection_error(exc: httpx.RequestError) -> str:
    cause = exc.__cause__
    lowered = str(exc).lower()

    if isinstance(cause, ConnectionRefusedError) or any(
        marker in lowered
        for marker in (
            "connection refused",
            "actively refused",
            "errno 111",
            "winerror 10061",
        )
    ):
        return "connection_refused"

    if isinstance(cause, socket.gaierror) or any(
        marker in lowered
        for marker in (
            "name or service not known",
            "getaddrinfo failed",
            "nodename nor servname",
            "temporary failure in name resolution",
            "winerror 11001",
            "errno -2",
            "errno -3",
        )
    ):
        return "dns_failure"

    if isinstance(cause, ssl.SSLError) or any(
        marker in lowered for marker in ("certificate", "ssl", "tls")
    ):
        return "tls_error"

    return "network_error"


def _validate_relative_path(path: str) -> str:
    """Allow only safe relative API paths anchored at ``/``."""
    if not path or not path.startswith("/"):
        raise ValueError("HTTP request path must be a relative path starting with '/'.")
    if path.startswith("//") or "://" in path or "\\" in path:
        raise ValueError(
            "HTTP request path must not contain a scheme, host, or backslashes."
        )
    if any(ch in path for ch in ("\r", "\n", "\x00")):
        raise ValueError("HTTP request path must not contain control characters.")
    route_part = urlsplit(path).path
    if ".." in route_part.split("/"):
        raise ValueError("HTTP request path must not contain '..' segments.")
    return path


def _sanitize_log_path(path: str) -> str:
    """Strip query strings and fragments before emitting paths to logs or errors."""
    parts = urlsplit(path)
    return parts.path or "/"


class SynapseHttpClient:
    """Reusable async HTTP client configured from ``AgentConfig``."""

    def __init__(
        self,
        config: AgentConfig,
        *,
        default_headers: Mapping[str, str] | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
        retry_policy: RetryPolicy | None = None,
        auth_strategy: AuthStrategy | None = None,
        sleep_fn: SleepFn = asyncio.sleep,
        jitter_fn: JitterFn = random.uniform,
    ) -> None:
        base_url = config.integration_http_url.rstrip("/")
        parsed_base = urlsplit(base_url)
        if parsed_base.scheme.lower() not in {"http", "https"} or not parsed_base.hostname:
            raise ValueError(
                "integration_http_url must be a valid http:// or https:// URL with a hostname."
            )
        if parsed_base.username is not None or parsed_base.password is not None:
            raise ValueError("integration_http_url must not embed credentials.")
        timeout_value = config.request_timeout_sec
        if not math.isfinite(timeout_value) or timeout_value <= 0:
            raise ValueError("request_timeout_sec must be a positive finite number.")
        self._base_url = base_url
        self._timeout = httpx.Timeout(
            connect=timeout_value,
            read=timeout_value,
            write=timeout_value,
            pool=timeout_value,
        )
        self._retry_policy = (
            retry_policy if retry_policy is not None else RetryPolicy.from_config(config)
        )
        self._auth_strategy = auth_strategy
        self._sleep_fn = sleep_fn
        self._jitter_fn = jitter_fn
        self._default_headers: dict[str, str] = {
            "Accept": "application/json",
            "User-Agent": f"{config.agent_name}/{__version__}",
        }
        if default_headers:
            self._default_headers.update(default_headers)
        # TLS certificate verification is always enforced and cannot be disabled.
        self._verify = True
        self._follow_redirects = False
        self._transport = transport
        self._client: httpx.AsyncClient | None = None
        self._init_lock: asyncio.Lock | None = None

    @property
    def base_url(self) -> str:
        """Configured integration backend base URL."""
        return self._base_url

    @property
    def timeout_seconds(self) -> float | None:
        """Configured per-operation request timeout in seconds."""
        return self._timeout.read

    @property
    def timeout(self) -> httpx.Timeout:
        """Configured connect/read/write/pool timeout object."""
        return self._timeout

    @property
    def retry_policy(self) -> RetryPolicy:
        """Active retry policy for this client."""
        return self._retry_policy

    @property
    def is_open(self) -> bool:
        """Return ``True`` when the underlying ``AsyncClient`` is initialized and open."""
        return self._client is not None and not self._client.is_closed

    def _get_lock(self) -> asyncio.Lock:
        if self._init_lock is None:
            self._init_lock = asyncio.Lock()
        return self._init_lock

    async def start(self) -> httpx.AsyncClient:
        """Lazily initialize and return the single shared ``httpx.AsyncClient``."""
        if self._client is not None and not self._client.is_closed:
            return self._client

        async with self._get_lock():
            if self._client is None or self._client.is_closed:
                self._client = httpx.AsyncClient(
                    base_url=self._base_url,
                    timeout=self._timeout,
                    headers=self._default_headers,
                    verify=self._verify,
                    follow_redirects=self._follow_redirects,
                    transport=self._transport,
                )
                logger.debug(
                    "Initialized HTTP client | base_url=%s | connect=%ss | read=%ss | "
                    "write=%ss | pool=%ss | max_retries=%d | tls_verify=%s",
                    self._base_url,
                    self._timeout.connect,
                    self._timeout.read,
                    self._timeout.write,
                    self._timeout.pool,
                    self._retry_policy.max_retries,
                    self._verify,
                )
            return self._client

    async def close(self) -> None:
        """Gracefully and idempotently close the underlying ``httpx.AsyncClient``."""
        async with self._get_lock():
            client = self._client
            self._client = None
            try:
                if client is not None and not client.is_closed:
                    await client.aclose()
                    logger.debug("Closed HTTP client | base_url=%s", self._base_url)
            finally:
                if self._auth_strategy is not None:
                    await self._auth_strategy.clear()

    async def __aenter__(self) -> SynapseHttpClient:
        await self.start()
        return self

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        await self.close()

    def _method_allows_retry(self, method: str, *, idempotent: bool) -> bool:
        if method == "GET":
            return True
        if method == "POST":
            return self._retry_policy.allow_post_retry and idempotent
        return False

    async def get(
        self,
        path: str,
        *,
        params: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx.Response:
        """Send a safe relative HTTP GET request with policy-governed retries."""
        return await self._request(
            "GET", path, params=params, headers=headers, idempotent=True
        )

    async def post(
        self,
        path: str,
        *,
        json: Mapping[str, Any] | list[Any] | None = None,
        params: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
        idempotent: bool = False,
    ) -> httpx.Response:
        """Send a safe relative HTTP POST request.

        POST is never retried automatically unless both
        ``retry_policy.allow_post_retry=True`` and ``idempotent=True`` are set.
        """
        return await self._request(
            "POST",
            path,
            params=params,
            json=json,
            headers=headers,
            idempotent=idempotent,
        )

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: QueryParams | None = None,
        json: Mapping[str, Any] | list[Any] | None = None,
        headers: Mapping[str, str] | None = None,
        idempotent: bool = False,
    ) -> httpx.Response:
        validated_path = _validate_relative_path(path)
        log_path = _sanitize_log_path(validated_path)
        if self._auth_strategy is not None:
            try:
                ensure_no_token_in_query(validated_path, params)
            except AuthenticationError as exc:
                logger.warning(
                    "HTTP %s %s blocked | category=%s | outcome=auth_error",
                    method,
                    log_path,
                    exc.error_category,
                )
                raise
        client = await self.start()
        can_retry_method = self._method_allows_retry(method, idempotent=idempotent)
        max_retries = self._retry_policy.max_retries if can_retry_method else 0

        for retry_index in range(max_retries + 1):
            started = time.monotonic()
            retry_after_sec: float | None = None
            effective_headers: dict[str, str] | None = (
                dict(headers) if headers is not None else None
            )
            if self._auth_strategy is not None:
                try:
                    auth_headers = await self._auth_strategy.build_headers()
                except AuthenticationError as exc:
                    logger.warning(
                        "HTTP %s %s blocked | category=%s | outcome=auth_error | retries=%d",
                        method,
                        log_path,
                        exc.error_category,
                        retry_index,
                    )
                    raise
                if auth_headers:
                    auth_keys_lower = {k.lower() for k in auth_headers}
                    merged = {
                        k: v
                        for k, v in (effective_headers or {}).items()
                        if k.lower() not in auth_keys_lower
                    }
                    merged.update(auth_headers)
                    effective_headers = merged
            logger.debug(
                "HTTP %s %s started | attempt=%d/%d",
                method,
                log_path,
                retry_index + 1,
                max_retries + 1,
            )
            try:
                response = await client.request(
                    method,
                    validated_path,
                    params=params,
                    json=json,
                    headers=effective_headers,
                )
                response.raise_for_status()
            except asyncio.CancelledError:
                logger.warning(
                    "HTTP %s %s cancelled | outcome=cancelled | retries=%d",
                    method,
                    log_path,
                    retry_index,
                )
                raise
            except httpx.TimeoutException as exc:
                elapsed_ms = (time.monotonic() - started) * 1000.0
                timeout_type = _classify_timeout(exc)
                if retry_index < max_retries:
                    delay = compute_retry_delay(
                        retry_index + 1,
                        self._retry_policy,
                        jitter_fn=self._jitter_fn,
                    )
                    logger.warning(
                        "HTTP %s %s retrying | attempt=%d/%d | category=%s | delay=%.3fs | elapsed=%.1f ms",
                        method,
                        log_path,
                        retry_index + 1,
                        max_retries,
                        timeout_type,
                        delay,
                        elapsed_ms,
                    )
                    await self._sleep_fn(delay)
                    continue
                logger.warning(
                    "HTTP %s %s failed | category=%s | outcome=failed | retries=%d | elapsed=%.1f ms",
                    method,
                    log_path,
                    timeout_type,
                    retry_index,
                    elapsed_ms,
                )
                raise HttpTimeoutError(
                    method=method,
                    path=log_path,
                    timeout_type=timeout_type,
                    elapsed_ms=elapsed_ms,
                ) from None
            except httpx.HTTPStatusError as exc:
                elapsed_ms = (time.monotonic() - started) * 1000.0
                status_code = exc.response.status_code
                retry_after_sec = parse_retry_after(
                    exc.response.headers.get("retry-after")
                )
                try:
                    await exc.response.aclose()
                except Exception:
                    pass
                category = (
                    "http_server_error"
                    if 500 <= status_code < 600
                    else "http_client_error"
                )
                if (
                    retry_index < max_retries
                    and status_code in self._retry_policy.retryable_status_codes
                ):
                    delay = compute_retry_delay(
                        retry_index + 1,
                        self._retry_policy,
                        retry_after_sec=retry_after_sec,
                        jitter_fn=self._jitter_fn,
                    )
                    logger.warning(
                        "HTTP %s %s retrying | attempt=%d/%d | category=%s | status=%d | delay=%.3fs | elapsed=%.1f ms",
                        method,
                        log_path,
                        retry_index + 1,
                        max_retries,
                        category,
                        status_code,
                        delay,
                        elapsed_ms,
                    )
                    await self._sleep_fn(delay)
                    continue
                logger.warning(
                    "HTTP %s %s failed | category=%s | status=%d | outcome=failed | retries=%d | elapsed=%.1f ms",
                    method,
                    log_path,
                    category,
                    status_code,
                    retry_index,
                    elapsed_ms,
                )
                raise HttpStatusError(
                    method=method,
                    path=log_path,
                    status_code=status_code,
                    elapsed_ms=elapsed_ms,
                ) from None
            except httpx.RequestError as exc:
                elapsed_ms = (time.monotonic() - started) * 1000.0
                reason = type(exc).__name__
                category = _classify_connection_error(exc)
                if (
                    retry_index < max_retries
                    and category in self._retry_policy.retryable_connection_categories
                ):
                    delay = compute_retry_delay(
                        retry_index + 1,
                        self._retry_policy,
                        jitter_fn=self._jitter_fn,
                    )
                    logger.warning(
                        "HTTP %s %s retrying | attempt=%d/%d | category=%s | reason=%s | delay=%.3fs | elapsed=%.1f ms",
                        method,
                        log_path,
                        retry_index + 1,
                        max_retries,
                        category,
                        reason,
                        delay,
                        elapsed_ms,
                    )
                    await self._sleep_fn(delay)
                    continue
                logger.warning(
                    "HTTP %s %s failed | category=%s | reason=%s | outcome=failed | retries=%d | elapsed=%.1f ms",
                    method,
                    log_path,
                    category,
                    reason,
                    retry_index,
                    elapsed_ms,
                )
                raise HttpConnectionError(
                    method=method,
                    path=log_path,
                    reason=reason,
                    error_category=category,
                    elapsed_ms=elapsed_ms,
                ) from None

            elapsed_ms = (time.monotonic() - started) * 1000.0
            logger.info(
                "HTTP %s %s -> %d (%.1f ms) | outcome=success | retries=%d",
                method,
                log_path,
                response.status_code,
                elapsed_ms,
                retry_index,
            )
            return response

        raise AssertionError("Retry loop exited unexpectedly.")  # pragma: no cover
