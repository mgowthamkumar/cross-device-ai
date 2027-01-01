"""Structured, secret-safe logging configuration (Phase I1).

Masks database URL passwords, Authorization headers, and common secret patterns
in both structured JSON logs and text logs. Clamps SQLAlchemy parameter loggers
so SQL bind values are never emitted.
"""

from __future__ import annotations

import json
import logging
import re
import sys
from datetime import datetime, timezone

from app.core.config import REDACTED, Settings, extract_database_secret

_SECRET_PATTERNS: tuple[tuple[re.Pattern[str], str], ...] = (
    # Authorization headers: Bearer / Basic tokens
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]+"), rf"\1 {REDACTED}"),
    # Quoted / JSON secret assignments
    (
        re.compile(
            r"""(?i)(["']?\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|pairing[_-]?code|pairing[_-]?secret|token|secret|password|authorization)\b["']?\s*[:=]\s*)(["'])((?:\\.|(?!\2).)*)\2"""
        ),
        rf"\1\2{REDACTED}\2",
    ),
    # Unquoted secret assignments
    (
        re.compile(
            r"(?i)\b(api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|pairing[_-]?code|pairing[_-]?secret|token|secret|password|authorization)"
            r"(\s*[=:]\s*)([^\s,;&'\"}\]]+)"
        ),
        rf"\1\2{REDACTED}",
    ),
    # Embedded credentials inside URLs (including postgres://user:pass@host)
    (re.compile(r"(?i)([a-z][a-z0-9+.-]*://)([^/\s:@]+:[^/\s@]+@)"), rf"\1{REDACTED}@"),
)


def redact_sensitive_text(text: str, extra_secrets: tuple[str, ...] = ()) -> str:
    """Mask known secrets and common credential patterns in log text."""
    sanitized = text
    for secret in extra_secrets:
        if secret and len(secret) >= 3 and secret in sanitized:
            sanitized = sanitized.replace(secret, REDACTED)
    for pattern, replacement in _SECRET_PATTERNS:
        sanitized = pattern.sub(replacement, sanitized)
    return sanitized


class SecretRedactingFilter(logging.Filter):
    """Logging filter that redacts secrets before records reach handlers."""

    def __init__(self, extra_secrets: tuple[str, ...] = ()) -> None:
        super().__init__()
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 3)

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
        except Exception:
            message = str(record.msg)
        record.msg = redact_sensitive_text(message, self._extra_secrets)
        record.args = ()
        return True


class JsonLogFormatter(logging.Formatter):
    """Structured JSON formatter with secret redaction on messages and tracebacks."""

    def __init__(self, extra_secrets: tuple[str, ...] = ()) -> None:
        super().__init__()
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 3)

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, object] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_sensitive_text(record.getMessage(), self._extra_secrets),
        }
        if record.exc_info:
            payload["exception"] = redact_sensitive_text(
                self.formatException(record.exc_info), self._extra_secrets
            )
        return json.dumps(payload, ensure_ascii=False)


class TextLogFormatter(logging.Formatter):
    """Human-readable formatter with secret redaction on messages and tracebacks."""

    def __init__(self, extra_secrets: tuple[str, ...] = ()) -> None:
        super().__init__(
            fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S",
        )
        self._extra_secrets = tuple(s for s in extra_secrets if s and len(s) >= 3)

    def format(self, record: logging.LogRecord) -> str:
        return redact_sensitive_text(super().format(record), self._extra_secrets)


def configure_logging(settings: Settings) -> None:
    """Configure secret-safe structured logging and suppress SQL parameter leakage."""
    db_secret = extract_database_secret(settings.database_url)
    extra_secrets = (db_secret,) if db_secret else ()

    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(SecretRedactingFilter(extra_secrets))
    handler.setFormatter(
        JsonLogFormatter(extra_secrets)
        if settings.log_format == "json"
        else TextLogFormatter(extra_secrets)
    )

    root_logger = logging.getLogger()
    root_logger.setLevel(getattr(logging, settings.log_level))
    for existing in list(root_logger.handlers):
        root_logger.removeHandler(existing)
        existing.close()
    root_logger.addHandler(handler)

    # Prevent SQLAlchemy/asyncpg from ever logging raw SQL statements or bind parameters.
    for noisy in ("sqlalchemy.engine", "sqlalchemy.pool", "asyncpg"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
