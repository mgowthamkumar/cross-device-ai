"""Device registration and management API routes (Phases I3 & I5)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedUser, get_current_user
from app.core.database import get_db_session
from app.models.enums import DeviceStatus, DeviceType
from app.schemas.device import (
    DeviceListResponse,
    DeviceMetadataPayload,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceStatusUpdateRequest,
    DeviceUpdateRequest,
)
from app.services.device_service import DeviceService, serialize_device

router = APIRouter(prefix="/api/v1/devices", tags=["devices"])


@router.post("", response_model=DeviceResponse, status_code=status.HTTP_201_CREATED)
async def register_device(
    payload: DeviceRegisterRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Register an Android or Windows laptop device for the authenticated user."""
    device, metadata = await DeviceService(session).register_device(
        current_user.user_id, payload
    )
    return serialize_device(device, metadata)


@router.get("", response_model=DeviceListResponse)
async def list_devices(
    device_status: DeviceStatus | None = Query(default=None, alias="status"),
    device_type: DeviceType | None = Query(default=None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceListResponse:
    """List devices belonging strictly to the authenticated user."""
    devices = await DeviceService(session).list_devices(
        current_user.user_id,
        status=device_status,
        device_type=device_type,
    )
    return DeviceListResponse(devices=devices, count=len(devices))


@router.get("/{device_id}", response_model=DeviceResponse)
async def get_device(
    device_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Retrieve a single device owned by the authenticated user."""
    return await DeviceService(session).get_device(current_user.user_id, device_id)


@router.patch("/{device_id}", response_model=DeviceResponse)
async def update_device(
    device_id: uuid.UUID,
    payload: DeviceUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Update editable device name and/or non-sensitive metadata."""
    return await DeviceService(session).update_device(
        current_user.user_id, device_id, payload
    )


@router.put("/{device_id}/metadata", response_model=DeviceResponse)
async def update_device_metadata(
    device_id: uuid.UUID,
    payload: DeviceMetadataPayload,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Update non-sensitive device metadata and refresh ``last_seen_at``."""
    return await DeviceService(session).update_metadata(
        current_user.user_id, device_id, payload
    )


@router.patch("/{device_id}/status", response_model=DeviceResponse)
async def update_device_status(
    request: Request,
    device_id: uuid.UUID,
    payload: DeviceStatusUpdateRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Transition a device's lifecycle status; disconnects sockets if disabled/revoked."""
    result = await DeviceService(session).update_status(
        current_user.user_id, device_id, payload.status
    )
    if payload.status in (DeviceStatus.REVOKED, DeviceStatus.DISABLED):
        await request.app.state.ws_manager.disconnect_device(
            current_user.user_id, device_id, code=4403
        )
    return result


@router.post("/{device_id}/revoke", response_model=DeviceResponse)
async def revoke_device(
    request: Request,
    device_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Permanently revoke a device, invalidate all its sessions/tokens, and drop sockets."""
    result = await DeviceService(session).revoke_device(
        current_user.user_id, device_id
    )
    await request.app.state.ws_manager.disconnect_device(
        current_user.user_id, device_id, code=4403
    )
    return result


@router.delete("/{device_id}", response_model=DeviceResponse)
async def disable_device(
    request: Request,
    device_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> DeviceResponse:
    """Safely disable a device (``DISABLED``), revoke active sessions, and drop sockets."""
    result = await DeviceService(session).disable_device(
        current_user.user_id, device_id
    )
    await request.app.state.ws_manager.disconnect_device(
        current_user.user_id, device_id, code=4403
    )
    return result
