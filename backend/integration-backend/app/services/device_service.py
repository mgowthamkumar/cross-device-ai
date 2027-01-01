"""Device registration and management service layer (Phase I3)."""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ConflictError, NotFoundError
from app.models.device import Device
from app.models.device_metadata import DeviceMetadata
from app.models.enums import DeviceStatus, DeviceType
from app.models.base import utcnow
from app.repositories.device_repository import DeviceRepository
from app.repositories.session_repository import SessionRepository
from app.schemas.device import (
    DeviceMetadataPayload,
    DeviceMetadataResponse,
    DeviceRegisterRequest,
    DeviceResponse,
    DeviceUpdateRequest,
)

logger = logging.getLogger("synapse.integration.devices")

# Explicit lifecycle transitions (REVOKED is terminal until Phase I4 re-registration).
_ALLOWED_STATUS_TRANSITIONS: dict[DeviceStatus, frozenset[DeviceStatus]] = {
    DeviceStatus.PENDING: frozenset(
        {DeviceStatus.ACTIVE, DeviceStatus.DISABLED, DeviceStatus.REVOKED}
    ),
    DeviceStatus.ACTIVE: frozenset({DeviceStatus.DISABLED, DeviceStatus.REVOKED}),
    DeviceStatus.DISABLED: frozenset({DeviceStatus.ACTIVE, DeviceStatus.REVOKED}),
    DeviceStatus.REVOKED: frozenset(),
}


def serialize_device(
    device: Device, metadata: DeviceMetadata | None = None
) -> DeviceResponse:
    """Convert ORM models into a safe ``DeviceResponse`` without lazy loading."""
    meta_obj = metadata if metadata is not None else device.__dict__.get("device_metadata")
    meta_resp = (
        DeviceMetadataResponse(
            os_version=meta_obj.os_version,
            app_version=meta_obj.app_version,
            capabilities=dict(meta_obj.capabilities or {}),
            platform_info=dict(meta_obj.platform_info or {}),
            reported_at=meta_obj.reported_at,
            updated_at=meta_obj.updated_at,
        )
        if meta_obj is not None
        else None
    )
    return DeviceResponse(
        id=device.id,
        owner_user_id=device.owner_user_id,
        device_name=device.device_name,
        device_type=DeviceType(device.device_type),
        platform=device.platform,
        device_identifier=device.device_identifier,
        status=DeviceStatus(device.status),
        created_at=device.created_at,
        updated_at=device.updated_at,
        last_seen_at=device.last_seen_at,
        metadata=meta_resp,
    )


