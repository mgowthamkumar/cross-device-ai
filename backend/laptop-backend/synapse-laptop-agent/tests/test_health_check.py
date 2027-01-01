"""Unit tests for the Phase L2.3 health-check communication module."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone

import httpx
import pytest

from agent.communication import (
    HealthChecker,
    HealthResponseContract,
    HealthStatus,
    SynapseHttpClient,
)
from agent.config import AgentConfig, ConfigError, load_config


def _make_config() -> AgentConfig:
    return AgentConfig(
        agent_name="test-laptop-agent",
        environment="development",
        device_id="win-test-01",
        integration_http_url="https://integration.example.local",
        integration_ws_url="wss://integration.example.local/ws/laptop",
        request_timeout_sec=5.0,
    )


def test_healthy_response_and_metadata(caplog: pytest.LogCaptureFixture) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"Content-Type": "application/json; charset=utf-8"},
            json={"status": "healthy", "details": "ignored-server-info"},
        )

    async def _run() -> None:
        with caplog.at_level(logging.INFO, logger="synapse.laptop_agent.health"):
            async with SynapseHttpClient(
                _make_config(), transport=httpx.MockTransport(handler)
            ) as http_client:
                checker = HealthChecker(http_client, endpoint="/api/status")
                result = await checker.check()

        assert result.status is HealthStatus.HEALTHY
        assert result.is_healthy is True
        assert result.endpoint == "/api/status"
        assert result.http_status_code == 200
        assert result.response_time_ms >= 0.0
        assert result.error_category is None
        assert isinstance(result.checked_at, datetime)
        assert result.checked_at.tzinfo == timezone.utc

    asyncio.run(_run())
    combined = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "result=HEALTHY" in combined
    assert "endpoint=/api/status" in combined
    assert "status_code=200" in combined
    assert "elapsed=" in combined
    assert "ignored-server-info" not in combined


@pytest.mark.parametrize("reported_status", ["unhealthy", "degraded", "error", "down"])
def test_unhealthy_server_response(reported_status: str) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": reported_status})

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.UNHEALTHY
            assert result.is_healthy is False
            assert result.http_status_code == 200
            assert result.error_category == "server_reported_unhealthy"

    asyncio.run(_run())


def test_connection_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        exc = httpx.ConnectError("connection refused", request=request)
        exc.__cause__ = ConnectionRefusedError("refused")
        raise exc

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.UNAVAILABLE
            assert result.http_status_code is None
            assert result.error_category == "connection_refused"
            assert result.response_time_ms >= 0.0

    asyncio.run(_run())


def test_timeout_reports_unavailable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.UNAVAILABLE
            assert result.http_status_code is None
            assert result.error_category == "read_timeout"

    asyncio.run(_run())


@pytest.mark.parametrize(
    ("status_code", "expected_status", "expected_category"),
    [
        (401, HealthStatus.INVALID_RESPONSE, "http_client_error"),
        (404, HealthStatus.INVALID_RESPONSE, "http_client_error"),
        (500, HealthStatus.UNHEALTHY, "http_server_error"),
        (503, HealthStatus.UNHEALTHY, "http_server_error"),
    ],
)
def test_http_4xx_and_5xx_responses(
    status_code: int, expected_status: HealthStatus, expected_category: str
) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status_code, json={"error": "secret-server-detail"})

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is expected_status
            assert result.http_status_code == status_code
            assert result.error_category == expected_category
            assert "secret-server-detail" not in str(result)

    asyncio.run(_run())


def test_malformed_json_returns_invalid_response() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            headers={"Content-Type": "application/json"},
            content=b"{not-valid-json",
        )

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.INVALID_RESPONSE
            assert result.http_status_code == 200
            assert result.error_category == "malformed_json"

    asyncio.run(_run())


@pytest.mark.parametrize("content_type", ["text/html", "text/plain", "application/xml", ""])
def test_unexpected_content_type_returns_invalid_response(content_type: str) -> None:
    headers = {"Content-Type": content_type} if content_type else {}

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, headers=headers, content=b'{"status": "healthy"}')

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.INVALID_RESPONSE
            assert result.http_status_code == 200
            assert result.error_category == "unexpected_content_type"

    asyncio.run(_run())


def test_missing_status_field_is_not_assumed_healthy() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"alive": True, "message": "all good"})

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.INVALID_RESPONSE
            assert result.error_category == "missing_status_field"

    asyncio.run(_run())


@pytest.mark.parametrize(
    ("payload", "expected_category"),
    [
        ({"status": "mystery"}, "unknown_status_value"),
        ({"status": True}, "invalid_status_type"),
        ({"status": "   "}, "invalid_status_type"),
        (["healthy"], "invalid_payload_type"),
    ],
)
def test_unknown_or_invalid_status_values(
    payload: object, expected_category: str
) -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=payload)

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(http_client, endpoint="/api/status")
            result = await checker.check()
            assert result.status is HealthStatus.INVALID_RESPONSE
            assert result.error_category == expected_category

    asyncio.run(_run())


def test_custom_contract_and_validator_supported() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"state": "READY"})

    async def _run() -> None:
        contract = HealthResponseContract(
            status_field="state",
            healthy_values=frozenset({"ready"}),
        )
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            checker = HealthChecker(
                http_client, endpoint="/probe", contract=contract
            )
            result = await checker.check()
            assert result.status is HealthStatus.HEALTHY

            # Custom validator returning invalid type fails safely.
            bad_checker = HealthChecker(
                http_client,
                endpoint="/probe",
                validator=lambda _p: "healthy",  # type: ignore[return-value,arg-type]
            )
            bad_result = await bad_checker.check()
            assert bad_result.status is HealthStatus.INVALID_RESPONSE
            assert bad_result.error_category == "validator_error"

    asyncio.run(_run())


def test_secret_safe_logging_strips_query_and_body(
    caplog: pytest.LogCaptureFixture,
) -> None:
    query_secret = "health-query-secret-999"
    body_secret = "health-body-secret-888"

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"status": "unhealthy", "token": body_secret})

    async def _run() -> None:
        with caplog.at_level(logging.DEBUG, logger="synapse.laptop_agent"):
            async with SynapseHttpClient(
                _make_config(),
                default_headers={"Authorization": "Bearer hdr-secret-777"},
                transport=httpx.MockTransport(handler),
            ) as http_client:
                checker = HealthChecker(
                    http_client, endpoint=f"/api/status?token={query_secret}"
                )
                result = await checker.check()
                assert result.endpoint == "/api/status"
                assert result.status is HealthStatus.UNHEALTHY

    asyncio.run(_run())
    combined = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "result=UNHEALTHY" in combined
    assert "endpoint=/api/status" in combined
    assert query_secret not in combined
    assert body_secret not in combined
    assert "hdr-secret-777" not in combined


def test_repeated_health_checks_reuse_same_http_client() -> None:
    responses = [
        httpx.Response(200, json={"status": "healthy"}),
        httpx.Response(503, json={"status": "down"}),
        httpx.Response(200, json={"status": "ok"}),
    ]
    index = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal index
        resp = responses[index]
        index += 1
        return resp

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as http_client:
            raw_client = http_client._client
            checker = HealthChecker(http_client, endpoint="/api/status")

            r1 = await checker.check()
            assert http_client._client is raw_client
            r2 = await checker.check()
            assert http_client._client is raw_client
            r3 = await checker.check()
            assert http_client._client is raw_client

            assert [r1.status, r2.status, r3.status] == [
                HealthStatus.HEALTHY,
                HealthStatus.UNHEALTHY,
                HealthStatus.HEALTHY,
            ]
            assert http_client.is_open is True

    asyncio.run(_run())


def test_config_health_endpoint_optional_and_validated(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("SYNAPSE_HEALTH_ENDPOINT", raising=False)
    assert load_config(load_env_file=False).health_endpoint is None

    monkeypatch.setenv("SYNAPSE_HEALTH_ENDPOINT", "https://evil.example/health")
    with pytest.raises(ConfigError, match="SYNAPSE_HEALTH_ENDPOINT"):
        load_config(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_HEALTH_ENDPOINT", "/v1/health")
    assert load_config(load_env_file=False).health_endpoint == "/v1/health"
