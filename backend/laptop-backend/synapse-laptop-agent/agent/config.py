"""Environment-backed configuration for the Synapse AI Windows Laptop Agent."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - optional before dependencies are installed
    load_dotenv = None

PACKAGE_ROOT = Path(__file__).resolve().parent.parent
VALID_LOG_LEVELS = frozenset({"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"})


@dataclass(frozen=True, slots=True)
class AgentConfig:
    """Typed runtime configuration prepared for future laptop-agent phases."""

    agent_name: str = "synapse-laptop-agent"
    environment: str = "development"
    device_id: str = "win-laptop-placeholder"
    integration_http_url: str = "http://localhost:8000"
    integration_ws_url: str = "ws://localhost:8000/ws/laptop"
    heartbeat_interval_sec: int = 30
    request_timeout_sec: float = 10.0
    log_level: str = "INFO"
    log_dir: Path = PACKAGE_ROOT / "logs"
    log_filename: str = "synapse-laptop-agent.log"

    @property
    def log_file_path(self) -> Path:
        """Full path to the agent log file."""
        return self.log_dir / self.log_filename


def _parse_positive_int(raw_value: str | None, default: int, name: str) -> int:
    if raw_value is None or raw_value.strip() == "":
        return default
    try:
        value = int(raw_value)
    except ValueError as exc:
        raise ValueError(f"{name} must be an integer, got {raw_value!r}.") from exc
    if value <= 0:
        raise ValueError(f"{name} must be greater than zero, got {value}.")
    return value


def _parse_positive_float(raw_value: str | None, default: float, name: str) -> float:
    if raw_value is None or raw_value.strip() == "":
        return default
    try:
        value = float(raw_value)
    except ValueError as exc:
        raise ValueError(f"{name} must be a number, got {raw_value!r}.") from exc
    if value <= 0:
        raise ValueError(f"{name} must be greater than zero, got {value}.")
    return value


def load_config(*, load_env_file: bool = True) -> AgentConfig:
    """Build an ``AgentConfig`` from environment variables (and optional ``.env``)."""
    env_file = PACKAGE_ROOT / ".env"
    if load_env_file and load_dotenv is not None and env_file.is_file():
        load_dotenv(dotenv_path=env_file, override=False)

    log_level = (os.getenv("SYNAPSE_LOG_LEVEL") or "INFO").strip().upper()
    if log_level not in VALID_LOG_LEVELS:
        allowed = ", ".join(sorted(VALID_LOG_LEVELS))
        raise ValueError(
            f"SYNAPSE_LOG_LEVEL must be one of {allowed}, got {log_level!r}."
        )

    raw_log_dir = (os.getenv("SYNAPSE_LOG_DIR") or "").strip()
    log_dir = Path(raw_log_dir) if raw_log_dir else PACKAGE_ROOT / "logs"

    return AgentConfig(
        agent_name=(os.getenv("SYNAPSE_AGENT_NAME") or "synapse-laptop-agent").strip(),
        environment=(os.getenv("SYNAPSE_ENV") or "development").strip(),
        device_id=(os.getenv("SYNAPSE_DEVICE_ID") or "win-laptop-placeholder").strip(),
        integration_http_url=(
            os.getenv("SYNAPSE_INTEGRATION_HTTP_URL") or "http://localhost:8000"
        ).strip(),
        integration_ws_url=(
            os.getenv("SYNAPSE_INTEGRATION_WS_URL") or "ws://localhost:8000/ws/laptop"
        ).strip(),
        heartbeat_interval_sec=_parse_positive_int(
            os.getenv("SYNAPSE_HEARTBEAT_INTERVAL_SEC"),
            30,
            "SYNAPSE_HEARTBEAT_INTERVAL_SEC",
        ),
        request_timeout_sec=_parse_positive_float(
            os.getenv("SYNAPSE_REQUEST_TIMEOUT_SEC"),
            10.0,
            "SYNAPSE_REQUEST_TIMEOUT_SEC",
        ),
        log_level=log_level,
        log_dir=log_dir,
        log_filename=(
            os.getenv("SYNAPSE_LOG_FILENAME") or "synapse-laptop-agent.log"
        ).strip(),
    )