class DeviceService:
    """Owner-scoped device registration, inspection, metadata, and status service."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session
        self._repo = DeviceRepository(session)
        self._sessions = SessionRepository(session)

    async def register_device(
        self,
        owner_user_id: uuid.UUID,
        payload: DeviceRegisterRequest,
        *,
        initial_status: DeviceStatus = DeviceStatus.PENDING,
        commit: bool = True,
    ) -> tuple[Device, DeviceMetadata | None]:
        """Register a new Android or Windows laptop device for ``owner_user_id``."""
        existing = await self._repo.get_by_identifier(payload.device_identifier)
        if existing is not None:
            raise ConflictError(
                "A device with this identifier is already registered.",
                error_code="duplicate_device",
            )

        now = utcnow()
        device = Device(
            owner_user_id=owner_user_id,
            device_name=payload.device_name,
            device_type=payload.device_type,
            platform=payload.platform,
            device_identifier=payload.device_identifier,
            status=initial_status,
            created_at=now,
            updated_at=now,
            last_seen_at=now if initial_status is DeviceStatus.ACTIVE else None,
        )
        metadata: DeviceMetadata | None = None
        if payload.metadata is not None:
            metadata = DeviceMetadata(
                device=device,
                os_version=payload.metadata.os_version,
                app_version=payload.metadata.app_version,
                capabilities=dict(payload.metadata.capabilities or {}),
                platform_info=dict(payload.metadata.platform_info or {}),
                reported_at=now,
                updated_at=now,
            )

        try:
            await self._repo.add(device, metadata)
            if commit:
                await self._session.commit()
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(
                "A device with this identifier is already registered.",
                error_code="duplicate_device",
            ) from None

        logger.info(
            "Device registered | device_id=%s | type=%s | status=%s",
            device.id,
            device.device_type,
            device.status,
        )
        return device, metadata

    async def list_devices(
        self,
        owner_user_id: uuid.UUID,
        *,
        status: DeviceStatus | None = None,
        device_type: DeviceType | None = None,
    ) -> list[DeviceResponse]:
        devices = await self._repo.list_by_owner(
            owner_user_id, status=status, device_type=device_type
        )
        return [serialize_device(device) for device in devices]

    async def get_device(
        self, owner_user_id: uuid.UUID, device_id: uuid.UUID
    ) -> DeviceResponse:
        device = await self._repo.get_by_id_for_owner(device_id, owner_user_id)
        if device is None:
            raise NotFoundError("Device not found.", error_code="device_not_found")
        return serialize_device(device)

    async def update_metadata(
        self,
        owner_user_id: uuid.UUID,
        device_id: uuid.UUID,
        payload: DeviceMetadataPayload,
    ) -> DeviceResponse:
        device = await self._repo.get_by_id_for_owner(device_id, owner_user_id)
        if device is None:
            raise NotFoundError("Device not found.", error_code="device_not_found")
        if device.status == DeviceStatus.REVOKED.value:
            raise ConflictError(
                "Cannot update metadata for a revoked device.",
                error_code="device_revoked",
            )

        now = utcnow()
        metadata = await self._repo.upsert_metadata(
            device,
            os_version=payload.os_version,
            app_version=payload.app_version,
            capabilities=payload.capabilities,
            platform_info=payload.platform_info,
            now=now,
        )
        device.last_seen_at = now
        device.updated_at = now
        await self._session.commit()
        logger.info("Device metadata updated | device_id=%s", device.id)
        return serialize_device(device, metadata)

    async def update_device(
        self,
        owner_user_id: uuid.UUID,
        device_id: uuid.UUID,
        payload: DeviceUpdateRequest,
    ) -> DeviceResponse:
        device = await self._repo.get_by_id_for_owner(device_id, owner_user_id)
        if device is None:
            raise NotFoundError("Device not found.", error_code="device_not_found")
        if device.status == DeviceStatus.REVOKED.value:
            raise ConflictError(
                "Cannot update a revoked device.",
                error_code="device_revoked",
            )
        now = utcnow()
        metadata = device.__dict__.get("device_metadata")
        if payload.device_name is not None:
            device.device_name = payload.device_name
        if payload.metadata is not None:
            metadata = await self._repo.upsert_metadata(
                device,
                os_version=payload.metadata.os_version,
                app_version=payload.metadata.app_version,
                capabilities=payload.metadata.capabilities,
                platform_info=payload.metadata.platform_info,
                now=now,
            )
            device.last_seen_at = now
        device.updated_at = now
        await self._session.commit()
        logger.info("Device updated | device_id=%s", device.id)
        return serialize_device(device, metadata)

    async def update_status(
        self,
        owner_user_id: uuid.UUID,
        device_id: uuid.UUID,
        new_status: DeviceStatus,
    ) -> DeviceResponse:
        device = await self._repo.get_by_id_for_owner(device_id, owner_user_id)
        if device is None:
            raise NotFoundError("Device not found.", error_code="device_not_found")

        current_status = DeviceStatus(device.status)
        if current_status is new_status:
            return serialize_device(device)
        if new_status not in _ALLOWED_STATUS_TRANSITIONS[current_status]:
            raise ConflictError(
                f"Cannot transition device status from {current_status.value} to {new_status.value}.",
                error_code="invalid_status_transition",
            )

        now = utcnow()
        device.status = new_status.value
        device.updated_at = now
        if new_status is DeviceStatus.ACTIVE:
            device.last_seen_at = now
        elif new_status in (DeviceStatus.REVOKED, DeviceStatus.DISABLED):
            # Immediately invalidate active sessions & refresh tokens on revoke/disable.
            await self._sessions.revoke_all_for_device(device.id, now)
        await self._session.commit()
        logger.info(
            "Device status updated | device_id=%s | from=%s | to=%s",
            device.id,
            current_status.value,
            new_status.value,
        )
        return serialize_device(device)

    async def revoke_device(
        self, owner_user_id: uuid.UUID, device_id: uuid.UUID
    ) -> DeviceResponse:
        """Permanently revoke a device and all its sessions/refresh tokens."""
        return await self.update_status(owner_user_id, device_id, DeviceStatus.REVOKED)

    async def disable_device(
        self, owner_user_id: uuid.UUID, device_id: uuid.UUID
    ) -> DeviceResponse:
        """Safely disable a device while preserving historical records."""
        return await self.update_status(owner_user_id, device_id, DeviceStatus.DISABLED)

    async def record_last_seen(
        self, owner_user_id: uuid.UUID, device_id: uuid.UUID
    ) -> DeviceResponse:
        """Update a device's ``last_seen_at`` UTC timestamp."""
        device = await self._repo.get_by_id_for_owner(device_id, owner_user_id)
        if device is None:
            raise NotFoundError("Device not found.", error_code="device_not_found")
        now = utcnow()
        device.last_seen_at = now
        device.updated_at = now
        await self._session.commit()
        return serialize_device(device)
