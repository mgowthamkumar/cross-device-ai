"""Unit tests for Phase L2.5 credential and authentication preparation."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone

import httpx
import pytest

from agent.communication import HttpStatusError, RetryPolicy, SynapseHttpClient
from agent.config import AgentConfig, REDACTED
from agent.security import (
    AuthenticationError,
    BearerTokenAuth,
    CredentialError,
    CredentialRecord,
    EnvCredentialProvider,
    ExpiredCredentialError,
    MissingCredentialError,
    TokenRefreshError,
    ensure_no_token_in_query,
    redact_headers,
)


def _make_config() -> AgentConfig:
    return AgentConfig(
        agent_name="test-laptop-agent",
        environment="development",
        device_id="win-test-01",
        integration_http_url="https://integration.example.local",
        integration_ws_url="wss://integration.example.local/ws/laptop",
        request_timeout_sec=5.0,
    )


class MockCredentialProvider:
    def __init__(
        self,
        credential: CredentialRecord | None = None,
        *,
        error: Exception | None = None,
    ) -> None:
        self._credential = credential
        self._error = error
        self.cleared = False

    async def get_credential(self) -> CredentialRecord | None:
        if self._error is not None:
            raise self._error
        return self._credential

    async def clear(self) -> None:
        self._credential = None
        self.cleared = True


class MockTokenRefresher:
    def __init__(
        self,
        next_credential: CredentialRecord | None = None,
        *,
        error: Exception | None = None,
    ) -> None:
        self._next_credential = next_credential
        self._error = error
        self.calls = 0

    async def refresh(self, _expired: CredentialRecord) -> CredentialRecord:
        self.calls += 1
        if self._error is not None:
            raise self._error
        assert self._next_credential is not None
        return self._next_credential


def test_missing_credentials_required_vs_optional() -> None:
    async def _run() -> None:
        provider = MockCredentialProvider(None)
        required_auth = BearerTokenAuth(provider, required=True)
        with pytest.raises(MissingCredentialError) as exc_info:
            await required_auth.build_headers()
        assert exc_info.value.error_category == "missing_credential"

        optional_auth = BearerTokenAuth(provider, required=False)
        assert await optional_auth.build_headers() == {}

    asyncio.run(_run())


def test_env_credential_provider_valid_missing_and_placeholder(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delenv("SYNAPSE_AGENT_SECRET", raising=False)
    dev_provider = EnvCredentialProvider()
    assert asyncio.run(dev_provider.get_credential()) is None

    secret = "valid-dev-token-12345"
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", secret)
    cred = asyncio.run(dev_provider.get_credential())
    assert cred is not None
    assert cred.token == secret
    assert cred.source == "env:SYNAPSE_AGENT_SECRET"
    assert secret not in repr(cred)
    assert cred.to_safe_dict()["token"] == REDACTED
    assert secret not in str(cred.to_safe_dict())

    prod_provider = EnvCredentialProvider(is_production=True)
    monkeypatch.setenv("SYNAPSE_AGENT_SECRET", "changeme")
    with pytest.raises(CredentialError) as exc_info:
        asyncio.run(prod_provider.get_credential())
    assert "changeme" not in str(exc_info.value)


def test_expired_credentials_and_refresh_flow() -> None:
    now = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
    expired = CredentialRecord(
        token="expired-tok-abc",
        expires_at=now - timedelta(seconds=5),
        source="mock",
    )
    fresh = CredentialRecord(
        token="fresh-tok-xyz",
        expires_at=now + timedelta(minutes=15),
        source="mock-refresh",
    )

    async def _run() -> None:
        # No refresher -> explicit ExpiredCredentialError without token leak.
        auth_no_refresh = BearerTokenAuth(
            MockCredentialProvider(expired), clock=lambda: now
        )
        with pytest.raises(ExpiredCredentialError) as exc_info:
            await auth_no_refresh.build_headers()
        assert "expired-tok-abc" not in str(exc_info.value)

        # Working refresher -> returns refreshed Bearer header.
        refresher = MockTokenRefresher(fresh)
        auth_with_refresh = BearerTokenAuth(
            MockCredentialProvider(expired),
            refresher=refresher,
            clock=lambda: now,
        )
        headers = await auth_with_refresh.build_headers()
        assert refresher.calls == 1
        assert headers == {"Authorization": "Bearer fresh-tok-xyz"}

        # Failing refresher -> TokenRefreshError without chaining secret text.
        bad_refresher = MockTokenRefresher(
            error=RuntimeError("refresh failed for expired-tok-abc")
        )
        auth_bad_refresh = BearerTokenAuth(
            MockCredentialProvider(expired),
            refresher=bad_refresher,
            clock=lambda: now,
        )
        with pytest.raises(TokenRefreshError) as refresh_exc:
            await auth_bad_refresh.build_headers()
        assert refresh_exc.value.__cause__ is None
        assert "expired-tok-abc" not in str(refresh_exc.value)

    asyncio.run(_run())


def test_bearer_header_construction_and_token_validation() -> None:
    with pytest.raises(CredentialError):
        CredentialRecord(token="bad token with spaces")
    with pytest.raises(CredentialError):
        CredentialRecord(token="bad\r\ninjected")
    with pytest.raises(CredentialError):
        CredentialRecord(token="naive-time-tok", expires_at=datetime(2027, 1, 1))

    async def _run() -> None:
        provider = MockCredentialProvider(
            CredentialRecord(token="good-bearer-token-99", source="mock")
        )
        auth = BearerTokenAuth(provider)
        assert await auth.build_headers() == {
            "Authorization": "Bearer good-bearer-token-99"
        }

        non_bearer = MockCredentialProvider(
            CredentialRecord(
                token="basic-secret-99", token_type="Basic", source="mock"
            )
        )
        with pytest.raises(AuthenticationError) as exc_info:
            await BearerTokenAuth(non_bearer).build_headers()
        assert exc_info.value.error_category == "unsupported_token_type"
        assert "basic-secret-99" not in str(exc_info.value)

    asyncio.run(_run())


def test_blocks_tokens_in_query_parameters_when_auth_enabled() -> None:
    with pytest.raises(AuthenticationError) as exc_info:
        ensure_no_token_in_query("/api/data?access_token=leak-123")
    assert exc_info.value.error_category == "token_in_query"
    assert "leak-123" not in str(exc_info.value)

    transport_called = False

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal transport_called
        transport_called = True
        return httpx.Response(200)

    async def _run() -> None:
        provider = MockCredentialProvider(
            CredentialRecord(token="bearer-tok-555", source="mock")
        )
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            auth_strategy=BearerTokenAuth(provider),
        ) as client:
            with pytest.raises(AuthenticationError):
                await client.get("/events?token=url-leak-111")
            with pytest.raises(AuthenticationError):
                await client.get("/events", params={"api_key": "param-leak-222"})
        assert provider.cleared is True

    asyncio.run(_run())
    assert transport_called is False


def test_redact_headers_and_logs_never_leak_credentials(
    caplog: pytest.LogCaptureFixture,
) -> None:
    secret_tok = "ultra-secret-bearer-token-777"
    redacted = redact_headers(
        {
            "Authorization": f"Bearer {secret_tok}",
            "X-API-Key": "api-secret-111",
            "Cookie": "sid=cookie-secret-222",
            "Accept": "application/json",
        }
    )
    assert redacted["Authorization"] == REDACTED
    assert redacted["X-API-Key"] == REDACTED
    assert redacted["Cookie"] == REDACTED
    assert redacted["Accept"] == "application/json"

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["authorization"] == f"Bearer {secret_tok}"
        return httpx.Response(200, json={"ok": True})

    async def _run() -> None:
        provider = MockCredentialProvider(
            CredentialRecord(token=secret_tok, source="mock")
        )
        with caplog.at_level(logging.DEBUG, logger="synapse.laptop_agent.http"):
            async with SynapseHttpClient(
                _make_config(),
                transport=httpx.MockTransport(handler),
                auth_strategy=BearerTokenAuth(provider),
            ) as client:
                resp = await client.get("/secure-resource")
                assert resp.status_code == 200

    asyncio.run(_run())
    combined = "\n".join(rec.getMessage() for rec in caplog.records)
    assert secret_tok not in combined
    assert "authorization" not in combined.lower()


def test_auth_failure_does_not_hit_network_and_is_distinct_from_http_errors() -> None:
    transport_called = False
    secret_exc = "internal-vault-secret-999"

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal transport_called
        transport_called = True
        return httpx.Response(200)

    async def _run() -> None:
        provider = MockCredentialProvider(error=RuntimeError(f"boom {secret_exc}"))
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            auth_strategy=BearerTokenAuth(provider),
            retry_policy=RetryPolicy(max_retries=3, initial_delay_sec=0.1, max_delay_sec=1.0),
        ) as client:
            with pytest.raises(AuthenticationError) as exc_info:
                await client.get("/protected")
            assert exc_info.value.error_category == "credential_retrieval_failed"
            assert exc_info.value.__cause__ is None
            assert secret_exc not in str(exc_info.value)

    asyncio.run(_run())
    assert transport_called is False


def test_http_client_without_auth_and_retry_with_auth_and_tls() -> None:
    seen_headers: list[str | None] = []
    attempts = 0

    async def fake_sleep(_delay: float) -> None:
        return None

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        seen_headers.append(request.headers.get("authorization"))
        if attempts == 1:
            return httpx.Response(503)
        if attempts == 2:
            return httpx.Response(200, json={"ok": True})
        return httpx.Response(401)

    async def _run() -> None:
        # Without auth configured -> no Authorization header attached.
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(
                lambda r: (seen_headers.append(r.headers.get("authorization")), httpx.Response(200))[1]
            ),
        ) as plain_client:
            assert (await plain_client.get("/public")).status_code == 200
        assert seen_headers == [None]
        seen_headers.clear()

        # With auth + retry enabled -> 503 retries cleanly, 401 never retries.
        secret = "retry-auth-token-444"
        provider = MockCredentialProvider(CredentialRecord(token=secret, source="mock"))
        async with SynapseHttpClient(
            _make_config(),
            transport=httpx.MockTransport(handler),
            auth_strategy=BearerTokenAuth(provider),
            retry_policy=RetryPolicy(
                max_retries=2, initial_delay_sec=0.1, max_delay_sec=1.0, jitter_ratio=0.0
            ),
            sleep_fn=fake_sleep,
        ) as auth_client:
            assert (await auth_client.get("/data")).status_code == 200
            assert attempts == 2
            assert seen_headers == [f"Bearer {secret}", f"Bearer {secret}"]

            with pytest.raises(HttpStatusError) as exc_info:
                await auth_client.get("/data")
            assert exc_info.value.status_code == 401
            assert attempts == 3  # 401 was NOT retried.

        # TLS verification remains strictly enforced.
        with pytest.raises(TypeError):
            SynapseHttpClient(
                _make_config(),
                auth_strategy=BearerTokenAuth(provider),
                verify=False,  # type: ignore[call-arg]
            )

    asyncio.run(_run())
