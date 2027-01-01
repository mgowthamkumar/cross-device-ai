"""Pydantic v2 request and response schemas for Device Pairing (Phase I3)."""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import PairingStatus
from app.schemas.device import DeviceRegisterRequest, DeviceResponse


class PairingInitiateRequest(BaseModel):
    """Optional configuration when initiating a temporary pairing session."""

    model_config = ConfigDict(extra="forbid")

    expires_in_sec: int | None = Field(default=None, ge=60, le=3600)


class PairingInitiateResponse(BaseModel):
    """Response returned once when a pairing session is created.

    ``pairing_code`` is returned strictly in this initiation response and is
    never stored in plaintext or returned again by status endpoints.
    """

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    pairing_identifier: str
    pairing_code: str
    pairing_status: PairingStatus
    created_at: datetime
    expires_at: datetime


class PairingConfirmRequest(BaseModel):
    """Request submitted by an authorized device to complete pairing."""

    model_config = ConfigDict(extra="forbid")

    pairing_code: str = Field(min_length=16, max_length=128)
    device_id: uuid.UUID | None = None
    device: DeviceRegisterRequest | None = None

    @field_validator("pairing_code")
    @classmethod
    def _clean_pairing_code(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped or any(ch.isspace() for ch in stripped):
            raise ValueError("pairing_code must be a non-empty token without whitespace.")
        return stripped

    @model_validator(mode="after")
    def _require_exactly_one_device_target(self) -> PairingConfirmRequest:
        has_id = self.device_id is not None
        has_device = self.device is not None
        if has_id == has_device:
            raise ValueError(
                "Provide exactly one of 'device_id' (existing device) or 'device' (new device)."
            )
        return self


class PairingStatusResponse(BaseModel):
    """Safe pairing status view (never exposes pairing secrets or hashes)."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    pairing_identifier: str
    pairing_status: PairingStatus
    device_id: uuid.UUID | None = None
    created_at: datetime
    expires_at: datetime
    completed_at: datetime | None = None
    cancelled_at: datetime | None = None


class PairingConfirmResponse(BaseModel):
    """Result returned when a pairing session completes atomically."""

    model_config = ConfigDict(frozen=True)

    pairing: PairingStatusResponse
    device: DeviceResponse
