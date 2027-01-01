"""WebSocket JSON message protocol schemas (Phase I6)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Final, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

PROTOCOL_VERSION: Final[Literal["1.0"]] = "1.0"
_MAX_PAYLOAD_KEYS = 64
_MAX_PAYLOAD_DEPTH = 8
_MAX_PAYLOAD_BYTES = 49152
_FORBIDDEN_PAYLOAD_KEYS = frozenset(
    {
        "password",
        "access_token",
        "refresh_token",
        "auth_token",
        "api_key",
        "apikey",
        "secret",
        "authorization",
        "pairing_code",
        "pairing_secret",
    }
)


class MessageType(str, Enum):
    """Supported WebSocket protocol message types."""

    DEVICE_CONNECTED = "DEVICE_CONNECTED"
    DEVICE_DISCONNECTED = "DEVICE_DISCONNECTED"
    HEARTBEAT = "HEARTBEAT"
    HEARTBEAT_ACK = "HEARTBEAT_ACK"
    COMMAND_REQUEST = "COMMAND_REQUEST"
    COMMAND_RESPONSE = "COMMAND_RESPONSE"
    COMMAND_ACK = "COMMAND_ACK"
    DEVICE_STATUS = "DEVICE_STATUS"
    ERROR = "ERROR"


def _check_no_forbidden_keys(obj: Any, *, depth: int = 0) -> None:
    """Recursively reject credential keys and excessive nesting in WS payloads."""
    if depth > _MAX_PAYLOAD_DEPTH:
        raise ValueError(f"payload nesting cannot exceed {_MAX_PAYLOAD_DEPTH} levels.")
    if isinstance(obj, dict):
        for key, item in obj.items():
            if not isinstance(key, str):
                raise ValueError("payload object keys must be strings.")
            normalized = key.strip().lower().replace("-", "_")
            if normalized in _FORBIDDEN_PAYLOAD_KEYS:
                raise ValueError("payload must not contain raw credential keys.")
            _check_no_forbidden_keys(item, depth=depth + 1)
    elif isinstance(obj, list):
        for item in obj:
            _check_no_forbidden_keys(item, depth=depth + 1)


class WSMessage(BaseModel):
    """Versioned JSON envelope shared across mobile, laptop, and integration backend."""

    model_config = ConfigDict(extra="forbid")

    message_id: uuid.UUID
    message_type: MessageType
    sender_device_id: uuid.UUID
    recipient_device_id: uuid.UUID | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    payload: dict[str, Any] = Field(default_factory=dict)
    correlation_id: uuid.UUID | None = None
    protocol_version: Literal["1.0"] = PROTOCOL_VERSION

    @field_validator("timestamp")
    @classmethod
    def _ensure_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            raise ValueError("timestamp must be timezone-aware (UTC).")
        return value.astimezone(timezone.utc)

    @field_validator("payload")
    @classmethod
    def _validate_payload(cls, value: dict[str, Any]) -> dict[str, Any]:
        if len(value) > _MAX_PAYLOAD_KEYS:
            raise ValueError(f"payload cannot exceed {_MAX_PAYLOAD_KEYS} keys.")
        _check_no_forbidden_keys(value)
        try:
            encoded = len(
                json.dumps(value, ensure_ascii=False, allow_nan=False).encode("utf-8")
            )
        except (TypeError, ValueError, RecursionError):
            raise ValueError("payload must contain valid JSON-serializable data.") from None
        if encoded > _MAX_PAYLOAD_BYTES:
            raise ValueError(f"payload exceeds maximum size ({_MAX_PAYLOAD_BYTES} bytes).")
        return value
