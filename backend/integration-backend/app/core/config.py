"""Environment-based configuration for Synapse AI Integration Backend (Phase I1).

Separates development, testing, and production settings using Pydantic v2.
Database credentials are loaded strictly from environment variables and never
hardcoded or echoed in logs/errors.
"""

from __future__ import annotations

import os
import secrets
from enum import Enum
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator
from sqlalchemy.engine import URL, make_url

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_ENV_FILE = PROJECT_ROOT / ".env"

REDACTED = "***REDACTED***"
VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"})
VALID_LOG_FORMATS = frozenset({"json", "text"})
DISALLOWED_PROD_PASSWORDS = frozenset(
    {
        "password",
        "changeme",
        "change-me",
        "postgres",
        "admin",
        "secret",
        "placeholder",
        "your-password-here",
        "<db_password>",
    }
)
DISALLOWED_PROD_JWT_SECRETS = frozenset(
    {
        "changeme",
        "change-me",
        "secret",
        "dev-secret",
        "test-secret",
        "placeholder",
        "your-secret-here",
        "<jwt_secret_key>",
    }
)
TEST_DEFAULT_SQLITE_URL = "sqlite+aiosqlite:///:memory:"


class Environment(str, Enum):
    """Supported deployment environments."""

    DEVELOPMENT = "development"
    TESTING = "testing"
    PRODUCTION = "production"


class ConfigError(ValueError):
    """Raised when integration-backend configuration is missing or invalid."""


def redact_database_url(raw_url: str | None) -> str:
    """Return a database URL string with any embedded password masked."""
    if not raw_url:
        return "<unset>"
    try:
        parsed: URL = make_url(raw_url)
    except Exception:
        return REDACTED
    return parsed.render_as_string(hide_password=True)


def extract_database_secret(raw_url: str | None) -> str | None:
    """Extract password from a database URL solely for log-redaction filters."""
    if not raw_url:
        return None
    try:
        parsed = make_url(raw_url)
    except Exception:
        return None
    return parsed.password


