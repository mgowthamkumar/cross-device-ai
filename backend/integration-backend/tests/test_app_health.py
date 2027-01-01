"""Tests for FastAPI lifecycle, GET /health, session DI, and exception handling."""

from __future__ import annotations

import asyncio
from datetime import datetime

import httpx
import pytest
from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import DatabaseHealth, DatabaseManager, get_db_session
from app.core.exceptions import AppError
from app.main import create_app
from tests.conftest import make_test_settings


def test_app_startup_shutdown_and_healthy_endpoint(migrated_db_url: str) -> None:
    async def _run() -> None:
        settings = make_test_settings(migrated_db_url)
        app = create_app(settings, configure_app_logging=False)
        async with app.router.lifespan_context(app):
            assert app.state.db.is_initialized is True
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as client:
                resp = await client.get("/health")
                assert resp.status_code == 200
                body = resp.json()
                assert body["status"] == "healthy"
                assert body["application"] == "healthy"
                assert body["database"] == "healthy"
                assert body["service"] == "synapse-integration-test"
                assert body["environment"] == "testing"
                assert body["checks"]["database"]["status"] == "healthy"
                assert body["checks"]["database"]["latency_ms"] >= 0.0
                assert body["checks"]["database"]["error_category"] is None
                datetime.fromisoformat(body["checked_at"])
        assert app.state.db.is_initialized is False

    asyncio.run(_run())


def test_health_reports_503_when_database_not_initialized(test_db_url: str) -> None:
    async def _run() -> None:
        app = create_app(make_test_settings(test_db_url), configure_app_logging=False)
        # Skipping lifespan leaves DatabaseManager uninitialized.
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(
            transport=transport, base_url="http://testserver"
        ) as client:
            resp = await client.get("/health")
            assert resp.status_code == 503
            body = resp.json()
            assert body["status"] == "unhealthy"
            assert body["application"] == "healthy"
            assert body["database"] == "unhealthy"
            assert body["checks"]["database"]["error_category"] == "db_not_initialized"

    asyncio.run(_run())


def test_health_reports_503_when_database_probe_fails(
    test_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def _fake_probe(_self: DatabaseManager) -> DatabaseHealth:
        return DatabaseHealth(
            is_healthy=False,
            latency_ms=4.2,
            error_category="db_unavailable",
        )

    async def _run() -> None:
        app = create_app(make_test_settings(test_db_url), configure_app_logging=False)
        async with app.router.lifespan_context(app):
            monkeypatch.setattr(DatabaseManager, "check_connection", _fake_probe)
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as client:
                resp = await client.get("/health")
                assert resp.status_code == 503
                body = resp.json()
                assert body["status"] == "unhealthy"
                assert body["database"] == "unhealthy"
                assert body["checks"]["database"]["error_category"] == "db_unavailable"

    asyncio.run(_run())


def test_database_session_dependency_lifecycle_and_rollback(
    migrated_db_url: str,
) -> None:
    async def _run() -> None:
        app = create_app(make_test_settings(migrated_db_url), configure_app_logging=False)
        seen_sessions: list[AsyncSession] = []

        @app.get("/_test/session-ok")
        async def _session_ok(session: AsyncSession = Depends(get_db_session)) -> dict[str, int]:
            seen_sessions.append(session)
            result = await session.execute(text("SELECT 1"))
            return {"value": int(result.scalar_one())}

        @app.get("/_test/session-err")
        async def _session_err(session: AsyncSession = Depends(get_db_session)) -> None:
            seen_sessions.append(session)
            await session.execute(text("SELECT 1"))
            raise AppError("boom", error_code="test_err", status_code=409)

        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as client:
                ok_resp = await client.get("/_test/session-ok")
                assert ok_resp.status_code == 200
                assert ok_resp.json() == {"value": 1}

                err_resp = await client.get("/_test/session-err")
                assert err_resp.status_code == 409
                assert err_resp.json() == {
                    "error": {"code": "test_err", "message": "boom"}
                }

        assert len(seen_sessions) == 2

    asyncio.run(_run())


def test_centralized_exception_handlers_hide_internal_details(test_db_url: str) -> None:
    secret_detail = "secret-sql-password-999"

    async def _run() -> None:
        app = create_app(make_test_settings(test_db_url), configure_app_logging=False)

        @app.get("/_test/app-error")
        async def _app_error() -> None:
            raise AppError("Invalid input", error_code="bad_request", status_code=400)

        @app.get("/_test/db-error")
        async def _db_error() -> None:
            raise OperationalError(
                f"SELECT * FROM users WHERE password='{secret_detail}'",
                {},
                Exception(secret_detail),
            )

        @app.get("/_test/unhandled")
        async def _unhandled() -> None:
            raise RuntimeError(f"crash {secret_detail}")

        @app.get("/_test/validate/{item_id}")
        async def _validate(item_id: int) -> dict[str, int]:
            return {"item_id": item_id}

        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app, raise_app_exceptions=False)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as client:
                r_app = await client.get("/_test/app-error")
                assert r_app.status_code == 400
                assert r_app.json()["error"]["code"] == "bad_request"

                r_db = await client.get("/_test/db-error")
                assert r_db.status_code == 503
                assert r_db.json()["error"]["code"] == "database_error"
                assert secret_detail not in r_db.text

                r_un = await client.get("/_test/unhandled")
                assert r_un.status_code == 500
                assert r_un.json()["error"]["code"] == "internal_server_error"
                assert secret_detail not in r_un.text

                r_val = await client.get(f"/_test/validate/{secret_detail}")
                assert r_val.status_code == 422
                assert r_val.json()["error"]["code"] == "validation_error"
                assert secret_detail not in r_val.text

                r_404 = await client.get("/does-not-exist")
                assert r_404.status_code == 404
                assert r_404.json()["error"]["code"] == "http_error"

    asyncio.run(_run())
