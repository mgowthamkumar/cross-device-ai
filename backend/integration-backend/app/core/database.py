"""Async SQLAlchemy 2.x database engine, session management, and health probe.

Uses PostgreSQL (`postgresql+asyncpg`) in production and supports isolated
SQLite (`sqlite+aiosqlite`) databases for tests with foreign-key enforcement.
Never logs database URLs, credentials, or SQL bind parameters, and never runs
destructive schema operations on application startup.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass
from typing import Any

from fastapi import Request
from sqlalchemy import event, text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, redact_database_url

logger = logging.getLogger("synapse.integration.database")


@dataclass(frozen=True, slots=True)
class DatabaseHealth:
    """Result of an actual database connectivity check."""

    is_healthy: bool
    latency_ms: float
    error_category: str | None = None


def _enable_sqlite_foreign_keys(engine: AsyncEngine) -> None:
    """Ensure SQLite enforces foreign-key constraints just like PostgreSQL."""

    @event.listens_for(engine.sync_engine, "connect")
    def _set_sqlite_pragma(dbapi_connection: Any, _connection_record: Any) -> None:
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
        finally:
            cursor.close()


def build_async_engine(settings: Settings) -> AsyncEngine:
    """Construct an async SQLAlchemy engine without echoing SQL or credentials."""
    if settings.is_sqlite:
        kwargs: dict[str, Any] = {
            "echo": False,
            "future": True,
        }
        if settings.database_url.endswith(":memory:"):
            kwargs["poolclass"] = StaticPool
            kwargs["connect_args"] = {"check_same_thread": False}
        engine = create_async_engine(settings.database_url, **kwargs)
        _enable_sqlite_foreign_keys(engine)
        return engine

    return create_async_engine(
        settings.database_url,
        echo=False,
        future=True,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout_sec,
        pool_recycle=settings.db_pool_recycle_sec,
    )


class DatabaseManager:
    """Owns the async engine and session factory for the application lifespan."""

    def __init__(self, settings: Settings, *, engine: AsyncEngine | None = None) -> None:
        self._settings = settings
        self._engine: AsyncEngine | None = engine
        self._session_factory: async_sessionmaker[AsyncSession] | None = (
            async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
            if engine is not None
            else None
        )

    @property
    def engine(self) -> AsyncEngine:
        if self._engine is None:
            raise RuntimeError("DatabaseManager is not initialized.")
        return self._engine

    @property
    def session_factory(self) -> async_sessionmaker[AsyncSession]:
        if self._session_factory is None:
            raise RuntimeError("DatabaseManager is not initialized.")
        return self._session_factory

    @property
    def is_initialized(self) -> bool:
        return self._engine is not None and self._session_factory is not None

    def initialize(self) -> None:
        """Create the engine and sessionmaker if not already initialized."""
        if self._engine is None:
            self._engine = build_async_engine(self._settings)
        if self._session_factory is None:
            self._session_factory = async_sessionmaker(
                self._engine,
                class_=AsyncSession,
                expire_on_commit=False,
            )
        logger.info(
            "Database manager initialized | target=%s | env=%s",
            redact_database_url(self._settings.database_url),
            self._settings.environment.value,
        )

    async def dispose(self) -> None:
        """Close pooled connections cleanly and idempotently."""
        engine = self._engine
        self._engine = None
        self._session_factory = None
        if engine is not None:
            await engine.dispose()
            logger.info("Database engine disposed.")

    async def check_connection(self) -> DatabaseHealth:
        """Execute a live ``SELECT 1`` probe bounded by ``health_db_timeout_sec``."""
        started = time.monotonic()
        if not self.is_initialized:
            return DatabaseHealth(
                is_healthy=False,
                latency_ms=0.0,
                error_category="db_not_initialized",
            )

        async def _probe() -> None:
            async with self.engine.connect() as conn:
                await conn.execute(text("SELECT 1"))

        try:
            await asyncio.wait_for(_probe(), timeout=self._settings.health_db_timeout_sec)
        except TimeoutError:
            elapsed_ms = (time.monotonic() - started) * 1000.0
            logger.warning("Database health probe timed out | elapsed=%.1f ms", elapsed_ms)
            return DatabaseHealth(
                is_healthy=False,
                latency_ms=elapsed_ms,
                error_category="db_timeout",
            )
        except Exception as exc:
            elapsed_ms = (time.monotonic() - started) * 1000.0
            logger.warning(
                "Database health probe failed | type=%s | elapsed=%.1f ms",
                type(exc).__name__,
                elapsed_ms,
            )
            return DatabaseHealth(
                is_healthy=False,
                latency_ms=elapsed_ms,
                error_category="db_unavailable",
            )

        elapsed_ms = (time.monotonic() - started) * 1000.0
        return DatabaseHealth(is_healthy=True, latency_ms=elapsed_ms)


async def get_db_session(request: Request) -> AsyncIterator[AsyncSession]:
    """FastAPI dependency yielding a scoped ``AsyncSession`` with safe rollback."""
    db_manager: DatabaseManager = request.app.state.db
    async with db_manager.session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise
