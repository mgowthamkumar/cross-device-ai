"""Device session preparation model (Phase I2 — no login or tokens yet)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.models.base import Base, UTCDateTime, utcnow, uuid7
from app.models.enums import SessionStatus

if TYPE_CHECKING:
    from app.models.device import Device
    from app.models.refresh_token import RefreshToken
    from app.models.user import User

_VALID_SESSION_STATUSES_SQL = ", ".join(f"'{item.value}'" for item in SessionStatus)


class DeviceSession(Base):
    """Historical/active session tracking stub for future authentication phases.

    Stores zero plaintext passwords, access tokens, or refresh tokens.
    """

    __tablename__ = "device_sessions"
    __table_args__ = (
        sa.CheckConstraint(
            f"session_status IN ({_VALID_SESSION_STATUSES_SQL})",
            name="valid_session_status",
        ),
        sa.CheckConstraint("expires_at > created_at", name="expires_after_created"),
        sa.CheckConstraint(
            "session_status != 'REVOKED' OR revoked_at IS NOT NULL",
            name="revoked_requires_timestamp",
        ),
        sa.Index("ix_device_sessions_user_id", "user_id"),
        sa.Index("ix_device_sessions_device_id", "device_id"),
        sa.Index("ix_device_sessions_device_status", "device_id", "session_status"),
        sa.Index("ix_device_sessions_expires_at", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    device_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("devices.id", ondelete="CASCADE"),
        nullable=False,
    )
    session_status: Mapped[str] = mapped_column(
        sa.Text,
        nullable=False,
        default=SessionStatus.ACTIVE.value,
        server_default=SessionStatus.ACTIVE.value,
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="sessions")
    device: Mapped[Device] = relationship(back_populates="sessions")
    refresh_tokens: Mapped[list[RefreshToken]] = relationship(
        back_populates="session",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    @validates("session_status")
    def _validate_session_status(self, _key: str, value: str | SessionStatus) -> str:
        raw = value.value if isinstance(value, SessionStatus) else str(value).strip()
        try:
            return SessionStatus(raw).value
        except ValueError:
            allowed = ", ".join(item.value for item in SessionStatus)
            raise ValueError(f"session_status must be one of {allowed}.") from None

    def __repr__(self) -> str:
        return (
            f"<DeviceSession id={self.id} device_id={self.device_id} "
            f"status={self.session_status}>"
        )
