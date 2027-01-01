"""Refresh-token model storing SHA-256 digests and rotation lineage (Phase I4)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, UTCDateTime, utcnow, uuid7

if TYPE_CHECKING:
    from app.models.device_session import DeviceSession


class RefreshToken(Base):
    """Hashed single-use refresh token belonging to a ``DeviceSession``.

    Never stores plaintext refresh tokens. Rotation sets ``used_at`` and links
    ``replaced_by_id``; presenting a used or revoked token revokes the entire
    ``family_id`` lineage and its owning session.
    """

    __tablename__ = "refresh_tokens"
    __table_args__ = (
        sa.CheckConstraint("length(token_hash) = 64", name="token_hash_sha256_len"),
        sa.CheckConstraint("expires_at > created_at", name="expires_after_created"),
        sa.Index("ix_refresh_tokens_session_id", "session_id"),
        sa.Index("ix_refresh_tokens_family_id", "family_id"),
        sa.Index("ix_refresh_tokens_expires_at", "expires_at"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        primary_key=True,
        default=uuid7,
    )
    session_id: Mapped[uuid.UUID] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("device_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    family_id: Mapped[uuid.UUID] = mapped_column(sa.Uuid(as_uuid=True), nullable=False)
    token_hash: Mapped[str] = mapped_column(sa.Text, nullable=False, unique=True)
    created_at: Mapped[datetime] = mapped_column(
        UTCDateTime,
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime, nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime, nullable=True)
    replaced_by_id: Mapped[uuid.UUID | None] = mapped_column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("refresh_tokens.id", ondelete="SET NULL"),
        nullable=True,
    )

    session: Mapped[DeviceSession] = relationship(back_populates="refresh_tokens")

    def __repr__(self) -> str:
        return (
            f"<RefreshToken id={self.id} session_id={self.session_id} "
            f"family_id={self.family_id} used={self.used_at is not None} "
            f"revoked={self.revoked_at is not None}>"
        )
