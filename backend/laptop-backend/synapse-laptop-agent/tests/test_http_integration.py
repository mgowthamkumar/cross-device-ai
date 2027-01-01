"""Phase L2.6 end-to-end integration, security, and configuration tests.

Validates the interaction of AgentConfig, secret-redacting rotating logging,
SynapseHttpClient, RetryPolicy, HealthChecker, CredentialProvider, and
BearerTokenAuth using mocked HTTP transports and credential providers only.
"""

from __future__ import annotations

import asyncio
import json
import logging
import ssl
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

from agent.communication import (
    HealthChecker,
    HealthStatus,
    HttpConnectionError,
    HttpStatusError,
    HttpTimeoutError,
    RetryPolicy,
    SynapseHttpClient,
)
from agent.config import AgentConfig, ConfigError, load_config
from agent.main import configure_logging
from agent.security import (
    AuthenticationError,
    BearerTokenAuth,
    CredentialRecord,
    EnvCredentialProvider,
    MissingCredentialError,
    TokenRefreshError,
)

INTEGRATION_ENV_KEYS = (
    "SYNAPSE_ENV",
    "SYNAPSE_AGENT_NAME",
    "SYNAPSE_DEVICE_ID",
    "SYNAPSE_INTEGRATION_HTTP_URL",
    "SYNAPSE_INTEGRATION_WS_URL",
    "SYNAPSE_HEALTH_ENDPOINT",
    "SYNAPSE_HEARTBEAT_INTERVAL_SEC",
    "SYNAPSE_REQUEST_TIMEOUT_SEC",
    "SYNAPSE_HTTP_MAX_RETRIES",
    "SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC",
    "SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC",
    "SYNAPSE_HTTP_RETRY_JITTER_RATIO",
    "SYNAPSE_LOG_LEVEL",
    "SYNAPSE_LOG_DIR",
    "SYNAPSE_LOG_FILENAME",
    "SYNAPSE_LOG_MAX_BYTES",
    "SYNAPSE_LOG_BACKUP_COUNT",
    "SYNAPSE_LOG_TO_CONSOLE",
    "SYNAPSE_AGENT_SECRET",
)


@pytest.fixture(autouse=True)
def _isolated_env_and_logging(monkeypatch: pytest.MonkeyPatch):
    for key in INTEGRATION_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)
    yield
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
        handler.close()


class _MockProvider:
    def __init__(self, credential: CredentialRecord | None = None) -> None:
        self.credential = credential
        self.clear_calls = 0

    async def get_credential(self) -> CredentialRecord | None:
        return self.credential

    async def clear(self) -> None:
        self.clear_calls += 1


class _MockRefresher:
    def __init__(self, result: object) -> None:
        self._result = result
        self.calls = 0

    async def refresh(self, _expired: CredentialRecord) -> CredentialRecord:
        self.calls += 1
        return self._result  # type: ignore[return-value]


def _make_config(
    *,
    base_url: str = "https://integration.example.local",
    timeout_sec: float = 4.0,
    max_retries: int = 0,
    initial_delay: float = 0.05,
    max_delay: float = 1.0,
    jitter_ratio: float = 0.0,
    health_endpoint: str | None = "/probe/status",
) -> AgentConfig:
    return AgentConfig(
        agent_name="synapse-it-agent",
        environment="development",
        device_id="win-it-01",
        integration_http_url=base_url,
        integration_ws_url="wss://integration.example.local/ws/laptop",
        health_endpoint=health_endpoint,
        request_timeout_sec=timeout_sec,
        http_max_retries=max_retries,
        http_retry_initial_delay_sec=initial_delay,
        http_retry_max_delay_sec=max_delay,
        http_retry_jitter_ratio=jitter_ratio,
    )


