"""Validated environment configuration for the Synapse AI Windows Laptop Agent."""

from __future__ import annotations

import math
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - optional before dependencies are installed
    load_dotenv = None

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_ENV_FILE = PACKAGE_ROOT / ".env"

VALID_ENVIRONMENTS = frozenset({"development", "production"})
VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"})
IDENTIFIER_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
INVALID_FILENAME_CHARS = set('<>:"/\\|?*')
WINDOWS_RESERVED_STEMS = frozenset(
    {
        "CON",
        "PRN",
        "AUX",
        "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
    }
)
DISALLOWED_PROD_SECRETS = frozenset(
    {
        "changeme",
        "change-me",
        "placeholder",
        "dev-secret",
        "example-secret",
        "your-secret-here",
        "secret123",
    }
)

PLACEHOLDER_DEVICE_ID = "win-laptop-placeholder"
DEFAULT_LOG_FILENAME = "synapse-laptop-agent.log"
DEFAULT_LOG_MAX_BYTES = 5 * 1024 * 1024  # 5 MiB
DEFAULT_LOG_BACKUP_COUNT = 5

REDACTED = "***REDACTED***"


class ConfigError(ValueError):
    """Raised when agent configuration is missing required values or invalid."""


@dataclass(frozen=True, slots=True)
class AgentConfig:
    """Typed, validated runtime configuration for the laptop agent."""

    agent_name: str = "synapse-laptop-agent"
    environment: str = "development"
    device_id: str = PLACEHOLDER_DEVICE_ID
    integration_http_url: str = "http://localhost:8000"
    integration_ws_url: str = "ws://localhost:8000/ws/laptop"
    # Optional until the integration backend publishes its agreed health contract.
    health_endpoint: str | None = None
    heartbeat_interval_sec: int = 30
    request_timeout_sec: float = 10.0
    # Retry defaults preserve Phase L2.2 no-retry behavior unless explicitly enabled.
    http_max_retries: int = 0
    http_retry_initial_delay_sec: float = 0.5
    http_retry_max_delay_sec: float = 8.0
    http_retry_jitter_ratio: float = 0.2
    log_level: str = "INFO"
    log_dir: Path = PACKAGE_ROOT / "logs"
    log_filename: str = DEFAULT_LOG_FILENAME
    log_max_bytes: int = DEFAULT_LOG_MAX_BYTES
    log_backup_count: int = DEFAULT_LOG_BACKUP_COUNT
    log_to_console: bool = True
    env_file_loaded: bool = False
    # Reserved for future authentication phases; never printed or logged in L1.3.
    agent_secret: str | None = field(default=None, repr=False)

    @property
    def is_production(self) -> bool:
        """Return True when running in the production environment."""
        return self.environment == "production"

    @property
    def log_file_path(self) -> Path:
        """Full path to the rotating agent log file."""
        return self.log_dir / self.log_filename

    def to_safe_dict(self) -> dict[str, object]:
        """Return a log-safe dictionary representation with secrets masked."""
        return {
            "agent_name": self.agent_name,
            "environment": self.environment,
            "device_id": self.device_id,
            "integration_http_url": _strip_url_query(self.integration_http_url),
            "integration_ws_url": _strip_url_query(self.integration_ws_url),
            "health_endpoint": self.health_endpoint,
            "heartbeat_interval_sec": self.heartbeat_interval_sec,
            "request_timeout_sec": self.request_timeout_sec,
            "http_max_retries": self.http_max_retries,
            "http_retry_initial_delay_sec": self.http_retry_initial_delay_sec,
            "http_retry_max_delay_sec": self.http_retry_max_delay_sec,
            "http_retry_jitter_ratio": self.http_retry_jitter_ratio,
            "log_level": self.log_level,
            "log_file_path": str(self.log_file_path),
            "log_max_bytes": self.log_max_bytes,
            "log_backup_count": self.log_backup_count,
            "log_to_console": self.log_to_console,
            "env_file_loaded": self.env_file_loaded,
            "agent_secret": REDACTED if self.agent_secret else None,
        }


def _strip_url_query(url: str) -> str:
    parsed = urlparse(url)
    if not parsed.scheme or not parsed.netloc:
        return url
    return parsed._replace(query="", fragment="").geturl()


