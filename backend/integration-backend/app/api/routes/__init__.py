"""API route exports (Phases I1–I6)."""

from app.api.routes.auth import router as auth_router
from app.api.routes.devices import router as devices_router
from app.api.routes.health import router as health_router
from app.api.routes.pairings import router as pairings_router
from app.api.routes.sessions import router as sessions_router
from app.api.routes.websocket import router as websocket_router

__all__ = [
    "auth_router",
    "devices_router",
    "health_router",
    "pairings_router",
    "sessions_router",
    "websocket_router",
]
