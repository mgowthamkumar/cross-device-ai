"""Repository helpers for ``DevicePairing`` with atomic state transitions."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CursorResult, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.device_pairing import DevicePairing
from app.models.enums import PairingStatus


class PairingRepository:
    """Encapsulates pairing queries and race-safe conditional updates."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add(self, pairing: DevicePairing) -> DevicePairing:
        self._session.add(pairing)
        await self._session.flush()
        return pairing

    async def get_by_identifier_for_user(
        self, pairing_identifier: str, user_id: uuid.UUID
    ) -> DevicePairing | None:
        stmt = select(DevicePairing).where(
            DevicePairing.pairing_identifier == pairing_identifier,
            DevicePairing.user_id == user_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def get_by_code_hash(
        self, code_hash: str, *, for_update: bool = False
    ) -> DevicePairing | None:
        stmt = select(DevicePairing).where(DevicePairing.pairing_code_hash == code_hash)
        if for_update:
            bind = self._session.get_bind()
            if bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update()
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def mark_expired(self, pairing_id: uuid.UUID, now: datetime) -> bool:
        stmt = (
            update(DevicePairing)
            .where(
                DevicePairing.id == pairing_id,
                DevicePairing.pairing_status == PairingStatus.PENDING.value,
                DevicePairing.expires_at <= now,
            )
            .values(pairing_status=PairingStatus.EXPIRED.value)
        )
        result = await self._session.execute(stmt)
        return isinstance(result, CursorResult) and result.rowcount == 1

    async def atomic_confirm(
        self,
        pairing_id: uuid.UUID,
        user_id: uuid.UUID,
        device_id: uuid.UUID,
        now: datetime,
    ) -> bool:
        """Atomically transition ``PENDING -> PAIRED`` preventing reuse and races."""
        stmt = (
            update(DevicePairing)
            .where(
                DevicePairing.id == pairing_id,
                DevicePairing.user_id == user_id,
                DevicePairing.pairing_status == PairingStatus.PENDING.value,
                DevicePairing.expires_at > now,
            )
            .values(
                pairing_status=PairingStatus.PAIRED.value,
                device_id=device_id,
                completed_at=now,
            )
        )
        result = await self._session.execute(stmt)
        return isinstance(result, CursorResult) and result.rowcount == 1

    async def atomic_cancel(
        self, pairing_id: uuid.UUID, user_id: uuid.UUID, now: datetime
    ) -> bool:
        """Atomically transition ``PENDING -> CANCELLED`` for the owning user."""
        stmt = (
            update(DevicePairing)
            .where(
                DevicePairing.id == pairing_id,
                DevicePairing.user_id == user_id,
                DevicePairing.pairing_status == PairingStatus.PENDING.value,
                DevicePairing.expires_at > now,
            )
            .values(
                pairing_status=PairingStatus.CANCELLED.value,
                cancelled_at=now,
            )
        )
        result = await self._session.execute(stmt)
        return isinstance(result, CursorResult) and result.rowcount == 1
