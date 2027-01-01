"""Repository helpers for ``Device`` and ``DeviceMetadata`` entities."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.device import Device
from app.models.device_metadata import DeviceMetadata
from app.models.enums import DeviceStatus, DeviceType


class DeviceRepository:
    """Encapsulates owner-scoped queries and persistence for devices."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get_by_id_for_owner(
        self, device_id: uuid.UUID, owner_user_id: uuid.UUID
    ) -> Device | None:
        stmt = (
            select(Device)
            .where(Device.id == device_id, Device.owner_user_id == owner_user_id)
            .options(selectinload(Device.device_metadata))
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_identifier(self, device_identifier: str) -> Device | None:
        stmt = select(Device).where(Device.device_identifier == device_identifier)
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_by_owner(
        self,
        owner_user_id: uuid.UUID,
        *,
        status: DeviceStatus | None = None,
        device_type: DeviceType | None = None,
    ) -> list[Device]:
        stmt = (
            select(Device)
            .where(Device.owner_user_id == owner_user_id)
            .options(selectinload(Device.device_metadata))
            .order_by(Device.created_at.desc())
        )
        if status is not None:
            stmt = stmt.where(Device.status == status.value)
        if device_type is not None:
            stmt = stmt.where(Device.device_type == device_type.value)
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def add(self, device: Device, metadata: DeviceMetadata | None = None) -> Device:
        self._session.add(device)
        if metadata is not None:
            self._session.add(metadata)
        await self._session.flush()
        return device

    async def upsert_metadata(
        self,
        device: Device,
        *,
        os_version: str | None,
        app_version: str | None,
        capabilities: dict[str, Any] | None,
        platform_info: dict[str, Any] | None,
        now: datetime,
    ) -> DeviceMetadata:
        existing = device.device_metadata
        if existing is None:
            meta = DeviceMetadata(
                device_id=device.id,
                os_version=os_version,
                app_version=app_version,
                capabilities=dict(capabilities or {}),
                platform_info=dict(platform_info or {}),
                reported_at=now,
                updated_at=now,
            )
            self._session.add(meta)
            device.device_metadata = meta
            await self._session.flush()
            return meta

        if os_version is not None:
            existing.os_version = os_version
        if app_version is not None:
            existing.app_version = app_version
        if capabilities is not None:
            existing.capabilities = dict(capabilities)
        if platform_info is not None:
            existing.platform_info = dict(platform_info)
        existing.reported_at = now
        existing.updated_at = now
        await self._session.flush()
        return existing
