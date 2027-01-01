"""Pydantic v2 schema exports (Phases I1–I5)."""

from app.schemas.auth import (
    LoginRequest,
    RefreshTokenRequest,
    RevocationResponse,
    SessionListResponse,
    SessionResponse,
    TokenPairResponse,
    UserRegisterRequest,
    UserResponse,
)
from app.schemas.device import (
    DeviceListResponse,
    DeviceMetadataPayload,
    DeviceMetadataResponse,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceStatusUpdateRequest,
    DeviceUpdateRequest,
)
from app.schemas.health import DatabaseCheckDetail, HealthChecks, HealthResponse
from app.schemas.pairing import (
    PairingConfirmRequest,
    PairingConfirmResponse,
    PairingInitiateRequest,
    PairingInitiateResponse,
    PairingStatusResponse,
)
from app.schemas.websocket import MessageType, PROTOCOL_VERSION, WSMessage

__all__ = [
    "DatabaseCheckDetail",
    "DeviceListResponse",
    "DeviceMetadataPayload",
    "DeviceMetadataResponse",
    "DeviceRegisterRequest",
    "DeviceResponse",
    "DeviceStatusUpdateRequest",
    "DeviceUpdateRequest",
    "HealthChecks",
    "HealthResponse",
    "LoginRequest",
    "MessageType",
    "PROTOCOL_VERSION",
    "PairingConfirmRequest",
    "PairingConfirmResponse",
    "PairingInitiateRequest",
    "PairingInitiateResponse",
    "PairingStatusResponse",
    "RefreshTokenRequest",
    "RevocationResponse",
    "SessionListResponse",
    "SessionResponse",
    "TokenPairResponse",
    "UserRegisterRequest",
    "UserResponse",
    "WSMessage",
]