class Settings(BaseModel):
    """Validated application configuration for development, testing, and production."""

    model_config = ConfigDict(frozen=True, extra="forbid")

    app_name: str = Field(default="synapse-integration-backend", min_length=2, max_length=64)
    environment: Environment = Environment.DEVELOPMENT
    debug: bool = False
    host: str = "127.0.0.1"
    port: int = Field(default=8000, ge=1, le=65535)

    database_url: str = Field(repr=False)
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=50)
    db_pool_timeout_sec: float = Field(default=10.0, gt=0.0, le=120.0)
    db_pool_recycle_sec: int = Field(default=1800, ge=60, le=86400)
    health_db_timeout_sec: float = Field(default=2.0, gt=0.1, le=30.0)

    log_level: str = "INFO"
    log_format: str = "json"
    allowed_origins: tuple[str, ...] = ("http://localhost:5173",)

    # Phase I3 pairing TTL (seconds) and isolated dev/test auth header toggle.
    pairing_ttl_sec: int = Field(default=600, ge=60, le=3600)
    allow_dev_auth_header: bool = False

    # Phase I4 JWT / token & rate-limit settings (no hardcoded production secrets).
    jwt_secret_key: str = Field(
        default_factory=lambda: secrets.token_urlsafe(48),
        repr=False,
    )
    jwt_algorithm: str = "HS256"
    jwt_issuer: str = "synapse-integration-backend"
    jwt_audience: str = "synapse-clients"
    access_token_ttl_sec: int = Field(default=900, ge=60, le=3600)
    refresh_token_ttl_sec: int = Field(default=604800, ge=300, le=2592000)
    auth_rate_limit_requests: int = Field(default=20, ge=1, le=1000)
    auth_rate_limit_window_sec: int = Field(default=60, ge=1, le=3600)

    # Phase I6 WebSocket communication settings.
    ws_heartbeat_interval_sec: float = Field(default=30.0, ge=5.0, le=300.0)
    ws_timeout_sec: float = Field(default=90.0, ge=10.0, le=600.0)
    ws_max_message_bytes: int = Field(default=65536, ge=512, le=1048576)
    ws_rate_limit_messages: int = Field(default=30, ge=1, le=1000)
    ws_rate_limit_window_sec: int = Field(default=10, ge=1, le=300)

    @property
    def is_production(self) -> bool:
        return self.environment is Environment.PRODUCTION

    @property
    def is_testing(self) -> bool:
        return self.environment is Environment.TESTING

    @property
    def is_sqlite(self) -> bool:
        return make_url(self.database_url).get_backend_name() == "sqlite"

    @field_validator("log_level")
    @classmethod
    def _validate_log_level(cls, value: str) -> str:
        normalized = value.strip().upper()
        if normalized not in VALID_LOG_LEVELS:
            allowed = ", ".join(sorted(VALID_LOG_LEVELS))
            raise ValueError(f"SYNAPSE_LOG_LEVEL must be one of {allowed}.")
        return normalized

    @field_validator("log_format")
    @classmethod
    def _validate_log_format(cls, value: str) -> str:
        normalized = value.strip().lower()
        if normalized not in VALID_LOG_FORMATS:
            allowed = ", ".join(sorted(VALID_LOG_FORMATS))
            raise ValueError(f"SYNAPSE_LOG_FORMAT must be one of {allowed}.")
        return normalized

    @field_validator("database_url")
    @classmethod
    def _validate_database_url_syntax(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("SYNAPSE_DATABASE_URL must not be empty.")
        try:
            parsed = make_url(stripped)
        except Exception:
            # Never embed raw input because it may contain credentials.
            raise ValueError("SYNAPSE_DATABASE_URL is not a valid SQLAlchemy URL.") from None
        driver = parsed.drivername.lower()
        if driver not in {"postgresql+asyncpg", "sqlite+aiosqlite"}:
            raise ValueError(
                "SYNAPSE_DATABASE_URL must use 'postgresql+asyncpg' or 'sqlite+aiosqlite'."
            )
        if driver == "postgresql+asyncpg" and not parsed.host:
            raise ValueError("PostgreSQL SYNAPSE_DATABASE_URL must include a hostname.")
        if driver == "postgresql+asyncpg" and not parsed.database:
            raise ValueError("PostgreSQL SYNAPSE_DATABASE_URL must include a database name.")
        return stripped

    @model_validator(mode="after")
    def _validate_environment_constraints(self) -> Settings:
        parsed = make_url(self.database_url)
        driver = parsed.drivername.lower()

        if self.is_production:
            if self.debug:
                raise ValueError("SYNAPSE_DEBUG cannot be true in production.")
            if self.log_level == "DEBUG":
                raise ValueError("SYNAPSE_LOG_LEVEL cannot be DEBUG in production.")
            if driver != "postgresql+asyncpg":
                raise ValueError(
                    "Production SYNAPSE_DATABASE_URL must use postgresql+asyncpg."
                )
            if not parsed.password:
                raise ValueError(
                    "Production SYNAPSE_DATABASE_URL must include a database password."
                )
            if parsed.password.strip().lower() in DISALLOWED_PROD_PASSWORDS:
                raise ValueError(
                    "Production SYNAPSE_DATABASE_URL must not use a placeholder password."
                )
            if "*" in self.allowed_origins:
                raise ValueError(
                    "SYNAPSE_ALLOWED_ORIGINS cannot contain wildcard '*' in production."
                )
            if self.allow_dev_auth_header:
                raise ValueError(
                    "SYNAPSE_ENABLE_DEV_AUTH_HEADER cannot be true in production."
                )
            if len(self.jwt_secret_key) < 32:
                raise ValueError(
                    "Production SYNAPSE_JWT_SECRET_KEY must be at least 32 characters."
                )
            if self.jwt_secret_key.strip().lower() in DISALLOWED_PROD_JWT_SECRETS:
                raise ValueError(
                    "Production SYNAPSE_JWT_SECRET_KEY must not use a placeholder value."
                )
        if self.jwt_algorithm != "HS256":
            raise ValueError("SYNAPSE_JWT_ALGORITHM must be 'HS256'.")
        if self.refresh_token_ttl_sec <= self.access_token_ttl_sec:
            raise ValueError(
                "SYNAPSE_REFRESH_TOKEN_TTL_SEC must exceed SYNAPSE_ACCESS_TOKEN_TTL_SEC."
            )
        return self

    def to_safe_dict(self) -> dict[str, Any]:
        """Return a log-safe dictionary with database credentials redacted."""
        return {
            "app_name": self.app_name,
            "environment": self.environment.value,
            "debug": self.debug,
            "host": self.host,
            "port": self.port,
            "database_url": redact_database_url(self.database_url),
            "db_pool_size": self.db_pool_size,
            "db_max_overflow": self.db_max_overflow,
            "db_pool_timeout_sec": self.db_pool_timeout_sec,
            "db_pool_recycle_sec": self.db_pool_recycle_sec,
            "health_db_timeout_sec": self.health_db_timeout_sec,
            "log_level": self.log_level,
            "log_format": self.log_format,
            "allowed_origins": list(self.allowed_origins),
            "pairing_ttl_sec": self.pairing_ttl_sec,
            "allow_dev_auth_header": self.allow_dev_auth_header,
            "jwt_secret_key": REDACTED,
            "jwt_algorithm": self.jwt_algorithm,
            "jwt_issuer": self.jwt_issuer,
            "jwt_audience": self.jwt_audience,
            "access_token_ttl_sec": self.access_token_ttl_sec,
            "refresh_token_ttl_sec": self.refresh_token_ttl_sec,
            "auth_rate_limit_requests": self.auth_rate_limit_requests,
            "auth_rate_limit_window_sec": self.auth_rate_limit_window_sec,
            "ws_heartbeat_interval_sec": self.ws_heartbeat_interval_sec,
            "ws_timeout_sec": self.ws_timeout_sec,
            "ws_max_message_bytes": self.ws_max_message_bytes,
            "ws_rate_limit_messages": self.ws_rate_limit_messages,
            "ws_rate_limit_window_sec": self.ws_rate_limit_window_sec,
        }


def _parse_int(raw: str | None, default: int, name: str) -> int:
    if raw is None or raw.strip() == "":
        return default
    try:
        return int(raw.strip())
    except ValueError:
        raise ConfigError(f"{name} must be an integer.") from None


def _parse_float(raw: str | None, default: float, name: str) -> float:
    if raw is None or raw.strip() == "":
        return default
    try:
        return float(raw.strip())
    except ValueError:
        raise ConfigError(f"{name} must be a number.") from None


def _parse_bool(raw: str | None, default: bool, name: str) -> bool:
    if raw is None or raw.strip() == "":
        return default
    normalized = raw.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    raise ConfigError(f"{name} must be a boolean (true/false/1/0).")


def _parse_origins(raw: str | None) -> tuple[str, ...]:
    if raw is None or not raw.strip():
        return ("http://localhost:5173",)
    items = tuple(item.strip() for item in raw.split(",") if item.strip())
    return items or ("http://localhost:5173",)


def _format_validation_error(exc: ValidationError) -> str:
    """Format Pydantic validation errors without leaking raw secret input values."""
    messages: list[str] = []
    for err in exc.errors():
        loc = ".".join(str(part) for part in err.get("loc", ()))
        msg = err.get("msg", "Invalid configuration value.")
        messages.append(f"  - {loc or 'config'}: {msg}")
    return "Invalid integration-backend configuration:\n" + "\n".join(messages)


def load_settings(
    *,
    load_env_file: bool = True,
    env_file: Path | None = None,
) -> Settings:
    """Load and validate ``Settings`` from environment variables."""
    target_env = env_file if env_file is not None else DEFAULT_ENV_FILE
    if load_env_file and target_env.is_file():
        load_dotenv(dotenv_path=target_env, override=False)

    raw_env = (os.getenv("SYNAPSE_ENV") or Environment.DEVELOPMENT.value).strip().lower()
    try:
        environment = Environment(raw_env)
    except ValueError:
        allowed = ", ".join(item.value for item in Environment)
        raise ConfigError(
            f"SYNAPSE_ENV must be one of {allowed}, got {raw_env!r}."
        ) from None

    raw_db_url = (os.getenv("SYNAPSE_DATABASE_URL") or "").strip()
    if not raw_db_url:
        if environment is Environment.TESTING:
            raw_db_url = TEST_DEFAULT_SQLITE_URL
        else:
            raise ConfigError(
                "SYNAPSE_DATABASE_URL is required outside the testing environment."
            )

    raw_log_format = (
        (os.getenv("SYNAPSE_LOG_FORMAT") or "").strip()
        or ("json" if environment is Environment.PRODUCTION else "text")
    )
    raw_log_level = (os.getenv("SYNAPSE_LOG_LEVEL") or "").strip() or "INFO"
    raw_app_name = (os.getenv("SYNAPSE_APP_NAME") or "").strip() or "synapse-integration-backend"
    raw_host = (os.getenv("SYNAPSE_HOST") or "").strip() or "127.0.0.1"
    raw_jwt_secret = (os.getenv("SYNAPSE_JWT_SECRET_KEY") or "").strip()
    if not raw_jwt_secret:
        if environment is Environment.PRODUCTION:
            raise ConfigError("SYNAPSE_JWT_SECRET_KEY is required in production.")
        raw_jwt_secret = secrets.token_urlsafe(48)

    try:
        return Settings(
            app_name=raw_app_name,
            environment=environment,
            debug=_parse_bool(os.getenv("SYNAPSE_DEBUG"), False, "SYNAPSE_DEBUG"),
            host=raw_host,
            port=_parse_int(os.getenv("SYNAPSE_PORT"), 8000, "SYNAPSE_PORT"),
            database_url=raw_db_url,
            db_pool_size=_parse_int(os.getenv("SYNAPSE_DB_POOL_SIZE"), 5, "SYNAPSE_DB_POOL_SIZE"),
            db_max_overflow=_parse_int(
                os.getenv("SYNAPSE_DB_MAX_OVERFLOW"), 10, "SYNAPSE_DB_MAX_OVERFLOW"
            ),
            db_pool_timeout_sec=_parse_float(
                os.getenv("SYNAPSE_DB_POOL_TIMEOUT_SEC"),
                10.0,
                "SYNAPSE_DB_POOL_TIMEOUT_SEC",
            ),
            db_pool_recycle_sec=_parse_int(
                os.getenv("SYNAPSE_DB_POOL_RECYCLE_SEC"),
                1800,
                "SYNAPSE_DB_POOL_RECYCLE_SEC",
            ),
            health_db_timeout_sec=_parse_float(
                os.getenv("SYNAPSE_HEALTH_DB_TIMEOUT_SEC"),
                2.0,
                "SYNAPSE_HEALTH_DB_TIMEOUT_SEC",
            ),
            log_level=raw_log_level,
            log_format=raw_log_format,
            allowed_origins=_parse_origins(os.getenv("SYNAPSE_ALLOWED_ORIGINS")),
            pairing_ttl_sec=_parse_int(
                os.getenv("SYNAPSE_PAIRING_TTL_SEC"), 600, "SYNAPSE_PAIRING_TTL_SEC"
            ),
            allow_dev_auth_header=_parse_bool(
                os.getenv("SYNAPSE_ENABLE_DEV_AUTH_HEADER"),
                False,
                "SYNAPSE_ENABLE_DEV_AUTH_HEADER",
            ),
            jwt_secret_key=raw_jwt_secret,
            jwt_algorithm=(os.getenv("SYNAPSE_JWT_ALGORITHM") or "").strip() or "HS256",
            jwt_issuer=(os.getenv("SYNAPSE_JWT_ISSUER") or "").strip()
            or "synapse-integration-backend",
            jwt_audience=(os.getenv("SYNAPSE_JWT_AUDIENCE") or "").strip()
            or "synapse-clients",
            access_token_ttl_sec=_parse_int(
                os.getenv("SYNAPSE_ACCESS_TOKEN_TTL_SEC"),
                900,
                "SYNAPSE_ACCESS_TOKEN_TTL_SEC",
            ),
            refresh_token_ttl_sec=_parse_int(
                os.getenv("SYNAPSE_REFRESH_TOKEN_TTL_SEC"),
                604800,
                "SYNAPSE_REFRESH_TOKEN_TTL_SEC",
            ),
            auth_rate_limit_requests=_parse_int(
                os.getenv("SYNAPSE_AUTH_RATE_LIMIT_REQUESTS"),
                20,
                "SYNAPSE_AUTH_RATE_LIMIT_REQUESTS",
            ),
            auth_rate_limit_window_sec=_parse_int(
                os.getenv("SYNAPSE_AUTH_RATE_LIMIT_WINDOW_SEC"),
                60,
                "SYNAPSE_AUTH_RATE_LIMIT_WINDOW_SEC",
            ),
            ws_heartbeat_interval_sec=_parse_float(
                os.getenv("SYNAPSE_WS_HEARTBEAT_INTERVAL_SEC"),
                30.0,
                "SYNAPSE_WS_HEARTBEAT_INTERVAL_SEC",
            ),
            ws_timeout_sec=_parse_float(
                os.getenv("SYNAPSE_WS_TIMEOUT_SEC"), 90.0, "SYNAPSE_WS_TIMEOUT_SEC"
            ),
            ws_max_message_bytes=_parse_int(
                os.getenv("SYNAPSE_WS_MAX_MESSAGE_BYTES"),
                65536,
                "SYNAPSE_WS_MAX_MESSAGE_BYTES",
            ),
            ws_rate_limit_messages=_parse_int(
                os.getenv("SYNAPSE_WS_RATE_LIMIT_MESSAGES"),
                30,
                "SYNAPSE_WS_RATE_LIMIT_MESSAGES",
            ),
            ws_rate_limit_window_sec=_parse_int(
                os.getenv("SYNAPSE_WS_RATE_LIMIT_WINDOW_SEC"),
                10,
                "SYNAPSE_WS_RATE_LIMIT_WINDOW_SEC",
            ),
        )
    except ValidationError as exc:
        raise ConfigError(_format_validation_error(exc)) from None