def _parse_int_in_range(
    raw_value: str | None,
    *,
    default: int,
    name: str,
    minimum: int,
    maximum: int,
    errors: list[str],
) -> int:
    if raw_value is None or raw_value.strip() == "":
        return default
    try:
        value = int(raw_value.strip())
    except ValueError:
        errors.append(f"{name} must be an integer, got {raw_value!r}.")
        return default
    if value < minimum or value > maximum:
        errors.append(
            f"{name} must be between {minimum} and {maximum}, got {value}."
        )
        return default
    return value


def _parse_float_in_range(
    raw_value: str | None,
    *,
    default: float,
    name: str,
    minimum: float,
    maximum: float,
    errors: list[str],
) -> float:
    if raw_value is None or raw_value.strip() == "":
        return default
    try:
        value = float(raw_value.strip())
    except ValueError:
        errors.append(f"{name} must be a number, got {raw_value!r}.")
        return default
    if not math.isfinite(value) or value < minimum or value > maximum:
        errors.append(
            f"{name} must be a finite number between {minimum} and {maximum}, got {value}."
        )
        return default
    return value


def _parse_bool(
    raw_value: str | None,
    *,
    default: bool,
    name: str,
    errors: list[str],
) -> bool:
    if raw_value is None or raw_value.strip() == "":
        return default
    normalized = raw_value.strip().lower()
    if normalized in {"1", "true", "yes", "on"}:
        return True
    if normalized in {"0", "false", "no", "off"}:
        return False
    errors.append(
        f"{name} must be a boolean (true/false/1/0/yes/no), got {raw_value!r}."
    )
    return default


def _validate_identifier(
    value: str,
    *,
    name: str,
    min_length: int,
    errors: list[str],
) -> str:
    if len(value) < min_length or len(value) > 64 or not IDENTIFIER_PATTERN.match(value):
        errors.append(
            f"{name} must be {min_length}-64 characters matching "
            "[A-Za-z0-9][A-Za-z0-9._-]*."
        )
    return value


def _validate_url(
    url: str,
    *,
    name: str,
    allowed_schemes: frozenset[str],
    errors: list[str],
) -> str:
    parsed = urlparse(url)
    if parsed.scheme.lower() not in allowed_schemes:
        allowed = "/".join(sorted(allowed_schemes))
        errors.append(f"{name} must use one of the schemes [{allowed}].")
    if not parsed.hostname:
        errors.append(f"{name} must include a valid hostname.")
    if parsed.username is not None or parsed.password is not None:
        errors.append(f"{name} must not embed credentials in the URL.")
    try:
        port = parsed.port
    except ValueError:
        errors.append(f"{name} must specify a valid numeric port (1-65535).")
    else:
        if port is not None and not (1 <= port <= 65535):
            errors.append(f"{name} port must be between 1 and 65535.")
    return url


def _validate_log_filename(filename: str, errors: list[str]) -> str:
    if (
        not filename
        or filename in {".", ".."}
        or ".." in filename
        or filename.endswith((" ", "."))
        or any(ch in INVALID_FILENAME_CHARS for ch in filename)
        or Path(filename).is_absolute()
    ):
        errors.append(
            "SYNAPSE_LOG_FILENAME must be a plain filename without path separators or '..'."
        )
        return DEFAULT_LOG_FILENAME
    if not filename.lower().endswith(".log"):
        errors.append("SYNAPSE_LOG_FILENAME must end with '.log'.")
        return DEFAULT_LOG_FILENAME
    stem = Path(filename).stem.upper()
    if stem in WINDOWS_RESERVED_STEMS:
        errors.append(
            "SYNAPSE_LOG_FILENAME must not use a reserved Windows device name."
        )
        return DEFAULT_LOG_FILENAME
    return filename


