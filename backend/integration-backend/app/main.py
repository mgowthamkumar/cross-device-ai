"""FastAPI application factory for Synapse AI Integration Backend (Phases I1–I6).

Exposes versioned HTTP APIs under ``/api/v1``, health endpoints under ``/health``,
and authenticated WebSocket relay at ``/ws/v1/devices/{device_id}``. Does NOT run
destructive schema initialization or Alembic migrations automatically on startup.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.ext.asyncio import AsyncEngine

from app import __version__
from app.api.routes import (
    auth_router,
    devices_router,
    health_router,
    pairings_router,
    sessions_router,
    websocket_router,
)
from app.core.config import Settings, load_settings
from app.core.database import DatabaseManager
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.core.security import SlidingWindowRateLimiter
from app.websocket.connection_manager import ConnectionManager

logger = logging.getLogger("synapse.integration")

APP_PHASE = "I1-I6"


def create_app(
    settings: Settings | None = None,
    *,
    engine: AsyncEngine | None = None,
    configure_app_logging: bool = True,
) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings if settings is not None else load_settings()
    if configure_app_logging:
        configure_logging(resolved_settings)

    db_manager = DatabaseManager(resolved_settings, engine=engine)
    ws_manager = ConnectionManager()
    auth_rate_limiter = SlidingWindowRateLimiter(
        max_requests=resolved_settings.auth_rate_limit_requests,
        window_sec=resolved_settings.auth_rate_limit_window_sec,
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.settings = resolved_settings
        app.state.db = db_manager
        app.state.ws_manager = ws_manager
        app.state.auth_rate_limiter = auth_rate_limiter
        db_manager.initialize()
        logger.info(
            "Starting %s v%s (Phase %s) | env=%s | db=%s",
            resolved_settings.app_name,
            __version__,
            APP_PHASE,
            resolved_settings.environment.value,
            resolved_settings.to_safe_dict()["database_url"],
        )
        try:
            yield
        finally:
            await ws_manager.close_all()
            await db_manager.dispose()
            logger.info("Stopped %s cleanly.", resolved_settings.app_name)

    app = FastAPI(
        title="Synapse AI Integration Backend",
        description=(
            "Central cross-device integration layer coordinating Android mobile, "
            "Windows laptop, and dashboard clients (Member 3, Phases I1–I6)."
        ),
        version=__version__,
        debug=resolved_settings.debug,
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings
    app.state.db = db_manager
    app.state.ws_manager = ws_manager
    app.state.auth_rate_limiter = auth_rate_limiter

    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(resolved_settings.allowed_origins),
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    register_exception_handlers(app)
    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(devices_router)
    app.include_router(pairings_router)
    app.include_router(sessions_router)
    app.include_router(websocket_router)
    return app


def get_app() -> FastAPI:
    """Factory entrypoint for ``uvicorn --factory app.main:get_app``."""
    return create_app()
