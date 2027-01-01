"""Asynchronous HTTP client foundation built on HTTPX (Phase L2.1).

Provides a reusable, TLS-verified ``httpx.AsyncClient`` wrapper configured from
``AgentConfig``. Does not perform authentication, remote command execution, or
sensitive payload/header logging.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Mapping
from types import TracebackType
from typing import Any
from urllib.parse import urlsplit

import httpx

from agent import __version__
from agent.config import AgentConfig

logger = logging.getLogger("synapse.laptop_agent.http")
# Prevent third-party HTTPX/httpcore loggers from emitting raw URLs with query
# secrets at INFO/DEBUG level; SynapseHttpClient logs sanitized paths instead.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

QueryParams = Mapping[str, str | int | float | bool]


class HttpClientError(RuntimeError):
    """Base exception for safe, structured HTTP client failures."""


class HttpTimeoutError(HttpClientError):
    """Raised when an HTTP request exceeds the configured timeout."""

    def __init__(self, *, method: str, path: str) -> None:
        self.method = method
        self.path = path
        super().__init__(f"HTTP {method} {path} timed out.")


class HttpConnectionError(HttpClientError):
    """Raised when the client cannot reach or complete a request to the server."""

    def __init__(self, *, method: str, path: str, reason: str) -> None:
        self.method = method
        self.path = path
        self.reason = reason
        super().__init__(f"HTTP {method} {path} connection failed ({reason}).")


class HttpStatusError(HttpClientError):
    """Raised when the server returns a non-success (4xx/5xx) HTTP status."""

    def __init__(self, *, method: str, path: str, status_code: int) -> None:
        self.method = method
        self.path = path
        self.status_code = status_code
        super().__init__(f"HTTP {method} {path} returned status {status_code}.")


def _validate_relative_path(path: str) -> str:
    """Allow only safe relative API paths anchored at ``/``."""
    if not path or not path.startswith("/"):
        raise ValueError("HTTP request path must be a relative path starting with '/'.")
    if path.startswith("//") or "://" in path or "\\" in path:
        raise ValueError("HTTP request path must not contain a scheme, host, or backslashes.")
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
    ) -> None:
        self._base_url = config.integration_http_url.rstrip("/")
        self._timeout = httpx.Timeout(config.request_timeout_sec)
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
    def is_open(self) -> bool:
        """Return ``True`` when the underlying ``AsyncClient`` is initialized and open."""
        return self._client is not None and not self._client.is_closed

    async def start(self) -> httpx.AsyncClient:
        """Lazily initialize and return the single shared ``httpx.AsyncClient``."""
        if self._client is not None and not self._client.is_closed:
            return self._client

        if self._init_lock is None:
            self._init_lock = asyncio.Lock()

        async with self._init_lock:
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
                    "Initialized HTTP client | base_url=%s | timeout=%ss | tls_verify=%s",
                    self._base_url,
                    self.timeout_seconds,
                    self._verify,
                )
            return self._client

    async def close(self) -> None:
        """Gracefully close the underlying ``httpx.AsyncClient`` if open."""
        if self._client is None:
            return
        client = self._client
        self._client = None
        if not client.is_closed:
            await client.aclose()
            logger.debug("Closed HTTP client | base_url=%s", self._base_url)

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

    async def get(
        self,
        path: str,
        *,
        params: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx.Response:
        """Send a safe relative HTTP GET request."""
        return await self._request("GET", path, params=params, headers=headers)

    async def post(
        self,
        path: str,
        *,
        json: Mapping[str, Any] | list[Any] | None = None,
        params: QueryParams | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx.Response:
        """Send a safe relative HTTP POST request with an optional JSON body."""
        return await self._request(
            "POST", path, params=params, json=json, headers=headers
        )

    async def _request(
        self,
        method: str,
        path: str,
        *,
        params: QueryParams | None = None,
        json: Mapping[str, Any] | list[Any] | None = None,
        headers: Mapping[str, str] | None = None,
    ) -> httpx.Response:
        validated_path = _validate_relative_path(path)
        log_path = _sanitize_log_path(validated_path)
        client = await self.start()
        started = time.monotonic()

        logger.debug("HTTP %s %s started", method, log_path)
        try:
            response = await client.request(
                method,
                validated_path,
                params=params,
                json=json,
                headers=headers,
            )
            response.raise_for_status()
        except httpx.TimeoutException as exc:
            elapsed_ms = (time.monotonic() - started) * 1000.0
            logger.warning(
                "HTTP %s %s timed out after %.1f ms", method, log_path, elapsed_ms
            )
            raise HttpTimeoutError(method=method, path=log_path) from exc
        except httpx.HTTPStatusError as exc:
            elapsed_ms = (time.monotonic() - started) * 1000.0
            status_code = exc.response.status_code
            logger.warning(
                "HTTP %s %s failed with status %d (%.1f ms)",
                method,
                log_path,
                status_code,
                elapsed_ms,
            )
            raise HttpStatusError(
                method=method, path=log_path, status_code=status_code
            ) from exc
        except httpx.RequestError as exc:
            elapsed_ms = (time.monotonic() - started) * 1000.0
            reason = type(exc).__name__
            logger.warning(
                "HTTP %s %s connection error (%s) after %.1f ms",
                method,
                log_path,
                reason,
                elapsed_ms,
            )
            raise HttpConnectionError(
                method=method, path=log_path, reason=reason
            ) from exc

        elapsed_ms = (time.monotonic() - started) * 1000.0
        logger.info(
            "HTTP %s %s -> %d (%.1f ms)",
            method,
            log_path,
            response.status_code,
            elapsed_ms,
        )
        return response
