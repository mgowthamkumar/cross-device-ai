"""Unit tests for the Phase L2.1 & L2.2 async HTTPX client."""

from __future__ import annotations

import asyncio
import json
import logging
import socket

import httpx
import pytest

from agent.communication import (
    HttpClientError,
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    SynapseHttpClient,
)
from agent.communication import websocket_client
from agent.config import AgentConfig


def _make_config(
    *,
    base_url: str = "https://integration.example.local",
    timeout_sec: float = 4.5,
) -> AgentConfig:
    return AgentConfig(
        agent_name="test-laptop-agent",
        environment="development",
        device_id="win-test-01",
        integration_http_url=base_url,
        integration_ws_url="wss://integration.example.local/ws/laptop",
        request_timeout_sec=timeout_sec,
    )


def test_websocket_module_is_placeholder_only() -> None:
    assert "Phase L2.2" in (websocket_client.__doc__ or "")


def test_client_reads_config_and_reuses_single_instance() -> None:
    async def _run() -> None:
        calls = 0

        def handler(request: httpx.Request) -> httpx.Response:
            nonlocal calls
            calls += 1
            return httpx.Response(200, json={"call": calls, "path": request.url.path})

        config = _make_config(timeout_sec=7.5)
        client = SynapseHttpClient(config, transport=httpx.MockTransport(handler))
        assert client.is_open is False
        assert client.base_url == "https://integration.example.local"
        assert client.timeout_seconds == 7.5

        first = await client.start()
        second = await client.start()
        assert first is second
        assert client.is_open is True
        assert first.follow_redirects is False

        resp_one = await client.get("/health")
        resp_two = await client.get("/status")
        assert resp_one.json() == {"call": 1, "path": "/health"}
        assert resp_two.json() == {"call": 2, "path": "/status"}
        assert client._client is first

        await client.close()
        assert client.is_open is False
        # Repeated close must stay safe and idempotent.
        await client.close()

    asyncio.run(_run())


def test_async_context_manager_lifecycle() -> None:
    async def _run() -> None:
        def handler(_request: httpx.Request) -> httpx.Response:
            return httpx.Response(200, json={"ok": True})

        config = _make_config()
        async with SynapseHttpClient(
            config, transport=httpx.MockTransport(handler)
        ) as client:
            assert client.is_open is True
            resp = await client.get("/ping")
            assert resp.status_code == 200
            assert resp.json() == {"ok": True}

        assert client.is_open is False

    asyncio.run(_run())


def test_post_sends_json_payload_and_default_headers() -> None:
    captured: dict[str, object] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["method"] = request.method
        captured["url"] = str(request.url)
        captured["accept"] = request.headers.get("accept")
        captured["user_agent"] = request.headers.get("user-agent")
        captured["authorization"] = request.headers.get("authorization")
        captured["body"] = json.loads(request.content.decode("utf-8"))
        return httpx.Response(201, json={"accepted": True})

    async def _run() -> None:
        config = _make_config()
        async with SynapseHttpClient(
            config, transport=httpx.MockTransport(handler)
        ) as client:
            resp = await client.post(
                "/devices/heartbeat",
                params={"dry_run": "true"},
                json={"device_id": "win-test-01", "battery": 84},
            )
            assert resp.status_code == 201
            assert resp.json() == {"accepted": True}

    asyncio.run(_run())
    assert captured["method"] == "POST"
    assert captured["url"] == "https://integration.example.local/devices/heartbeat?dry_run=true"
    assert captured["accept"] == "application/json"
    assert captured["user_agent"] == "test-laptop-agent/0.1.0"
    assert captured["authorization"] is None
    assert captured["body"] == {"device_id": "win-test-01", "battery": 84}


def test_tls_verify_cannot_be_disabled_via_constructor() -> None:
    config = _make_config()
    with pytest.raises(TypeError):
        SynapseHttpClient(config, verify=False)  # type: ignore[call-arg]

    client = SynapseHttpClient(config)
    assert client._verify is True


@pytest.mark.parametrize(
    "bad_path",
    [
        "",
        "health",
        "https://evil.example/steal",
        "//evil.example/steal",
        "/foo\\bar",
        "/api/../secret",
        "/health\r\nX-Injected: 1",
    ],
)
def test_rejects_unsafe_paths(bad_path: str) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        raise AssertionError("Transport should not be called for invalid paths")

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as client:
            with pytest.raises(ValueError, match="HTTP request path"):
                await client.get(bad_path)

    asyncio.run(_run())


