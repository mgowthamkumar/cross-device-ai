"""Pydantic v2 request and response schemas for Auth and Sessions (Phase I4)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import SessionStatus


class UserRegisterRequest(BaseModel):
    """Account registration payload (passwords are hashed with Argon2id)."""

    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=5, max_length=254)
    username: str | None = Field(default=None, min_length=3, max_length=64)
    password: str = Field(min_length=10, max_length=128)

    @field_validator("email")
    @classmethod
    def _validate_email(cls, value: str) -> str:
        normalized = value.strip().lower()
        if "@" not in normalized or "." not in normalized.split("@", 1)[-1]:
            raise ValueError("email must be a valid email address.")
        return normalized

    @field_validator("username")
    @classmethod
    def _clean_username(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped or any(ch.isspace() for ch in stripped):
            raise ValueError("username must not contain whitespace.")
        return stripped


class UserResponse(BaseModel):
    """Public authenticated user profile (never includes password_hash)."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    email: str
    username: str | None = None
    is_active: bool
    created_at: datetime
    updated_at: datetime


class LoginRequest(BaseModel):
    """Device-bound login request requiring credentials and target device."""

    model_config = ConfigDict(extra="forbid")

    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    device_id: uuid.UUID | None = None
    device_identifier: str | None = Field(default=None, min_length=4, max_length=128)

    @field_validator("email")
    @classmethod
    def _normalize_email(cls, value: str) -> str:
        return value.strip().lower()

    @model_validator(mode="after")
    def _require_exactly_one_device(self) -> LoginRequest:
        if (self.device_id is not None) == (self.device_identifier is not None):
            raise ValueError(
                "Provide exactly one of 'device_id' or 'device_identifier'."
            )
        return self


class RefreshTokenRequest(BaseModel):
    """Payload submitting a single-use refresh token for rotation."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(min_length=20, max_length=256)


class TokenPairResponse(BaseModel):
    """Issued short-lived access token and rotated refresh token."""

    model_config = ConfigDict(frozen=True)

    token_type: Literal["Bearer"] = "Bearer"
    access_token: str
    access_token_expires_at: datetime
    refresh_token: str
    refresh_token_expires_at: datetime
    session_id: uuid.UUID
    device_id: uuid.UUID
    user_id: uuid.UUID


class SessionResponse(BaseModel):
    """Safe session metadata (never includes token values or hashes)."""

    model_config = ConfigDict(frozen=True)

    id: uuid.UUID
    user_id: uuid.UUID
    device_id: uuid.UUID
    session_status: SessionStatus
    created_at: datetime
    expires_at: datetime
    revoked_at: datetime | None = None


class SessionListResponse(BaseModel):
    """List envelope for the authenticated user's device sessions."""

    model_config = ConfigDict(frozen=True)

    sessions: list[SessionResponse]
    count: int


class RevocationResponse(BaseModel):
    """Result envelope for logout and bulk session revocation endpoints."""

    model_config = ConfigDict(frozen=True)

    revoked_count: int
    message: str
