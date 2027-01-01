"""Pydantic v2 response schemas for the Health API (Phase I1)."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class DatabaseCheckDetail(BaseModel):
    """Structured database connectivity check detail."""

    model_config = ConfigDict(frozen=True)

    status: Literal["healthy", "unhealthy"]
    latency_ms: float
    error_category: str | None = None


class HealthChecks(BaseModel):
    """Sub-check details returned by ``GET /health``."""

    model_config = ConfigDict(frozen=True)

    database: DatabaseCheckDetail


class HealthResponse(BaseModel):
    """Stable JSON response schema for ``GET /health`` (proposed contract)."""

    model_config = ConfigDict(frozen=True)

    status: Literal["healthy", "unhealthy"]
    application: Literal["healthy"]
    database: Literal["healthy", "unhealthy"]
    service: str
    version: str
    environment: str
    checked_at: datetime
    checks: HealthChecks