def test_full_workflow_config_logging_http_health_auth_and_shutdown(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    token = "integration-dev-bearer-token-001"
    request_secret = "req-body-secret-123"
    response_secret = "resp-body-secret-456"

    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_DEVICE_ID", "win-laptop-it-prod")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", "https://api.synapse.example")
    monkeypatch.setenv("SYNAPSE_INTEGRATION_WS_URL", "wss://api.synapse.example/ws")
    monkeypatch.setenv("SYNAPSE_HEALTH_ENDPOINT", "/v1/health")
    monkeypatch.setenv("SYNAPSE_REQUEST_TIMEOUT_SEC", "6.0")
    monkeypatch.setenv("SYNAPSE_HTTP_MAX_RETRIES", "2")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC", "0.05")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC", "0.5")
    monkeypatch.setenv("SYNAPSE_HTTP_RETRY_JITTER_RATIO", "0.0")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "INFO")
    monkeypatch.setenv("SYNAPSE_LOG_DIR", str(tmp_path))
    monkeypatch.setenv("SYNAPSE_LOG_FILENAME", "integration.log")
    monkeypatch.setenv("SYNAPSE_LOG_TO_CONSOLE", "false")
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", token)

    config = load_config(load_env_file=False)
    assert configure_logging(config) is True

    seen: list[tuple[str, str, str | None]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(
            (request.method, request.url.path, request.headers.get("authorization"))
        )
        if request.url.path == "/v1/health":
            return httpx.Response(
                200,
                json={"status": "healthy", "internal": response_secret},
            )
        if request.method == "GET" and request.url.path == "/v1/profile":
            return httpx.Response(200, json={"device": "ok", "secret": response_secret})
        if request.method == "POST" and request.url.path == "/v1/events":
            payload = json.loads(request.content.decode("utf-8"))
            assert payload["secret"] == request_secret
            return httpx.Response(201, json={"accepted": True, "echo": response_secret})
        return httpx.Response(404)

    provider = EnvCredentialProvider(is_production=config.is_production)
    auth = BearerTokenAuth(provider)

    async def _run() -> None:
        client = SynapseHttpClient(
            config,
            transport=httpx.MockTransport(handler),
            auth_strategy=auth,
        )
        raw_first = await client.start()
        raw_second = await client.start()
        assert raw_first is raw_second
        assert client.is_open is True
        assert raw_first.follow_redirects is False

        # Successful GET (verifies case-insensitive override prevents duplicate auth header).
        get_resp = await client.get(
            "/v1/profile", headers={"authorization": "Bearer stale-override-token"}
        )
        assert get_resp.status_code == 200
        assert client._client is raw_first

        # Successful POST.
        post_resp = await client.post(
            "/v1/events", json={"kind": "ping", "secret": request_secret}
        )
        assert post_resp.status_code == 201
        assert client._client is raw_first

        # Successful health check reusing same HTTP client.
        assert config.health_endpoint is not None
        checker = HealthChecker(client, endpoint=config.health_endpoint)
        health = await checker.check()
        assert health.status is HealthStatus.HEALTHY
        assert health.is_healthy is True
        assert health.http_status_code == 200
        assert client._client is raw_first

        # Clean shutdown + repeated idempotent shutdown.
        await client.close()
        assert client.is_open is False
        await client.close()
        assert client.is_open is False

    asyncio.run(_run())

    assert seen == [
        ("GET", "/v1/profile", f"Bearer {token}"),
        ("POST", "/v1/events", f"Bearer {token}"),
        ("GET", "/v1/health", f"Bearer {token}"),
    ]

    log_content = (tmp_path / "integration.log").read_text(encoding="utf-8")
    assert "HTTP GET /v1/profile -> 200" in log_content
    assert "HTTP POST /v1/events -> 201" in log_content
    assert "Health check | result=HEALTHY | endpoint=/v1/health" in log_content
    for forbidden in (token, "stale-override-token", request_secret, response_secret):
        assert forbidden not in log_content


def test_unhealthy_connection_and_timeout_workflows() -> None:
    mode = "unhealthy_body"

    def handler(request: httpx.Request) -> httpx.Response:
        if mode == "unhealthy_body":
            return httpx.Response(200, json={"status": "degraded", "detail": "internal"})
        if mode == "http_503":
            return httpx.Response(503, json={"status": "down"})
        if mode == "conn_refused":
            exc = httpx.ConnectError("connection refused", request=request)
            exc.__cause__ = ConnectionRefusedError("actively refused")
            raise exc
        if mode == "timeout":
            raise httpx.ReadTimeout("timed out", request=request)
        raise AssertionError(f"Unexpected mode: {mode}")

    async def _run() -> None:
        nonlocal mode
        async with SynapseHttpClient(
            _make_config(max_retries=0),
            transport=httpx.MockTransport(handler),
        ) as client:
            checker = HealthChecker(client, endpoint="/probe/status")

            r1 = await checker.check()
            assert r1.status is HealthStatus.UNHEALTHY
            assert r1.error_category == "server_reported_unhealthy"

            mode = "http_503"
            r2 = await checker.check()
            assert r2.status is HealthStatus.UNHEALTHY
            assert r2.http_status_code == 503
            assert r2.error_category == "http_server_error"

            mode = "conn_refused"
            with pytest.raises(HttpConnectionError) as conn_exc:
                await client.get("/data")
            assert conn_exc.value.error_category == "connection_refused"
            assert (await checker.check()).status is HealthStatus.UNAVAILABLE

            mode = "timeout"
            with pytest.raises(HttpTimeoutError) as to_exc:
                await client.get("/data")
            assert to_exc.value.error_category == "read_timeout"
            assert (await checker.check()).status is HealthStatus.UNAVAILABLE

    asyncio.run(_run())


def test_retry_transient_failures_with_token_refresh_and_max_limit() -> None:
    now = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
    expired = CredentialRecord(
        token="expired-it-tok-001", expires_at=now - timedelta(seconds=10), source="mock"
    )
    fresh = CredentialRecord(
        token="fresh-it-tok-002", expires_at=now + timedelta(minutes=10), source="refresh"
    )
    attempts = 0
    seen_auth: list[str | None] = []
    delays: list[float] = []

    async def fake_sleep(delay: float) -> None:
        delays.append(delay)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        seen_auth.append(request.headers.get("authorization"))
        if attempts == 1:
            raise httpx.ConnectError("transient network drop", request=request)
        if attempts == 2:
            return httpx.Response(503, headers={"Retry-After": "0.2"})
        return httpx.Response(200, json={"recovered": True})

    async def _run() -> None:
        provider = _MockProvider(expired)
        refresher = _MockRefresher(fresh)
        auth = BearerTokenAuth(provider, refresher=refresher, clock=lambda: now)
        async with SynapseHttpClient(
            _make_config(max_retries=2, initial_delay=0.1, max_delay=1.0),
            transport=httpx.MockTransport(handler),
            auth_strategy=auth,
            sleep_fn=fake_sleep,
        ) as client:
            raw_client = client._client
            resp = await client.get("/sync")
            assert resp.status_code == 200
            assert client._client is raw_client
            assert refresher.calls >= 1
        assert provider.clear_calls == 1

    asyncio.run(_run())
    assert attempts == 3
    assert delays == [0.1, 0.2]
    assert seen_auth == [f"Bearer {fresh.token}"] * 3

    # Retry limit cannot be bypassed when failures persist.
    persistent_attempts = 0

    def always_503(_request: httpx.Request) -> httpx.Response:
        nonlocal persistent_attempts
        persistent_attempts += 1
        return httpx.Response(503)

    async def _run_limit() -> None:
        async with SynapseHttpClient(
            _make_config(max_retries=2, initial_delay=0.05, max_delay=0.5),
            transport=httpx.MockTransport(always_503),
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpStatusError) as exc_info:
                await client.get("/still-down")
            assert exc_info.value.status_code == 503

    asyncio.run(_run_limit())
    assert persistent_attempts == 3  # 1 initial + exactly 2 retries.


def test_missing_auth_stops_before_network_for_http_and_health_check() -> None:
    transport_hits = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal transport_hits
        transport_hits += 1
        return httpx.Response(200, json={"status": "healthy"})

    async def _run() -> None:
        provider = _MockProvider(None)
        auth = BearerTokenAuth(provider, required=True)
        async with SynapseHttpClient(
            _make_config(max_retries=3),
            transport=httpx.MockTransport(handler),
            auth_strategy=auth,
        ) as client:
            with pytest.raises(MissingCredentialError):
                await client.get("/protected")

            checker = HealthChecker(client, endpoint="/probe/status")
            with pytest.raises(MissingCredentialError):
                await checker.check()
        assert provider.clear_calls == 1

    asyncio.run(_run())
    assert transport_hits == 0


def test_post_never_duplicated_without_double_opt_in() -> None:
    attempts = 0

    async def fake_sleep(_delay: float) -> None:
        return None

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(503)

    async def _run() -> None:
        async with SynapseHttpClient(
            _make_config(max_retries=3),
            transport=httpx.MockTransport(handler),
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpStatusError):
                await client.post("/commands", json={"op": "notify"})
            assert attempts == 1

        policy_opt_in = RetryPolicy(
            max_retries=3,
            initial_delay_sec=0.05,
            max_delay_sec=0.5,
            allow_post_retry=True,
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            retry_policy=policy_opt_in,
            sleep_fn=fake_sleep,
        ) as client:
            with pytest.raises(HttpStatusError):
                await client.post("/commands", json={"op": "notify"}, idempotent=False)
            assert attempts == 2  # Exactly 1 attempt added; no retry.

    asyncio.run(_run())


def test_concurrent_requests_and_cancellation_behavior() -> None:
    active_ids: set[int] = set()
    cancel_attempts = 0
    sleeping = asyncio.Event()

    async def cancellable_sleep(_delay: float) -> None:
        sleeping.set()
        await asyncio.sleep(60)

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal cancel_attempts
        if request.url.path == "/cancel":
            cancel_attempts += 1
            return httpx.Response(503)
        return httpx.Response(200, json={"path": request.url.path})

    async def _run() -> None:
        client = SynapseHttpClient(
            _make_config(max_retries=4, initial_delay=0.5, max_delay=2.0),
            transport=httpx.MockTransport(handler),
            sleep_fn=cancellable_sleep,
        )
        responses = await asyncio.gather(
            *(client.get(f"/item/{i}") for i in range(6))
        )
        assert [r.status_code for r in responses] == [200] * 6
        assert client._client is not None
        active_ids.add(id(client._client))

        task = asyncio.create_task(client.get("/cancel"))
        await sleeping.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

        await client.close()
        assert client.is_open is False
        await client.close()

    asyncio.run(_run())
    assert len(active_ids) == 1
    assert cancel_attempts == 1


@pytest.mark.parametrize(
    ("path", "params"),
    [
        ("/events?api-key=secret-1", None),
        ("/events?access-token=secret-2", None),
        ("/events?auth-token=secret-3", None),
        ("/events?x-api-key=secret-4", None),
        ("/events?x-auth-token=secret-5", None),
        ("/events?%74oken=secret-6", None),
        ("/events", {"X-API-Key": "secret-7"}),
    ],
)
def test_query_credentials_rejected_variants_when_auth_enabled(
    path: str, params: dict[str, str] | None
) -> None:
    transport_hits = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal transport_hits
        transport_hits += 1
        return httpx.Response(200)

    async def _run() -> None:
        auth = BearerTokenAuth(_MockProvider(CredentialRecord(token="valid-tok-1234")))
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            auth_strategy=auth,
        ) as client:
            with pytest.raises(AuthenticationError) as exc_info:
                await client.get(path, params=params)
            assert exc_info.value.error_category == "token_in_query"
            assert "secret-" not in str(exc_info.value)

    asyncio.run(_run())
    assert transport_hits == 0


