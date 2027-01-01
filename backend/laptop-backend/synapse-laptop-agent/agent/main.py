"""Entry point for the Synapse AI Windows Laptop Agent (Phase L1.3).

This phase validates environment configuration, protects logs against accidental
secret leakage, configures rotating file logging, and handles missing or invalid
configuration gracefully. Networking, authentication, remote execution, UI
automation, and Windows Service / WinSW installation remain deferred to later
phases.
"""

from __future__ import annotations

import logging
import platform
import re
import sys
from logging.handlers import RotatingFileHandler
from pathlib import Path

from agent import __phase__, __version__
from agent.config import AgentConfig, ConfigError, REDACTED, load_config

logger = logging.getLogger("synapse.laptop_agent")

_SECRET_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    # Authorization headers: Bearer / Basic tokens
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]+"), rf"\1 {REDACTED}"),
    # JSON / quoted key-value pairs, e.g. {"password": "my secret"} or 'api_key': 'k1'
    (
        re.compile(
            r"""(?i)(["']?\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|token|secret|password|authorization)\b["']?\s*[:=]\s*)(["'])((?:\\.|(?!\2).)*)\2"""
        ),
        rf"\1\2{REDACTED}\2",
    ),
    # Unquoted key/value assignments, e.g. token=abc&next=1 or password: secret
    (
        re.compile(
            r"(?i)\b(api[_-]?key|access[_-]?token|auth[_-]?token|token|secret|password|authorization)"
            r"(\s*[=:]\s*)([^\s,;&'\"}\]]+)"
        ),
        rf"\1\2{REDACTED}",
    ),
    # Embedded URL credentials (scheme://user:pass@host)
    (re.compile(r"(?i)([a-z][a-z0-9+.-]*://)([^/\s:@]+:[^/\s@]+@)"), rf"\1{REDACTED}@"),
)


def redact_sensitive_text(text: str, extra_secrets: tuple[str, ...] = ()) -> str:
    """Mask known secrets and common credential patterns in log text."""
    sanitized = text
    for secret in extra_secrets:
        if secret and len(secret) >= 4 and secret in sanitized:
            sanitized = sanitized.replace(secret, REDACTED)
    for pattern, replacement in _SECRET_PATTERNS:
        sanitized = pattern.sub(replacement, sanitized)
    return sanitized


class SecretRedactingFilter(logging.Filter):
    """Logging filter that strips secrets before records reach any handler."""

    def __init__(self, extra_secrets: tuple[str, ...] = ()) -> None:
        super().__init__()
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 4)

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
        except Exception:
            message = str(record.msg)
        sanitized = redact_sensitive_text(message, self._extra_secrets)
        record.msg = sanitized
        record.args = ()
        return True


class SecretRedactingFormatter(logging.Formatter):
    """Formatter that also redacts secrets appearing inside exception tracebacks."""

    def __init__(
        self,
        fmt: str,
        datefmt: str,
        extra_secrets: tuple[str, ...] = (),
    ) -> None:
        super().__init__(fmt=fmt, datefmt=datefmt)
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 4)

    def format(self, record: logging.LogRecord) -> str:
        rendered = super().format(record)
        return redact_sensitive_text(rendered, self._extra_secrets)


def _clear_root_handlers(root_logger: logging.Logger) -> None:
    for handler in list(root_logger.handlers):
        root_logger.removeHandler(handler)
        handler.close()


def configure_logging(config: AgentConfig) -> bool:
    """Configure secret-redacting console and rotating file logging.

    Returns ``True`` when file logging is active, or ``False`` if the log
    directory/file could not be opened and logging fell back safely to console.
    """
    extra_secrets = (config.agent_secret,) if config.agent_secret else ()
    formatter = SecretRedactingFormatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
        extra_secrets=extra_secrets,
    )
    secret_filter = SecretRedactingFilter(extra_secrets=extra_secrets)

    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, config.log_level))
    _clear_root_handlers(root_logger)

    handlers: list[logging.Handler] = []
    file_logging_enabled = False
    file_error: OSError | None = None

    if config.log_to_console:
        stream_handler = logging.StreamHandler(sys.stdout)
        stream_handler.setFormatter(formatter)
        stream_handler.addFilter(secret_filter)
        handlers.append(stream_handler)

    try:
        config.log_dir.mkdir(parents=True, exist_ok=True)
        file_handler = RotatingFileHandler(
            filename=config.log_file_path,
            maxBytes=config.log_max_bytes,
            backupCount=config.log_backup_count,
            encoding="utf-8",
        )
        file_handler.setFormatter(formatter)
        file_handler.addFilter(secret_filter)
        handlers.append(file_handler)
        file_logging_enabled = True
    except OSError as exc:
        file_error = exc

    # Ensure at least stderr receives warnings if both console and file are unavailable.
    if not handlers:
        fallback_handler = logging.StreamHandler(sys.stderr)
        fallback_handler.setFormatter(formatter)
        fallback_handler.addFilter(secret_filter)
        handlers.append(fallback_handler)

    for handler in handlers:
        root_logger.addHandler(handler)

    if file_error is not None:
        logger.warning(
            "File logging disabled (%s: %s); continuing with stream logging only.",
            config.log_file_path,
            file_error,
        )

    return file_logging_enabled


def main(*, load_env_file: bool = True, env_file: Path | None = None) -> int:
    """Validate configuration, initialize logging, and exit cleanly."""
    try:
        config = load_config(load_env_file=load_env_file, env_file=env_file)
    except ConfigError as exc:
        sys.stderr.write(f"[synapse-laptop-agent] Configuration error:\n{exc}\n")
        return 2

    try:
        file_logging_enabled = configure_logging(config)
        safe = config.to_safe_dict()

        logger.info(
            "Starting %s v%s (Phase %s) | env=%s | log_level=%s | python=%s | os=%s",
            safe["agent_name"],
            __version__,
            __phase__,
            safe["environment"],
            safe["log_level"],
            platform.python_version(),
            platform.platform(),
        )
        logger.info(
            "Validated config | device_id=%s | http=%s | ws=%s | heartbeat=%ss | timeout=%ss | "
            "secret_set=%s | env_file=%s",
            safe["device_id"],
            safe["integration_http_url"],
            safe["integration_ws_url"],
            safe["heartbeat_interval_sec"],
            safe["request_timeout_sec"],
            safe["agent_secret"] is not None,
            "loaded" if safe["env_file_loaded"] else "not-found/defaults",
        )
        logger.debug(
            "Logging config | file_enabled=%s | path=%s | max_bytes=%s | backups=%s",
            file_logging_enabled,
            safe["log_file_path"],
            safe["log_max_bytes"],
            safe["log_backup_count"],
        )
        logger.info(
            "Phase %s active: cloud networking, authentication, remote execution, "
            "UI automation, and Windows service installation are not enabled yet.",
            __phase__,
        )
        return 0
    except Exception as exc:
        extra = (config.agent_secret,) if config.agent_secret else ()
        safe_err = redact_sensitive_text(f"{type(exc).__name__}: {exc}", extra)
        sys.stderr.write(f"[synapse-laptop-agent] Startup failure: {safe_err}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