def load_config(
    *,
    load_env_file: bool = True,
    env_file: Path | None = None,
) -> AgentConfig:
    """Load and validate an ``AgentConfig`` from environment variables.

    Existing process environment variables always take precedence over values
    in the optional ``.env`` file. Missing ``.env`` files are handled safely by
    falling back to environment variables and typed defaults.
    """
    target_env_file = env_file if env_file is not None else DEFAULT_ENV_FILE
    env_file_loaded = False
    if load_env_file and load_dotenv is not None and target_env_file.is_file():
        load_dotenv(dotenv_path=target_env_file, override=False)
        env_file_loaded = True

    errors: list[str] = []

    environment = (os.getenv("SYNAPSE_ENV") or "development").strip().lower()
    if environment not in VALID_ENVIRONMENTS:
        allowed = ", ".join(sorted(VALID_ENVIRONMENTS))
        errors.append(f"SYNAPSE_ENV must be one of {allowed}, got {environment!r}.")
        environment = "development"

    is_production = environment == "production"

    agent_name = _validate_identifier(
        (os.getenv("SYNAPSE_AGENT_NAME") or "synapse-laptop-agent").strip(),
        name="SYNAPSE_AGENT_NAME",
        min_length=2,
        errors=errors,
    )

    device_id = _validate_identifier(
        (os.getenv("SYNAPSE_DEVICE_ID") or PLACEHOLDER_DEVICE_ID).strip(),
        name="SYNAPSE_DEVICE_ID",
        min_length=3,
        errors=errors,
    )
    if is_production and device_id == PLACEHOLDER_DEVICE_ID:
        errors.append(
            f"SYNAPSE_DEVICE_ID cannot remain {PLACEHOLDER_DEVICE_ID!r} in production."
        )

    default_http = "https://integration.invalid" if is_production else "http://localhost:8000"
    default_ws = "wss://integration.invalid/ws/laptop" if is_production else "ws://localhost:8000/ws/laptop"
    raw_http = (os.getenv("SYNAPSE_INTEGRATION_HTTP_URL") or "").strip()
    raw_ws = (os.getenv("SYNAPSE_INTEGRATION_WS_URL") or "").strip()

    if is_production and not raw_http:
        errors.append("SYNAPSE_INTEGRATION_HTTP_URL is required in production.")
        integration_http_url = default_http
    else:
        integration_http_url = _validate_url(
            raw_http or default_http,
            name="SYNAPSE_INTEGRATION_HTTP_URL",
            allowed_schemes=frozenset({"https"} if is_production else {"http", "https"}),
            errors=errors,
        )

    if is_production and not raw_ws:
        errors.append("SYNAPSE_INTEGRATION_WS_URL is required in production.")
        integration_ws_url = default_ws
    else:
        integration_ws_url = _validate_url(
            raw_ws or default_ws,
            name="SYNAPSE_INTEGRATION_WS_URL",
            allowed_schemes=frozenset({"wss"} if is_production else {"ws", "wss"}),
            errors=errors,
        )

    raw_health_endpoint = (os.getenv("SYNAPSE_HEALTH_ENDPOINT") or "").strip()
    health_endpoint: str | None = None
    if raw_health_endpoint:
        if (
            not raw_health_endpoint.startswith("/")
            or raw_health_endpoint.startswith("//")
            or "://" in raw_health_endpoint
            or "\\" in raw_health_endpoint
            or any(ch in raw_health_endpoint for ch in ("\r", "\n", "\x00"))
            or ".." in urlparse(raw_health_endpoint).path.split("/")
        ):
            errors.append(
                "SYNAPSE_HEALTH_ENDPOINT must be a safe relative path starting with '/'."
            )
        else:
            health_endpoint = raw_health_endpoint

    log_level = (os.getenv("SYNAPSE_LOG_LEVEL") or "INFO").strip().upper()
    if log_level not in VALID_LOG_LEVELS:
        allowed = ", ".join(sorted(VALID_LOG_LEVELS))
        errors.append(f"SYNAPSE_LOG_LEVEL must be one of {allowed}, got {log_level!r}.")
        log_level = "INFO"
    elif is_production and log_level == "DEBUG":
        errors.append(
            "SYNAPSE_LOG_LEVEL cannot be 'DEBUG' in production; use INFO or higher."
        )

    raw_log_dir = (os.getenv("SYNAPSE_LOG_DIR") or "").strip()
    log_dir = Path(raw_log_dir) if raw_log_dir else PACKAGE_ROOT / "logs"
    log_filename = _validate_log_filename(
        (os.getenv("SYNAPSE_LOG_FILENAME") or DEFAULT_LOG_FILENAME).strip(),
        errors,
    )

    heartbeat_interval_sec = _parse_int_in_range(
        os.getenv("SYNAPSE_HEARTBEAT_INTERVAL_SEC"),
        default=30,
        name="SYNAPSE_HEARTBEAT_INTERVAL_SEC",
        minimum=5,
        maximum=3600,
        errors=errors,
    )
    request_timeout_sec = _parse_float_in_range(
        os.getenv("SYNAPSE_REQUEST_TIMEOUT_SEC"),
        default=10.0,
        name="SYNAPSE_REQUEST_TIMEOUT_SEC",
        minimum=1.0,
        maximum=120.0,
        errors=errors,
    )
    http_max_retries = _parse_int_in_range(
        os.getenv("SYNAPSE_HTTP_MAX_RETRIES"),
        default=0,
        name="SYNAPSE_HTTP_MAX_RETRIES",
        minimum=0,
        maximum=10,
        errors=errors,
    )
    http_retry_initial_delay_sec = _parse_float_in_range(
        os.getenv("SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC"),
        default=0.5,
        name="SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC",
        minimum=0.01,
        maximum=30.0,
        errors=errors,
    )
    http_retry_max_delay_sec = _parse_float_in_range(
        os.getenv("SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC"),
        default=8.0,
        name="SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC",
        minimum=0.01,
        maximum=120.0,
        errors=errors,
    )
    if http_retry_max_delay_sec < http_retry_initial_delay_sec:
        errors.append(
            "SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC must be greater than or equal to "
            "SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC."
        )
    http_retry_jitter_ratio = _parse_float_in_range(
        os.getenv("SYNAPSE_HTTP_RETRY_JITTER_RATIO"),
        default=0.2,
        name="SYNAPSE_HTTP_RETRY_JITTER_RATIO",
        minimum=0.0,
        maximum=0.5,
        errors=errors,
    )
    log_max_bytes = _parse_int_in_range(
        os.getenv("SYNAPSE_LOG_MAX_BYTES"),
        default=DEFAULT_LOG_MAX_BYTES,
        name="SYNAPSE_LOG_MAX_BYTES",
        minimum=1024,
        maximum=50 * 1024 * 1024,
        errors=errors,
    )
    log_backup_count = _parse_int_in_range(
        os.getenv("SYNAPSE_LOG_BACKUP_COUNT"),
        default=DEFAULT_LOG_BACKUP_COUNT,
        name="SYNAPSE_LOG_BACKUP_COUNT",
        minimum=1,
        maximum=20,
        errors=errors,
    )
    log_to_console = _parse_bool(
        os.getenv("SYNAPSE_LOG_TO_CONSOLE"),
        default=True,
        name="SYNAPSE_LOG_TO_CONSOLE",
        errors=errors,
    )

    raw_secret = os.getenv("SYNAPSE_AGENT_SECRET")
    agent_secret: str | None = None
    if raw_secret is not None and raw_secret != "":
        stripped_secret = raw_secret.strip()
        if not stripped_secret:
            errors.append("SYNAPSE_AGENT_SECRET must not be whitespace-only.")
        elif len(stripped_secret) < 8:
            errors.append("SYNAPSE_AGENT_SECRET must be at least 8 characters when set.")
        elif is_production and stripped_secret.lower() in DISALLOWED_PROD_SECRETS:
            errors.append(
                "SYNAPSE_AGENT_SECRET must not use a placeholder value in production."
            )
        else:
            agent_secret = stripped_secret

    if errors:
        bullet_list = "\n".join(f"  - {issue}" for issue in errors)
        raise ConfigError(f"Invalid agent configuration:\n{bullet_list}")

    return AgentConfig(
        agent_name=agent_name,
        environment=environment,
        device_id=device_id,
        integration_http_url=integration_http_url,
        integration_ws_url=integration_ws_url,
        health_endpoint=health_endpoint,
        heartbeat_interval_sec=heartbeat_interval_sec,
        request_timeout_sec=request_timeout_sec,
        http_max_retries=http_max_retries,
        http_retry_initial_delay_sec=http_retry_initial_delay_sec,
        http_retry_max_delay_sec=http_retry_max_delay_sec,
        http_retry_jitter_ratio=http_retry_jitter_ratio,
        log_level=log_level,
        log_dir=log_dir,
        log_filename=log_filename,
        log_max_bytes=log_max_bytes,
        log_backup_count=log_backup_count,
        log_to_console=log_to_console,
        env_file_loaded=env_file_loaded,
        agent_secret=agent_secret,
    )
