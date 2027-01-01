"""Tests for environment configuration, secret redaction, and structured logging."""

from __future__ import annotations

import json
import logging
from pathlib import Path

import pytest

from app.core.config import (
    ConfigError,
    Environment,
    REDACTED,
    load_settings,
    redact_database_url,
)
from app.core.logging import configure_logging, redact_sensitive_text

CONFIG_ENV_KEYS = (
    "SYNAPSE_ENV",
    "SYNAPSE_APP_NAME",
    "SYNAPSE_DEBUG",
    "SYNAPSE_HOST",
    "SYNAPSE_PORT",
    "SYNAPSE_DATABASE_URL",
    "SYNAPSE_DB_POOL_SIZE",
    "SYNAPSE_DB_MAX_OVERFLOW",
    "SYNAPSE_DB_POOL_TIMEOUT_SEC",
    "SYNAPSE_DB_POOL_RECYCLE_SEC",
    "SYNAPSE_HEALTH_DB_TIMEOUT_SEC",
    "SYNAPSE_LOG_LEVEL",
    "SYNAPSE_LOG_FORMAT",
    "SYNAPSE_ALLOWED_ORIGINS",
    "SYNAPSE_PAIRING_TTL_SEC",
    "SYNAPSE_ENABLE_DEV_AUTH_HEADER",
    "SYNAPSE_JWT_SECRET_KEY",
    "SYNAPSE_JWT_ALGORITHM",
    "SYNAPSE_JWT_ISSUER",
    "SYNAPSE_JWT_AUDIENCE",
    "SYNAPSE_ACCESS_TOKEN_TTL_SEC",
    "SYNAPSE_REFRESH_TOKEN_TTL_SEC",
    "SYNAPSE_AUTH_RATE_LIMIT_REQUESTS",
    "SYNAPSE_AUTH_RATE_LIMIT_WINDOW_SEC",
    "SYNAPSE_WS_HEARTBEAT_INTERVAL_SEC",
    "SYNAPSE_WS_TIMEOUT_SEC",
    "SYNAPSE_WS_MAX_MESSAGE_BYTES",
    "SYNAPSE_WS_RATE_LIMIT_MESSAGES",
    "SYNAPSE_WS_RATE_LIMIT_WINDOW_SEC",
)


@pytest.fixture(autouse=True)
def _clean_env(monkeypatch: pytest.MonkeyPatch):
    for key in CONFIG_ENV_KEYS:
        monkeypatch.delenv(key, raising=False)


def test_testing_defaults_to_isolated_sqlite(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "testing")
    settings = load_settings(load_env_file=False)
    assert settings.environment is Environment.TESTING
    assert settings.is_testing is True
    assert settings.is_sqlite is True


def test_development_requires_database_url() -> None:
    with pytest.raises(ConfigError, match="SYNAPSE_DATABASE_URL is required"):
        load_settings(load_env_file=False)


def test_production_valid_config_redacts_password(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    secret_pw = "ProdDbStr0ng!Pass#99"
    jwt_secret = "z" * 48
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv(
        "SYNAPSE_DATABASE_URL",
        f"postgresql+asyncpg://synapse_app:{secret_pw}@db.internal:5432/synapse",
    )
    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", jwt_secret)
    monkeypatch.setenv("SYNAPSE_ALLOWED_ORIGINS", "https://app.synapse.example")

    settings = load_settings(load_env_file=False)
    assert settings.is_production is True
    assert settings.log_format == "json"
    assert secret_pw not in repr(settings)
    assert jwt_secret not in repr(settings)
    safe = settings.to_safe_dict()
    assert secret_pw not in json.dumps(safe)
    assert jwt_secret not in json.dumps(safe)
    assert "***" in str(safe["database_url"])


def test_production_rejects_insecure_settings(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv("SYNAPSE_DEBUG", "true")
    monkeypatch.setenv("SYNAPSE_LOG_LEVEL", "DEBUG")
    monkeypatch.setenv("SYNAPSE_DATABASE_URL", "sqlite+aiosqlite:///:memory:")
    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", "z" * 48)
    monkeypatch.setenv("SYNAPSE_ALLOWED_ORIGINS", "*")

    with pytest.raises(ConfigError) as exc_info:
        load_settings(load_env_file=False)
    msg = str(exc_info.value)
    assert "SYNAPSE_DEBUG" in msg or "database_url" in msg


@pytest.mark.parametrize("bad_pw", ["password", "changeme", "<db_password>", "postgres"])
def test_production_rejects_placeholder_db_password_without_leaking(
    monkeypatch: pytest.MonkeyPatch, bad_pw: str
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "production")
    monkeypatch.setenv(
        "SYNAPSE_DATABASE_URL",
        f"postgresql+asyncpg://synapse_app:{bad_pw}@db.internal:5432/synapse",
    )
    monkeypatch.setenv("SYNAPSE_JWT_SECRET_KEY", "x" * 48)
    with pytest.raises(ConfigError) as exc_info:
        load_settings(load_env_file=False)
    assert "placeholder" in str(exc_info.value).lower()


def test_rejects_invalid_env_driver_and_bad_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("SYNAPSE_ENV", "staging")
    with pytest.raises(ConfigError, match="SYNAPSE_ENV"):
        load_settings(load_env_file=False)

    monkeypatch.setenv("SYNAPSE_ENV", "development")
    monkeypatch.setenv("SYNAPSE_DATABASE_URL", "mysql+aiomysql://u:supersecret@host/db")
    with pytest.raises(ConfigError) as exc_info:
        load_settings(load_env_file=False)
    assert "supersecret" not in str(exc_info.value)


def test_loads_env_file_with_process_override(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "SYNAPSE_ENV=testing\nSYNAPSE_APP_NAME=from-file\nSYNAPSE_PORT=9001\n",
        encoding="utf-8",
    )
    monkeypatch.setenv("SYNAPSE_APP_NAME", "from-process")

    settings = load_settings(load_env_file=True, env_file=env_file)
    assert settings.app_name == "from-process"
    assert settings.port == 9001


def test_redact_database_url_and_structured_json_logging(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    db_secret = "MegaDbSecret_777"
    bearer_secret = "jwt.header.payload.sig"
    url = f"postgresql+asyncpg://admin:{db_secret}@db.local:5432/synapse"
    assert db_secret not in redact_database_url(url)

    monkeypatch.setenv("SYNAPSE_ENV", "development")
    monkeypatch.setenv("SYNAPSE_DATABASE_URL", url)
    monkeypatch.setenv("SYNAPSE_LOG_FORMAT", "json")
    settings = load_settings(load_env_file=False)
    configure_logging(settings)

    assert logging.getLogger("sqlalchemy.engine").level == logging.WARNING
    assert logging.getLogger("asyncpg").level == logging.WARNING

    log = logging.getLogger("synapse.integration.test")
    log.info("Connecting url=%s auth=Bearer %s", url, bearer_secret)

    raw_out = capsys.readouterr().out.strip()
    parsed = json.loads(raw_out)
    assert parsed["level"] == "INFO"
    assert parsed["logger"] == "synapse.integration.test"
    assert db_secret not in parsed["message"]
    assert bearer_secret not in parsed["message"]
    assert REDACTED in parsed["message"]

    sanitized = redact_sensitive_text(
        '{"password": "hidden pw", "refresh_token": "rt-999"}',
        (db_secret,),
    )
    assert "hidden pw" not in sanitized
    assert "rt-999" not in sanitized
