"""User database model (Phase I2)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.models.base import Base, UTCDateTime, utcnow, uuid7

if TYPE_CHECKING:
    from app.models.device import Device
    from app.models.device_pairing import DevicePairing
    from app.models.device_session import DeviceSession


class User(Base):
    """Represents a Synapse AI account owning one or more cross-device clients.

    No plaintext passwords or auth tokens are stored in this table in Phase I2.
    """

    __tablename__ = "users"
    __table_args__ = (
        sa.CheckConstraint("length(trim(email)) > 0", name="email_non_empty"),
        sa.CheckConstraint(
            "username IS NULL OR length(trim(username)) > 0",
            name="username_non_empty",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    email: Mapped[str] = mapped_column(sa.Text, nullable=False, unique=True)
    username: Mapped[str | None] = mapped_column(sa.Text, nullable=True, unique=True)
    # Argon2id password hash (never plaintext; nullable only for legacy I2 rows).
    password_hash: Mapped[str | None] = mapped_column(sa.Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(
        sa.Boolean,
        nullable=False,
        default=True,
        server_default=sa.true(),
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=utcnow,
        onupdate=utcnow,
        server_default=sa.func.now(),
    )

    devices: Mapped[list[Device]] = relationship(
        back_populates="owner",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    sessions: Mapped[list[DeviceSession]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    pairings: Mapped[list[DevicePairing]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    @validates("email")
    def _normalize_email(self, _key: str, value: str) -> str:
        normalized = value.strip().lower()
        if not normalized:
            raise ValueError("User email must not be empty.")
        return normalized

    @validates("username")
    def _normalize_username(self, _key: str, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("User username must not be blank.")
        return normalized

    def __repr__(self) -> str:
        return f"<User id={self.id} is_active={self.is_active}>"
