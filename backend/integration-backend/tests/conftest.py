"""Shared Pytest fixtures for isolated SQLite-backed tests (Phases I1 + I2)."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import pytest
from alembic import command
from alembic.config import Config as AlembicConfig

from app.core.config import Environment, Settings

PROJECT_ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture(autouse=True)
def _clean_logging():
    yield
    root = logging.getLogger()
    for handler in list(root.handlers):
        root.removeHandler(handler)
        handler.close()


def make_test_settings(database_url: str, **overrides: object) -> Settings:
    """Build isolated testing ``Settings`` without needing real credentials."""
    params: dict[str, Any] = {
        "app_name": "synapse-integration-test",
        "environment": Environment.TESTING,
        "debug": False,
        "database_url": database_url,
        "log_level": "INFO",
        "log_format": "json",
        "health_db_timeout_sec": 1.0,
    }
    params.update(overrides)
    return Settings.model_validate(params)


def make_alembic_config(database_url: str) -> AlembicConfig:
    """Construct an Alembic config pointing at an isolated test database."""
    cfg = AlembicConfig(str(PROJECT_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(PROJECT_ROOT / "migrations"))
    cfg.set_main_option("sqlalchemy.url", database_url)
    return cfg


@pytest.fixture
def test_db_url(tmp_path: Path) -> str:
    """Provide a unique file-backed async SQLite URL per test."""
    db_file = tmp_path / "test_synapse.db"
    return f"sqlite+aiosqlite:///{db_file.as_posix()}"


@pytest.fixture
def migrated_db_url(test_db_url: str) -> str:
    """Apply Alembic ``upgrade head`` to a fresh isolated database."""
    command.upgrade(make_alembic_config(test_db_url), "head")
    return test_db_url
