"""Device pairing preparation model (Phase I2 — no pairing workflow yet)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship, validates

from app.models.base import Base, UTCDateTime, utcnow, uuid7
from app.models.enums import PairingStatus

if TYPE_CHECKING:
    from app.models.device import Device
    from app.models.user import User

_VALID_PAIRING_STATUSES_SQL = ", ".join(f"'{item.value}'" for item in PairingStatus)


class DevicePairing(Base):
    """Preparation table for future cross-device pairing workflows.

    ``pairing_identifier`` is an opaque non-secret correlation ID, not a short
    PIN, password, or bearer credential. ``device_id`` stays nullable until the
    device finishes registration in a future phase.
    """

    __tablename__ = "device_pairings"
    __table_args__ = (
        sa.CheckConstraint(
            f"pairing_status IN ({_VALID_PAIRING_STATUSES_SQL})",
            name="valid_pairing_status",
        ),
        sa.CheckConstraint("expires_at > created_at", name="expires_after_created"),
        sa.CheckConstraint(
            "length(trim(pairing_identifier)) >= 8",
            name="pairing_identifier_min_length",
        ),
        sa.CheckConstraint(
            "pairing_code_hash IS NULL OR length(pairing_code_hash) = 64",
            name="pairing_code_hash_sha256_len",
        ),
        sa.Index("ix_device_pairings_user_id", "user_id"),
        sa.Index("ix_device_pairings_device_id", "device_id"),
        sa.Index("ix_device_pairings_status_expires", "pairing_status", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    pairing_identifier: Mapped[str] = mapped_column(sa.Text, nullable=False, unique=True)
    # SHA-256 hex digest of the temporary pairing secret (never store plaintext).
    pairing_code_hash: Mapped[str | None] = mapped_column(
        sa.Text, nullable=True, unique=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    device_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("devices.id", ondelete="SET NULL"),
        nullable=True,
    )
    pairing_status: Mapped[str] = mapped_column(
        sa.Text,
        nullable=False,
        default=PairingStatus.PENDING.value,
        server_default=PairingStatus.PENDING.value,
    )
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    cancelled_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="pairings")
    device: Mapped[Device | None] = relationship(back_populates="pairings")

    @validates("pairing_status")
    def _validate_pairing_status(self, _key: str, value: str | PairingStatus) -> str:
        raw = value.value if isinstance(value, PairingStatus) else str(value).strip()
        try:
            return PairingStatus(raw).value
        except ValueError:
            allowed = ", ".join(item.value for item in PairingStatus)
            raise ValueError(f"pairing_status must be one of {allowed}.") from None

    def __repr__(self) -> str:
        return (
            f"<DevicePairing id={self.id} status={self.pairing_status} "
            f"device_id={self.device_id}>"
        )