def test_security_guarantees_redirects_tls_paths_and_non_retryable_errors(
    caplog: pytest.LogCaptureFixture,
) -> None:
    config = _make_config(max_retries=3, initial_delay=0.05, max_delay=0.5)
    with pytest.raises(TypeError):
        SynapseHttpClient(config, verify=False)  # type: ignore[call-arg]
    with pytest.raises(TypeError):
        SynapseHttpClient(config, follow_redirects=True)  # type: ignore[call-arg]

    redirect_hits = 0
    tls_hits = 0
    auth_401_hits = 0
    token = "security-test-bearer-999"

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal redirect_hits, tls_hits, auth_401_hits
        if request.url.path == "/redirect":
            redirect_hits += 1
            return httpx.Response(302, headers={"Location": "https://evil.example/steal"})
        if request.url.path == "/tls":
            tls_hits += 1
            exc = httpx.ConnectError(f"SSL verify failed {token}", request=request)
            exc.__cause__ = ssl.SSLError("certificate verify failed")
            raise exc
        if request.url.path == "/unauth":
            auth_401_hits += 1
            return httpx.Response(401, json={"detail": f"bad token {token}"})
        raise AssertionError(f"Unexpected path: {request.url.path}")

    async def _run() -> None:
        auth = BearerTokenAuth(_MockProvider(CredentialRecord(token=token)))
        with caplog.at_level(logging.DEBUG, logger="synapse.laptop_agent"):
            async with SynapseHttpClient(
                config,
                transport=httpx.MockTransport(handler),
                auth_strategy=auth,
            ) as client:
                # 302 redirect is never followed and never retried.
                with pytest.raises(HttpStatusError) as redir_exc:
                    await client.get("/redirect")
                assert redir_exc.value.status_code == 302
                assert redir_exc.value.__cause__ is None

                # TLS failure is never retried and never leaks token text.
                with pytest.raises(HttpConnectionError) as tls_exc:
                    await client.get("/tls")
                assert tls_exc.value.error_category == "tls_error"
                assert tls_exc.value.__cause__ is None
                assert token not in str(tls_exc.value)

                # HTTP 401 is never retried and never leaks response body.
                with pytest.raises(HttpStatusError) as unauth_exc:
                    await client.get("/unauth")
                assert unauth_exc.value.status_code == 401
                assert unauth_exc.value.__cause__ is None
                assert token not in str(unauth_exc.value)

                # Unsafe relative paths rejected on get, post, and HealthChecker.
                for bad_path in ("//evil.example/x", "https://evil.example/x", "/a/../b"):
                    with pytest.raises(ValueError):
                        await client.get(bad_path)
                    with pytest.raises(ValueError):
                        await client.post(bad_path, json={"ok": True})
                    with pytest.raises(ValueError):
                        HealthChecker(client, endpoint=bad_path)

    asyncio.run(_run())
    assert redirect_hits == 1
    assert tls_hits == 1
    assert auth_401_hits == 1
    combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
    assert token not in combined_logs
    assert "evil.example" not in combined_logs


