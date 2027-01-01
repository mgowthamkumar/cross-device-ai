"""Phase I5 tests for health/live/ready endpoints, device PATCH, and OpenAPI schema."""

from __future__ import annotations

import asyncio

import httpx
import pytest

from app.core.config import ConfigError, Environment, load_settings
from app.core.database import DatabaseHealth, DatabaseManager
from app.main import create_app
from tests.conftest import make_test_settings


def test_health_live_and_ready_endpoints(
    migrated_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def _run() -> None:
        app = create_app(make_test_settings(migrated_db_url), configure_app_logging=False)
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as client:
                r_live = await client.get("/health/live")
                assert r_live.status_code == 200
                assert r_live.json()["status"] == "alive"

                r_ready = await client.get("/health/ready")
                assert r_ready.status_code == 200
                assert r_ready.json()["status"] == "healthy"
                assert r_ready.json()["database"] == "healthy"

                # Simulate DB outage: /health/live stays 200 while /health/ready returns 503.
                async def _down(_self: DatabaseManager) -> DatabaseHealth:
                    return DatabaseHealth(
                        is_healthy=False, latency_ms=2.5, error_category="db_timeout"
                    )

                monkeypatch.setattr(DatabaseManager, "check_connection", _down)
                assert (await client.get("/health/live")).status_code == 200
                r_ready_down = await client.get("/health/ready")
                assert r_ready_down.status_code == 503
                assert r_ready_down.json()["status"] == "unhealthy"
                assert r_ready_down.json()["checks"]["database"]["error_category"] == "db_timeout"

    asyncio.run(_run())


def test_openapi_schema_documents_all_i1_to_i5_routes(migrated_db_url: str) -> None:
    app = create_app(make_test_settings(migrated_db_url), configure_app_logging=False)
    schema = app.openapi()
    paths = set(schema["paths"].keys())
    expected = {
        "/health",
        "/health/live",
        "/health/ready",
        "/api/v1/auth/register",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/auth/logout-all",
        "/api/v1/auth/me",
        "/api/v1/devices",
        "/api/v1/devices/{device_id}",
        "/api/v1/devices/{device_id}/metadata",
        "/api/v1/devices/{device_id}/status",
        "/api/v1/devices/{device_id}/revoke",
        "/api/v1/pairings",
        "/api/v1/pairings/confirm",
        "/api/v1/pairings/{pairing_identifier}",
        "/api/v1/pairings/{pairing_identifier}/cancel",
        "/api/v1/sessions",
        "/api/v1/sessions/current",
        "/api/v1/sessions/{session_id}",
        "/api/v1/sessions/revoke-all",
    }
    assert expected.issubset(paths)
    assert "HTTPBearer" in schema["components"]["securitySchemes"]


def test_production_requires_strong_jwt_secret(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv(
        "SYNAPSE_DATABASE_URL",
        "postgresql+asyncpg://app:Str0ng!DbPass#1@db.internal:5432/synapse",
    )
    monkeypatch.delenv("SYNAPSE_JWT_SECRET_KEY", raising=False)
    with pytest.raises(ConfigError, match="SYNAPSE_JWT_SECRET_KEY"):
        load_settings(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", "short")
    with pytest.raises(ConfigError, match="SYNAPSE_JWT_SECRET_KEY"):
        load_settings(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", "changeme")
    with pytest.raises(ConfigError, match="SYNAPSE_JWT_SECRET_KEY"):
        load_settings(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", "a" * 48)
    settings = load_settings(load_env_file=False)
    assert settings.environment is Environment.PRODUCTION
