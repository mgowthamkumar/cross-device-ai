"""Device database model (Phase I2)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.models.base import Base, UTCDateTime, utcnow, uuid7
from app.models.enums import DeviceStatus, DeviceType

if TYPE_CHECKING:
    from app.models.device_metadata import DeviceMetadata
    from app.models.device_pairing import DevicePairing
    from app.models.device_session import DeviceSession
    from app.models.user import User

_VALID_DEVICE_TYPES_SQL = ", ".join(f"'{item.value}'" for item in DeviceType)
_VALID_DEVICE_STATUSES_SQL = ", ".join(f"'{item.value}'" for item in DeviceStatus)


class Device(Base):
    """Represents an Android or Windows Laptop client owned by a ``User``."""

    __tablename__ = "devices"
    __table_args__ = (
        sa.CheckConstraint(
            f"device_type IN ({_VALID_DEVICE_TYPES_SQL})",
            name="valid_device_type",
        ),
        sa.CheckConstraint(
            f"status IN ({_VALID_DEVICE_STATUSES_SQL})",
            name="valid_device_status",
        ),
        sa.CheckConstraint("length(trim(device_name)) > 0", name="device_name_non_empty"),
        sa.CheckConstraint("length(trim(platform)) > 0", name="platform_non_empty"),
        sa.CheckConstraint(
            "length(trim(device_identifier)) > 0",
            name="device_identifier_non_empty",
        ),
        sa.Index("ix_devices_owner_user_id", "owner_user_id"),
        sa.Index("ix_devices_owner_status", "owner_user_id", "status"),
        sa.Index("ix_devices_type_status", "device_type", "status"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    owner_user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    device_name: Mapped[str] = mapped_column(sa.Text, nullable=False)
    device_type: Mapped[str] = mapped_column(sa.Text, nullable=False)
    platform: Mapped[str] = mapped_column(sa.Text, nullable=False)
    device_identifier: Mapped[str] = mapped_column(sa.Text, nullable=False, unique=True)
    status: Mapped[str] = mapped_column(
        sa.Text,
        nullable=False,
        default=DeviceStatus.PENDING.value,
        server_default=DeviceStatus.PENDING.value,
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
    last_seen_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    owner: Mapped[User] = relationship(back_populates="devices")
    device_metadata: Mapped[DeviceMetadata | None] = relationship(
        back_populates="device",
        uselist=False,
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    sessions: Mapped[list[DeviceSession]] = relationship(
        back_populates="device",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    pairings: Mapped[list[DevicePairing]] = relationship(
        back_populates="device",
        passive_deletes=True,
    )

    @validates("device_type")
    def _validate_device_type(self, _key: str, value: str | DeviceType) -> str:
        raw = value.value if isinstance(value, DeviceType) else str(value).strip()
        try:
            return DeviceType(raw).value
        except ValueError:
            allowed = ", ".join(item.value for item in DeviceType)
            raise ValueError(f"device_type must be one of {allowed}.") from None

    @validates("status")
    def _validate_status(self, _key: str, value: str | DeviceStatus) -> str:
        raw = value.value if isinstance(value, DeviceStatus) else str(value).strip()
        try:
            return DeviceStatus(raw).value
        except ValueError:
            allowed = ", ".join(item.value for item in DeviceStatus)
            raise ValueError(f"status must be one of {allowed}.") from None

    def __repr__(self) -> str:
        return (
            f"<Device id={self.id} device_type={self.device_type} status={self.status}>"
        )
