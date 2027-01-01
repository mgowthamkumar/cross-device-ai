"""Pydantic v2 request and response schemas for Device Management (Phase I3)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.enums import DeviceStatus, DeviceType

_FORBIDDEN_METADATA_KEYS = frozenset(
    {
        "password",
        "token",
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
_MAX_METADATA_KEYS = 32
_MAX_METADATA_BYTES = 4096


def _validate_non_sensitive_mapping(
    value: dict[str, Any] | None, field_name: str
) -> dict[str, Any] | None:
    if value is None:
        return None
    if len(value) > _MAX_METADATA_KEYS:
        raise ValueError(f"{field_name} cannot contain more than {_MAX_METADATA_KEYS} keys.")
    for key in value:
        normalized = str(key).strip().lower().replace("-", "_")
        if normalized in _FORBIDDEN_METADATA_KEYS:
            raise ValueError(f"{field_name} must not contain sensitive credential fields.")
    encoded_size = len(json.dumps(value, ensure_ascii=False).encode("utf-8"))
    if encoded_size > _MAX_METADATA_BYTES:
        raise ValueError(f"{field_name} exceeds maximum allowed size ({_MAX_METADATA_BYTES} bytes).")
    return value


def _strip_required(value: str, field_name: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError(f"{field_name} must not be empty.")
    return stripped


class DeviceMetadataPayload(BaseModel):
    """Non-sensitive device metadata submitted during registration or updates."""

    model_config = ConfigDict(extra="forbid")

    os_version: str | None = Field(default=None, max_length=64)
    app_version: str | None = Field(default=None, max_length=64)
    capabilities: dict[str, Any] | None = None
    platform_info: dict[str, Any] | None = None

    @field_validator("os_version", "app_version")
    @classmethod
    def _clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @field_validator("capabilities")
    @classmethod
    def _check_capabilities(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        return _validate_non_sensitive_mapping(value, "capabilities")

    @field_validator("platform_info")
    @classmethod
    def _check_platform_info(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        return _validate_non_sensitive_mapping(value, "platform_info")


class DeviceRegisterRequest(BaseModel):
    """Request payload for registering an Android or Windows laptop device."""

    model_config = ConfigDict(extra="forbid")

    device_name: str = Field(min_length=1, max_length=128)
    device_type: DeviceType
    platform: str = Field(min_length=1, max_length=64)
    device_identifier: str = Field(min_length=4, max_length=128)
    metadata: DeviceMetadataPayload | None = None

    @field_validator("device_name")
    @classmethod
    def _clean_name(cls, value: str) -> str:
        return _strip_required(value, "device_name")

    @field_validator("platform")
    @classmethod
    def _clean_platform(cls, value: str) -> str:
        return _strip_required(value, "platform")

    @field_validator("device_identifier")
    @classmethod
    def _clean_identifier(cls, value: str) -> str:
        stripped = _strip_required(value, "device_identifier")
        if any(ch.isspace() for ch in stripped):
            raise ValueError("device_identifier must not contain whitespace.")
        return stripped


class DeviceStatusUpdateRequest(BaseModel):
    """Request payload for transitioning a device's lifecycle status."""

    model_config = ConfigDict(extra="forbid")

    status: DeviceStatus


class DeviceUpdateRequest(BaseModel):
    """Request payload for updating editable device name and/or metadata."""

    model_config = ConfigDict(extra="forbid")

    device_name: str | None = Field(default=None, min_length=1, max_length=128)
    metadata: DeviceMetadataPayload | None = None

    @field_validator("device_name")
    @classmethod
    def _clean_optional_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _strip_required(value, "device_name")



class DeviceMetadataResponse(BaseModel):
    """Serialized non-sensitive device metadata."""

    model_config = ConfigDict(from_attributes=True, frozen=True)

    os_version: str | None = None
    app_version: str | None = None
    capabilities: dict[str, Any] = Field(default_factory=dict)
    platform_info: dict[str, Any] = Field(default_factory=dict)
    reported_at: datetime
    updated_at: datetime


class DeviceResponse(BaseModel):
    """Serialized device representation returned by Phase I3 APIs."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    owner_user_id: uuid.UUID
    device_name: str
    device_type: DeviceType
    platform: str
    device_identifier: str
    status: DeviceStatus
    created_at: datetime
    updated_at: datetime
    last_seen_at: datetime | None = None
    metadata: DeviceMetadataResponse | None = None


class DeviceListResponse(BaseModel):
    """Collection envelope for listing the authenticated user's devices."""

    model_config = ConfigDict(frozen=True)

    devices: list[DeviceResponse]
    count: int
