"""Unit tests for the Phase L2.1 async HTTPX client foundation."""

from __future__ import annotations

import asyncio
import json
import logging

import httpx
import pytest

from agent.communication import (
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