def test_timeout_error_raises_structured_exception() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as client:
            with pytest.raises(HttpTimeoutError) as exc_info:
                await client.get("/slow?token=secret-query-1")
            assert exc_info.value.method == "GET"
            assert exc_info.value.path == "/slow"
            assert "secret-query-1" not in str(exc_info.value)

    asyncio.run(_run())


def test_connection_error_raises_structured_exception() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("connection refused", request=request)

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as client:
            with pytest.raises(HttpConnectionError) as exc_info:
                await client.post("/devices/register", json={"device_id": "win-test-01"})
            assert exc_info.value.method == "POST"
            assert exc_info.value.path == "/devices/register"
            assert exc_info.value.reason == "ConnectError"

    asyncio.run(_run())


@pytest.mark.parametrize("status_code", [400, 404, 500, 503])
def test_http_status_errors_raise_structured_exception(status_code: int) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json={"error": "secret-body-token-777"})

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as client:
            with pytest.raises(HttpStatusError) as exc_info:
                await client.get("/items?token=query-secret-xyz")
            assert exc_info.value.status_code == status_code
            assert exc_info.value.method == "GET"
            assert exc_info.value.path == "/items"
            assert "query-secret-xyz" not in str(exc_info.value)
            assert "secret-body-token-777" not in str(exc_info.value)

    asyncio.run(_run())


