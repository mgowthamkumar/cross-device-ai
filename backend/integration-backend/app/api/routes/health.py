"""Health, liveness, and readiness API routes (Phases I1 & I5)."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, ConfigDict

from app import __version__
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.schemas.health import DatabaseCheckDetail, HealthChecks, HealthResponse

router = APIRouter(tags=["health"])


class LivenessResponse(BaseModel):
    """Process liveness response (does not touch external dependencies)."""

    model_config = ConfigDict(frozen=True)

    status: str
    service: str
    version: str
    checked_at: datetime


async def _build_readiness(request: Request, response: Response) -> HealthResponse:
    settings: Settings = request.app.state.settings
    db_manager: DatabaseManager = request.app.state.db
    db_health = await db_manager.check_connection()

    db_status = "healthy" if db_health.is_healthy else "unhealthy"
    if not db_health.is_healthy:
        response.status_code = 503

    return HealthResponse(
        status=db_status,
        application="healthy",
        database=db_status,
        service=settings.app_name,
        version=__version__,
        environment=settings.environment.value,
        checked_at=datetime.now(timezone.utc),
        checks=HealthChecks(
            database=DatabaseCheckDetail(
                status=db_status,
                latency_ms=round(db_health.latency_ms, 2),
                error_category=db_health.error_category,
            )
        ),
    )


@router.get("/health", response_model=HealthResponse)
async def get_health(request: Request, response: Response) -> HealthResponse:
    """Report application availability, live database connectivity, and overall health."""
    return await _build_readiness(request, response)


@router.get("/health/live", response_model=LivenessResponse)
async def get_liveness(request: Request) -> LivenessResponse:
    """Report whether the FastAPI application process is alive and responsive."""
    settings: Settings = request.app.state.settings
    return LivenessResponse(
        status="alive",
        service=settings.app_name,
        version=__version__,
        checked_at=datetime.now(timezone.utc),
    )


@router.get("/health/ready", response_model=HealthResponse)
async def get_readiness(request: Request, response: Response) -> HealthResponse:
    """Report readiness after verifying critical dependencies (database connectivity)."""
    return await _build_readiness(request, response)