def test_refresher_returning_invalid_object_raises_safe_error() -> None:
    now = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
    expired = CredentialRecord(
        token="expired-tok-invalid-refresh",
        expires_at=now - timedelta(seconds=1),
    )

    async def _run() -> None:
        auth = BearerTokenAuth(
            _MockProvider(expired),
            refresher=_MockRefresher(None),
            clock=lambda: now,
        )
        with pytest.raises(TokenRefreshError) as exc_info:
            await auth.build_headers()
        assert "expired-tok-invalid-refresh" not in str(exc_info.value)

    asyncio.run(_run())


@pytest.mark.parametrize("bad_timeout", ["0", "-1", "0.5", "121", "nan", "inf", "abc"])
def test_config_rejects_invalid_timeouts(
    monkeypatch: pytest.MonkeyPatch, bad_timeout: str
) -> None:
    monkeypatch.setenv("SYNAPSE_REQUEST_TIMEOUT_SEC", bad_timeout)
    with pytest.raises(ConfigError, match="SYNAPSE_REQUEST_TIMEOUT_SEC"):
        load_config(load_env_file=False)


@pytest.mark.parametrize(
    ("env_var", "bad_value"),
    [
        ("SYNAPSE_HTTP_MAX_RETRIES", "-1"),
        ("SYNAPSE_HTTP_MAX_RETRIES", "11"),
        ("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC", "0"),
        ("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC", "31"),
        ("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC", "nan"),
        ("SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC", "0.001"),
        ("SYNAPSE_HTTP_RETRY_JITTER_RATIO", "-0.1"),
        ("SYNAPSE_HTTP_RETRY_JITTER_RATIO", "0.6"),
        ("SYNAPSE_HTTP_RETRY_JITTER_RATIO", "inf"),
    ],
)
def test_config_rejects_invalid_retry_settings(
    monkeypatch: pytest.MonkeyPatch, env_var: str, bad_value: str
) -> None:
    monkeypatch.setenv(env_var, bad_value)
    with pytest.raises(ConfigError, match=env_var):
        load_config(load_env_file=False)


