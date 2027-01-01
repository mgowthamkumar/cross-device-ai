"""Repository helpers for ``DeviceSession`` and ``RefreshToken`` (Phase I4)."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CursorResult, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.device_session import DeviceSession
from app.models.enums import SessionStatus
from app.models.refresh_token import RefreshToken


class SessionRepository:
    """Encapsulates session queries, atomic refresh rotation, and revocations."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def add_session(self, device_session: DeviceSession) -> DeviceSession:
        self._session.add(device_session)
        await self._session.flush()
        return device_session

    async def add_refresh_token(self, refresh_token: RefreshToken) -> RefreshToken:
        self._session.add(refresh_token)
        await self._session.flush()
        return refresh_token

    async def get_session_by_id_for_user(
        self, session_id: uuid.UUID, user_id: uuid.UUID
    ) -> DeviceSession | None:
        stmt = select(DeviceSession).where(
            DeviceSession.id == session_id,
            DeviceSession.user_id == user_id,
        )
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def list_sessions_for_user(self, user_id: uuid.UUID) -> list[DeviceSession]:
        stmt = (
            select(DeviceSession)
            .where(DeviceSession.user_id == user_id)
            .order_by(DeviceSession.created_at.desc())
        )
        result = await self._session.execute(stmt)
        return list(result.scalars().all())

    async def get_refresh_token_by_hash(
        self, token_hash: str, *, for_update: bool = False
    ) -> RefreshToken | None:
        stmt = (
            select(RefreshToken)
            .where(RefreshToken.token_hash == token_hash)
            .options(
                selectinload(RefreshToken.session).selectinload(DeviceSession.user),
                selectinload(RefreshToken.session).selectinload(DeviceSession.device),
            )
        )
        if for_update:
            bind = self._session.get_bind()
            if bind.dialect.name == "postgresql":
                stmt = stmt.with_for_update()
        result = await self._session.execute(stmt)
        return result.scalar_one_or_none()

    async def atomic_mark_token_used(
        self,
        token_id: uuid.UUID,
        replacement_id: uuid.UUID,
        now: datetime,
    ) -> bool:
        """Atomically consume a refresh token so concurrent rotation cannot reuse it."""
        stmt = (
            update(RefreshToken)
            .where(
                RefreshToken.id == token_id,
                RefreshToken.used_at.is_(None),
                RefreshToken.revoked_at.is_(None),
                RefreshToken.expires_at > now,
            )
            .values(used_at=now, replaced_by_id=replacement_id)
        )
        result = await self._session.execute(stmt)
        return isinstance(result, CursorResult) and result.rowcount == 1

    async def revoke_token_family(
        self, family_id: uuid.UUID, session_id: uuid.UUID, now: datetime
    ) -> None:
        """Revoke every refresh token in ``family_id`` and its owning session."""
        await self._session.execute(
            update(RefreshToken)
            .where(
                RefreshToken.family_id == family_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        await self.revoke_session(session_id, now)

    async def revoke_session(self, session_id: uuid.UUID, now: datetime) -> bool:
        result = await self._session.execute(
            update(DeviceSession)
            .where(
                DeviceSession.id == session_id,
                DeviceSession.session_status != SessionStatus.REVOKED.value,
            )
            .values(
                session_status=SessionStatus.REVOKED.value,
                revoked_at=now,
            )
        )
        await self._session.execute(
            update(RefreshToken)
            .where(
                RefreshToken.session_id == session_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        return isinstance(result, CursorResult) and result.rowcount == 1

    async def revoke_all_for_user(self, user_id: uuid.UUID, now: datetime) -> int:
        session_ids_stmt = select(DeviceSession.id).where(
            DeviceSession.user_id == user_id,
            DeviceSession.session_status != SessionStatus.REVOKED.value,
        )
        session_ids = list((await self._session.execute(session_ids_stmt)).scalars().all())
        if not session_ids:
            return 0
        await self._session.execute(
            update(DeviceSession)
            .where(DeviceSession.id.in_(session_ids))
            .values(
                session_status=SessionStatus.REVOKED.value,
                revoked_at=now,
            )
        )
        await self._session.execute(
            update(RefreshToken)
            .where(
                RefreshToken.session_id.in_(session_ids),
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        return len(session_ids)

    async def revoke_all_for_device(self, device_id: uuid.UUID, now: datetime) -> int:
        session_ids_stmt = select(DeviceSession.id).where(
            DeviceSession.device_id == device_id,
            DeviceSession.session_status != SessionStatus.REVOKED.value,
        )
        session_ids = list((await self._session.execute(session_ids_stmt)).scalars().all())
        if not session_ids:
            return 0
        await self._session.execute(
            update(DeviceSession)
            .where(DeviceSession.id.in_(session_ids))
            .values(
                session_status=SessionStatus.REVOKED.value,
                revoked_at=now,
            )
        )
        await self._session.execute(
            update(RefreshToken)
            .where(
                RefreshToken.session_id.in_(session_ids),
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        return len(session_ids)