def test_logs_never_expose_tokens_headers_or_payloads(
    caplog: pytest.LogCaptureFixture,
) -> None:
    header_secret = "Bearer super-secret-jwt-999"
    query_secret = "query-secret-abc"
    body_secret = "body-password-xyz"

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"echo": body_secret})

    async def _run() -> None:
        with caplog.at_level(logging.DEBUG, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as client:
                await client.post(
                    f"/events?token={query_secret}",
                    headers={"Authorization": header_secret},
                    json={"password": body_secret},
                )

    asyncio.run(_run())
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "HTTP POST /events -> 200" in combined_logs
    assert "super-secret-jwt-999" not in combined_logs
    assert query_secret not in combined_logs
    assert body_secret not in combined_logs
    assert "authorization" not in combined_logs.lower()


def test_consistent_timeout_configuration_from_agent_config() -> None:
    config = _make_config(timeout_sec=6.25)
    client = SynapseHttpClient(config)
    assert client.timeout.connect == 6.25
    assert client.timeout.read == 6.25
    assert client.timeout.write == 6.25
    assert client.timeout.pool == 6.25


@pytest.mark.parametrize(
    ("exc_cls", "expected_category"),
    [
        (httpx.ConnectTimeout, "connect_timeout"),
        (httpx.ReadTimeout, "read_timeout"),
        (httpx.WriteTimeout, "write_timeout"),
    ],
)
def test_timeout_categories_and_no_retries(
    exc_cls: type[httpx.TimeoutException],
    expected_category: str,
    caplog: pytest.LogCaptureFixture,
) -> None:
    attempts = 0
    raw_secret = "timeout-secret-token-888"

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise exc_cls(f"boom {raw_secret}", request=request)

    async def _run() -> None:
        with caplog.at_level(logging.WARNING, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as client:
                with pytest.raises(HttpTimeoutError) as exc_info:
                    await client.get(
                        f"/slow?token={raw_secret}",
                        headers={"Authorization": f"Bearer {raw_secret}"},
                    )
                err = exc_info.value
                assert isinstance(err, HttpClientError)
                assert err.error_category == expected_category
                assert err.timeout_type == expected_category
                assert err.elapsed_ms is not None and err.elapsed_ms >= 0.0
                assert err.__cause__ is None
                assert raw_secret not in str(err)

    asyncio.run(_run())
    assert attempts == 1  # No automatic retries in Phase L2.2
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert f"category={expected_category}" in combined_logs
    assert "GET /slow" in combined_logs
    assert "elapsed=" in combined_logs
    assert raw_secret not in combined_logs


def test_connection_refused_classification_and_sanitization(
    caplog: pytest.LogCaptureFixture,
) -> None:
    attempts = 0
    raw_secret = "refused-secret-111"

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        exc = httpx.ConnectError(
            f"[WinError 10061] connection refused with {raw_secret}", request=request
        )
        exc.__cause__ = ConnectionRefusedError("actively refused")
        raise exc

    async def _run() -> None:
        with caplog.at_level(logging.WARNING, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as client:
                with pytest.raises(HttpConnectionError) as exc_info:
                    await client.post(
                        f"/connect?token={raw_secret}",
                        json={"secret": raw_secret},
                    )
                err = exc_info.value
                assert isinstance(err, HttpClientError)
                assert err.error_category == "connection_refused"
                assert err.reason == "ConnectError"
                assert err.elapsed_ms is not None
                assert err.__cause__ is None
                assert raw_secret not in str(err)

    asyncio.run(_run())
    assert attempts == 1
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "category=connection_refused" in combined_logs
    assert "POST /connect" in combined_logs
    assert raw_secret not in combined_logs


@pytest.mark.parametrize(
    ("mode", "expected_category"),
    [
        ("dns_cause", "dns_failure"),
        ("network", "network_error"),
    ],
)
def test_dns_and_network_failure_classification(
    mode: str, expected_category: str, caplog: pytest.LogCaptureFixture
) -> None:
    raw_secret = "dns-secret-222"

    def handler(request: httpx.Request) -> httpx.Response:
        if mode == "dns_cause":
            exc = httpx.ConnectError(f"getaddrinfo failed {raw_secret}", request=request)
            exc.__cause__ = socket.gaierror(11001, "getaddrinfo failed")
            raise exc
        raise httpx.NetworkError(f"network dropped {raw_secret}", request=request)

    async def _run() -> None:
        with caplog.at_level(logging.WARNING, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as client:
                with pytest.raises(HttpConnectionError) as exc_info:
                    await client.get(f"/sync?token={raw_secret}")
                err = exc_info.value
                assert err.error_category == expected_category
                assert err.__cause__ is None
                assert raw_secret not in str(err)

    asyncio.run(_run())
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert f"category={expected_category}" in combined_logs
    assert raw_secret not in combined_logs


@pytest.mark.parametrize(
    ("status_code", "expected_category", "is_client", "is_server"),
    [
        (400, "http_client_error", True, False),
        (401, "http_client_error", True, False),
        (403, "http_client_error", True, False),
        (404, "http_client_error", True, False),
        (429, "http_client_error", True, False),
        (500, "http_server_error", False, True),
        (502, "http_server_error", False, True),
        (503, "http_server_error", False, True),
        (504, "http_server_error", False, True),
    ],
)
def test_http_4xx_and_5xx_categories(
    status_code: int,
    expected_category: str,
    is_client: bool,
    is_server: bool,
    caplog: pytest.LogCaptureFixture,
) -> None:
    secret_body = "resp-secret-333"
    secret_query = "query-secret-444"

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json={"detail": secret_body})

    async def _run() -> None:
        with caplog.at_level(logging.WARNING, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as client:
                with pytest.raises(HttpStatusError) as exc_info:
                    await client.get(f"/resource?token={secret_query}")
                err = exc_info.value
                assert err.status_code == status_code
                assert err.error_category == expected_category
                assert err.is_client_error is is_client
                assert err.is_server_error is is_server
                assert err.elapsed_ms is not None
                assert err.__cause__ is None
                assert secret_body not in str(err)
                assert secret_query not in str(err)

    asyncio.run(_run())
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert f"category={expected_category}" in combined_logs
    assert f"status={status_code}" in combined_logs
    assert secret_body not in combined_logs
    assert secret_query not in combined_logs


def test_client_remains_reusable_and_closes_cleanly_after_failures() -> None:
    step = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal step
        step += 1
        if step == 1:
            raise httpx.ConnectTimeout("connect timeout", request=request)
        if step == 2:
            exc = httpx.ConnectError("connection refused", request=request)
            exc.__cause__ = ConnectionRefusedError("refused")
            raise exc
        if step == 3:
            return httpx.Response(503, json={"status": "unavailable"})
        return httpx.Response(200, json={"recovered": True})

    async def _run() -> None:
        nonlocal step
        client = SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        )
        raw_client = await client.start()

        with pytest.raises(HttpTimeoutError):
            await client.get("/health")
        assert client.is_open is True
        assert client._client is raw_client

        with pytest.raises(HttpConnectionError):
            await client.get("/health")
        assert client.is_open is True
        assert client._client is raw_client

        with pytest.raises(HttpStatusError):
            await client.get("/health")
        assert client.is_open is True
        assert client._client is raw_client

        ok = await client.get("/health")
        assert ok.status_code == 200
        assert ok.json() == {"recovered": True}
        assert client._client is raw_client

        # Closing immediately after a failure must also succeed cleanly.
        with pytest.raises(HttpStatusError):
            step = 2  # triggers 503 on step 3
            await client.get("/health")
        await client.close()
        assert client.is_open is False
        await client.close()

    asyncio.run(_run())