@pytest.mark.parametrize(
    "bad_url",
    [
        "ftp://api.example",
        "https://",
        "https://user:pass@api.example",
        "https://api.example:70000",
    ],
)
def test_config_rejects_invalid_integration_url(
    monkeypatch: pytest.MonkeyPatch, bad_url: str
) -> None:
    monkeypatch.setenv("SYNAPSE_INTEGRATION_HTTP_URL", bad_url)
    with pytest.raises(ConfigError, match="SYNAPSE_INTEGRATION_HTTP_URL"):
        load_config(load_env_file=False)


@pytest.mark.parametrize(
    "bad_endpoint",
    [
        "health",
        "//evil.example/health",
        "https://evil.example/health",
        "/api/../secret",
        "/a\\b",
        "/health\r\nX-Injected: 1",
    ],
)
def test_config_rejects_invalid_health_endpoint(
    monkeypatch: pytest.MonkeyPatch, bad_endpoint: str
) -> None:
    monkeypatch.setenv("SYNAPSE_HEALTH_ENDPOINT", bad_endpoint)
    with pytest.raises(ConfigError, match="SYNAPSE_HEALTH_ENDPOINT"):
        load_config(load_env_file=False)


def test_direct_client_retry_and_auth_config_validation() -> None:
    with pytest.raises(ValueError, match="integration_http_url"):
        SynapseHttpClient(_make_config(base_url="https://user:pass@example.local"))
    with pytest.raises(ValueError, match="integration_http_url"):
        SynapseHttpClient(_make_config(base_url="ftp://example.local"))
    with pytest.raises(ValueError, match="request_timeout_sec"):
        SynapseHttpClient(_make_config(timeout_sec=0.0))
    with pytest.raises(ValueError, match="request_timeout_sec"):
        SynapseHttpClient(_make_config(timeout_sec=float("nan")))

    with pytest.raises(ValueError, match="max_retries"):
        RetryPolicy(max_retries=-1)
    with pytest.raises(ValueError, match="max_retries"):
        RetryPolicy(max_retries=11)

    with pytest.raises(ValueError, match="CredentialProvider"):
        BearerTokenAuth(None)  # type: ignore[arg-type]
    with pytest.raises(ValueError, match="expiry_skew_seconds"):
        BearerTokenAuth(_MockProvider(None), expiry_skew_seconds=-1.0)
    with pytest.raises(ValueError, match="expiry_skew_seconds"):
        BearerTokenAuth(_MockProvider(None), expiry_skew_seconds=float("nan"))

    with pytest.raises(ValueError, match="env_var"):
        EnvCredentialProvider(env_var="   ")
    with pytest.raises(ValueError, match="min_length"):
        EnvCredentialProvider(min_length=0)
    with pytest.raises(ValueError, match="timezone-aware"):
        EnvCredentialProvider(expires_at=datetime(2027, 1, 1))


def test_config_rejects_missing_required_production_and_bad_secret(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", "   ")
    with pytest.raises(ConfigError) as exc_info:
        load_config(load_env_file=False)
    msg = str(exc_info.value)
    assert "SYNAPSE_DEVICE_ID" in msg
    assert "SYNAPSE_INTEGRATION_HTTP_URL is required" in msg
    assert "SYNAPSE_INTEGRATION_WS_URL is required" in msg
    assert "SYNAPSE_AGENT_SECRET" in msg

