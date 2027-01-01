"""Non-sensitive device metadata model (Phase I2)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, UTCDateTime, utcnow, uuid7

if TYPE_CHECKING:
    from app.models.device import Device

_JSON_TYPE = sa.JSON().with_variant(JSONB(), "postgresql")


class DeviceMetadata(Base):
    """Stores non-sensitive platform, version, and capability metadata for a device."""

    __tablename__ = "device_metadata"

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    device_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("devices.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    os_version: Mapped[str | None] = mapped_column(sa.Text, nullable=True)
    app_version: Mapped[str | None] = mapped_column(sa.Text, nullable=True)
    capabilities: Mapped[dict[str, Any]] = mapped_column(
        _JSON_TYPE,
        nullable=False,
        default=dict,
        server_default=sa.text("'{}'"),
    )
    platform_info: Mapped[dict[str, Any]] = mapped_column(
        _JSON_TYPE,
        nullable=False,
        default=dict,
        server_default=sa.text("'{}'"),
    )
    reported_at: Mapped[datetime] = mapped_column(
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

    device: Mapped[Device] = relationship(back_populates="device_metadata")

    def __repr__(self) -> str:
        return f"<DeviceMetadata id={self.id} device_id={self.device_id}>"
