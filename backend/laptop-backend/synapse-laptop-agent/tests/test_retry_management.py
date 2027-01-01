"""Comprehensive tests for Phase L2.4 retry and connection management."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from agent.communication import (
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    RetryPolicy,
    SynapseHttpClient,
    compute_retry_delay,
    parse_retry_after,
)
from agent.config import AgentConfig, ConfigError, load_config


def _make_config(**kwargs: object) -> AgentConfig:
    defaults: dict[str, object] = {
        "agent_name": "test-laptop-agent",
        "environment": "development",
        "device_id": "win-test-01",
        "integration_http_url": "https://integration.example.local",
        "integration_ws_url": "wss://integration.example.local/ws/laptop",
        "request_timeout_sec": 5.0,
    }
    defaults.update(kwargs)
    return AgentConfig(**defaults)  # type: ignore[arg-type]


def test_get_succeeds_without_retry() -> None:
    attempts = 0
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        policy = RetryPolicy(max_retries=3, initial_delay_sec=0.5, max_delay_sec=4.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
            jitter_fn=lambda _lo, _hi: 0.0,
        ) as client:
            resp = await client.get("/status")
            assert resp.status_code == 200

    asyncio.run(_run())
    assert attempts == 1
    assert delays == []


def test_get_retries_after_connection_failure_and_reuses_client() -> None:
    attempts = 0
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts < 3:
            exc = httpx.ConnectError("connection refused", request=request)
            exc.__cause__ = ConnectionRefusedError("refused")
            raise exc
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        policy = RetryPolicy(
            max_retries=3, initial_delay_sec=0.5, max_delay_sec=4.0, jitter_ratio=0.0
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
        ) as client:
            first_raw = client._client
            resp = await client.get("/status")
            assert resp.status_code == 200
            assert client._client is first_raw

    asyncio.run(_run())
    assert attempts == 3
    assert delays == [0.5, 1.0]


def test_get_retries_after_timeout_and_enforces_max_retries() -> None:
    attempts = 0
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ReadTimeout("slow", request=request)

    async def _run() -> None:
        policy = RetryPolicy(
            max_retries=2, initial_delay_sec=0.25, max_delay_sec=2.0, jitter_ratio=0.0
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpTimeoutError) as exc_info:
                await client.get("/slow")
            assert exc_info.value.error_category == "read_timeout"

    asyncio.run(_run())
    assert attempts == 3  # 1 initial + 2 retries
    assert delays == [0.25, 0.5]


@pytest.mark.parametrize("status_code", [502, 503, 504])
def test_get_retries_on_eligible_5xx_errors(status_code: int) -> None:
    attempts = 0

    async def fake_sleep(_delay: float) -> None:
        return None

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(status_code, json={"status": "transient"})
        return httpx.Response(200, json={"recovered": True})

    async def _run() -> None:
        policy = RetryPolicy(max_retries=2, initial_delay_sec=0.1, max_delay_sec=1.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
            jitter_fn=lambda _lo, _hi: 0.0,
        ) as client:
            resp = await client.get("/probe")
            assert resp.status_code == 200

    asyncio.run(_run())
    assert attempts == 2


@pytest.mark.parametrize("status_code", [400, 401, 403, 404, 422])
def test_get_never_retries_client_or_auth_errors(status_code: int) -> None:
    attempts = 0
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(status_code, json={"error": "no-retry"})

    async def _run() -> None:
        policy = RetryPolicy(max_retries=3, initial_delay_sec=0.1, max_delay_sec=2.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpStatusError) as exc_info:
                await client.get("/secure")
            assert exc_info.value.status_code == status_code

    asyncio.run(_run())
    assert attempts == 1
    assert delays == []


def test_tls_error_is_never_retried() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        raise httpx.ConnectError("SSL certificate verify failed", request=request)

    async def _run() -> None:
        policy = RetryPolicy(max_retries=3, initial_delay_sec=0.1, max_delay_sec=1.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
        ) as client:
            with pytest.raises(HttpConnectionError) as exc_info:
                await client.get("/secure")
            assert exc_info.value.error_category == "tls_error"

    asyncio.run(_run())
    assert attempts == 1


def test_post_not_retried_by_default_and_requires_double_opt_in() -> None:
    attempts = 0

    async def fake_sleep(_delay: float) -> None:
        return None

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts < 2:
            return httpx.Response(503, json={"busy": True})
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        # Even with max_retries=3, POST must NOT retry without allow_post_retry & idempotent=True.
        policy_default = RetryPolicy(max_retries=3, initial_delay_sec=0.1, max_delay_sec=1.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy_default,
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpStatusError):
                await client.post("/events", json={"x": 1})
        assert attempts == 1

        # With allow_post_retry=True but idempotent=False -> still no retry.
        attempts_reset = 0

        def handler2(_request: httpx.Request) -> httpx.Response:
            nonlocal attempts_reset
            attempts_reset += 1
            if attempts_reset < 2:
                return httpx.Response(503)
            return httpx.Response(200, json={"ok": True})

        policy_post = RetryPolicy(
            max_retries=2,
            initial_delay_sec=0.1,
            max_delay_sec=1.0,
            allow_post_retry=True,
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler2),
            retry_policy=policy_post,
            sleep_fn=fake_sleep,
            jitter_fn=lambda _lo, _hi: 0.0,
        ) as client:
            with pytest.raises(HttpStatusError):
                await client.post("/events", json={"x": 1}, idempotent=False)
            assert attempts_reset == 1

            attempts_reset = 0
            resp = await client.post("/events", json={"x": 1}, idempotent=True)
            assert resp.status_code == 200
            assert attempts_reset == 2

    asyncio.run(_run())


def test_exponential_backoff_max_delay_and_jitter_bounds() -> None:
    policy = RetryPolicy(
        max_retries=5,
        initial_delay_sec=1.0,
        max_delay_sec=3.0,
        jitter_ratio=0.2,
    )
    # Without jitter: 1.0, 2.0, 3.0 (capped), 3.0 (capped)
    assert compute_retry_delay(1, policy, jitter_fn=lambda _lo, _hi: 0.0) == 1.0
    assert compute_retry_delay(2, policy, jitter_fn=lambda _lo, _hi: 0.0) == 2.0
    assert compute_retry_delay(3, policy, jitter_fn=lambda _lo, _hi: 0.0) == 3.0
    assert compute_retry_delay(4, policy, jitter_fn=lambda _lo, _hi: 0.0) == 3.0

    # With max positive/negative jitter, stays within configured bounds [0, max_delay_sec]
    low = compute_retry_delay(2, policy, jitter_fn=lambda lo, _hi: lo)
    high = compute_retry_delay(2, policy, jitter_fn=lambda _lo, hi: hi)
    assert low == pytest.approx(1.6)
    assert high == pytest.approx(2.4)
    capped_high = compute_retry_delay(3, policy, jitter_fn=lambda _lo, hi: hi)
    assert capped_high == 3.0


def test_retry_after_delta_and_date_respected_within_limits() -> None:
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    attempts = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(503, headers={"Retry-After": "1.5"})
        if attempts == 2:
            return httpx.Response(503, headers={"Retry-After": "999"})
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        policy = RetryPolicy(
            max_retries=3, initial_delay_sec=0.2, max_delay_sec=4.0, jitter_ratio=0.0
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=fake_sleep,
        ) as client:
            resp = await client.get("/status")
            assert resp.status_code == 200

    asyncio.run(_run())
    assert delays == [1.5, 4.0]  # 999 capped to max_delay_sec

    future = (datetime.now(timezone.utc) + timedelta(seconds=5)).strftime(
        "%a, %d %b %Y %H:%M:%S GMT"
    )
    parsed_future = parse_retry_after(future)
    assert parsed_future is not None and 2.0 <= parsed_future <= 6.0
    assert parse_retry_after("invalid-value") is None
    assert parse_retry_after("-3") is None


def test_retry_policy_rejects_4xx_and_tls_retries() -> None:
    with pytest.raises(ValueError, match="5xx"):
        RetryPolicy(retryable_status_codes=frozenset({401}))
    with pytest.raises(ValueError, match="5xx"):
        RetryPolicy(retryable_status_codes=frozenset({400, 503}))
    with pytest.raises(ValueError, match="tls_error"):
        RetryPolicy(retryable_connection_categories=frozenset({"tls_error"}))


def test_concurrent_requests_create_only_one_client() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"path": request.url.path})

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(), transport=httpx.MockTransport(handler)
        ) as client:
            results = await asyncio.gather(
                client.get("/a"),
                client.get("/b"),
                client.get("/c"),
                client.get("/d"),
            )
            assert [r.status_code for r in results] == [200, 200, 200, 200]
            assert client.is_open is True

        assert client.is_open is False

    asyncio.run(_run())


def test_concurrent_start_returns_identical_instance() -> None:
    async def _run() -> None:
        client = SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(lambda _r: httpx.Response(200)),
        )
        instances = await asyncio.gather(
            client.start(), client.start(), client.start(), client.start()
        )
        assert len({id(inst) for inst in instances}) == 1
        await client.close()
        assert client.is_open is False

    asyncio.run(_run())


def test_cancellation_stops_retries_immediately() -> None:
    attempts = 0
    started_sleep = asyncio.Event()

    async def cancellable_sleep(_delay: float) -> None:
        started_sleep.set()
        await asyncio.sleep(60)

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(503)

    async def _run() -> None:
        policy = RetryPolicy(max_retries=5, initial_delay_sec=1.0, max_delay_sec=5.0)
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy,
            sleep_fn=cancellable_sleep,
        ) as client:
            task = asyncio.create_task(client.get("/status"))
            await started_sleep.wait()
            task.cancel()
            with pytest.raises(asyncio.CancelledError):
                await task

    asyncio.run(_run())
    assert attempts == 1  # Cancelled during first backoff; never retried.


def test_retry_logs_never_expose_secrets(caplog: pytest.LogCaptureFixture) -> None:
    auth_secret = "retry-hdr-secret-555"
    query_secret = "retry-query-secret-666"
    body_secret = "retry-body-secret-777"
    attempts = 0

    async def fake_sleep(_delay: float) -> None:
        return None

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        if attempts == 1:
            return httpx.Response(503, json={"secret": body_secret})
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        policy = RetryPolicy(
            max_retries=2, initial_delay_sec=0.1, max_delay_sec=1.0, jitter_ratio=0.0
        )
        with caplog.at_level(logging.INFO, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(),
                transport=httpx.MockTransport(handler),
                retry_policy=policy,
                sleep_fn=fake_sleep,
            ) as client:
                await client.get(
                    f"/events?token={query_secret}",
                    headers={"Authorization": f"Bearer {auth_secret}"},
                )

    asyncio.run(_run())
    combined = "\n".join(rec.getMessage() for rec in caplog.records)
    assert "retrying | attempt=1/2" in combined
    assert "outcome=success | retries=1" in combined
    assert "delay=0.100s" in combined
    assert auth_secret not in combined
    assert query_secret not in combined
    assert body_secret not in combined


def test_retry_config_env_validation(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_HTTP_MAX_RETRIES", "3")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC", "0.2")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC", "2.0")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_JITTER_RATIO", "0.15")
    cfg = load_config(load_env_file=False)
    assert cfg.http_max_retries == 3
    assert cfg.http_retry_initial_delay_sec == 0.2
    assert cfg.http_retry_max_delay_sec == 2.0
    assert cfg.http_retry_jitter_ratio == 0.15

    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC", "0.1")
    with pytest.raises(ConfigError, match="SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC"):
        load_config(load_env_file=False)
