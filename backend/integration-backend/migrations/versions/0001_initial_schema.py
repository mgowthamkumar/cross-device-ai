"""Initial Synapse AI integration-backend schema (Phase I2).

Revision ID: 0001_initial_schema
Revises:
Create Date: 2027-01-02 00:00:00.000000+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0001_initial_schema"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_JSON_TYPE = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("email", sa.Text(), nullable=False),
        sa.Column("username", sa.Text(), nullable=True),
        sa.Column(
            "is_active",
            sa.Boolean(),
            nullable=False,
            server_default=sa.true(),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.PrimaryKeyConstraint("id", name="pk_users"),
        sa.UniqueConstraint("email", name="uq_users_email"),
        sa.UniqueConstraint("username", name="uq_users_username"),
        sa.CheckConstraint("length(trim(email)) > 0", name="email_non_empty"),
        sa.CheckConstraint(
            "username IS NULL OR length(trim(username)) > 0",
            name="username_non_empty",
        ),
    )

    op.create_table(
        "devices",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("device_name", sa.Text(), nullable=False),
        sa.Column("device_type", sa.Text(), nullable=False),
        sa.Column("platform", sa.Text(), nullable=False),
        sa.Column("device_identifier", sa.Text(), nullable=False),
        sa.Column(
            "status",
            sa.Text(),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_devices"),
        sa.ForeignKeyConstraint(
            ["owner_user_id"],
            ["users.id"],
            name="fk_devices_owner_user_id_users",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("device_identifier", name="uq_devices_device_identifier"),
        sa.CheckConstraint(
            "device_type IN ('ANDROID', 'WINDOWS_LAPTOP')",
            name="valid_device_type",
        ),
        sa.CheckConstraint(
            "status IN ('PENDING', 'ACTIVE', 'REVOKED', 'DISABLED')",
            name="valid_device_status",
        ),
        sa.CheckConstraint(
            "length(trim(device_name)) > 0",
            name="device_name_non_empty",
        ),
        sa.CheckConstraint(
            "length(trim(platform)) > 0",
            name="platform_non_empty",
        ),
        sa.CheckConstraint(
            "length(trim(device_identifier)) > 0",
            name="device_identifier_non_empty",
        ),
    )
    op.create_index("ix_devices_owner_user_id", "devices", ["owner_user_id"])
    op.create_index("ix_devices_owner_status", "devices", ["owner_user_id", "status"])
    op.create_index("ix_devices_type_status", "devices", ["device_type", "status"])

    op.create_table(
        "device_metadata",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("device_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("os_version", sa.Text(), nullable=True),
        sa.Column("app_version", sa.Text(), nullable=True),
        sa.Column(
            "capabilities",
            _JSON_TYPE,
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column(
            "platform_info",
            _JSON_TYPE,
            nullable=False,
            server_default=sa.text("'{}'"),
        ),
        sa.Column(
            "reported_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.PrimaryKeyConstraint("id", name="pk_device_metadata"),
        sa.ForeignKeyConstraint(
            ["device_id"],
            ["devices.id"],
            name="fk_device_metadata_device_id_devices",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("device_id", name="uq_device_metadata_device_id"),
    )

    op.create_table(
        "device_sessions",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("device_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column(
            "session_status",
            sa.Text(),
            nullable=False,
            server_default="ACTIVE",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_device_sessions"),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_device_sessions_user_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["device_id"],
            ["devices.id"],
            name="fk_device_sessions_device_id_devices",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint(
            "session_status IN ('ACTIVE', 'EXPIRED', 'REVOKED')",
            name="valid_session_status",
        ),
        sa.CheckConstraint(
            "expires_at > created_at",
            name="expires_after_created",
        ),
        sa.CheckConstraint(
            "session_status != 'REVOKED' OR revoked_at IS NOT NULL",
            name="revoked_requires_timestamp",
        ),
    )
    op.create_index("ix_device_sessions_user_id", "device_sessions", ["user_id"])
    op.create_index("ix_device_sessions_device_id", "device_sessions", ["device_id"])
    op.create_index(
        "ix_device_sessions_device_status",
        "device_sessions",
        ["device_id", "session_status"],
    )
    op.create_index("ix_device_sessions_expires_at", "device_sessions", ["expires_at"])

    op.create_table(
        "device_pairings",
        sa.Column("id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("pairing_identifier", sa.Text(), nullable=False),
        sa.Column("user_id", sa.Uuid(as_uuid=True), nullable=False),
        sa.Column("device_id", sa.Uuid(as_uuid=True), nullable=True),
        sa.Column(
            "pairing_status",
            sa.Text(),
            nullable=False,
            server_default="PENDING",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name="pk_device_pairings"),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_device_pairings_user_id_users",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["device_id"],
            ["devices.id"],
            name="fk_device_pairings_device_id_devices",
            ondelete="SET NULL",
        ),
        sa.UniqueConstraint(
            "pairing_identifier", name="uq_device_pairings_pairing_identifier"
        ),
        sa.CheckConstraint(
            "pairing_status IN ('PENDING', 'PAIRED', 'EXPIRED', 'CANCELLED')",
            name="valid_pairing_status",
        ),
        sa.CheckConstraint(
            "expires_at > created_at",
            name="expires_after_created",
        ),
        sa.CheckConstraint(
            "length(trim(pairing_identifier)) >= 8",
            name="pairing_identifier_min_length",
        ),
    )
    op.create_index("ix_device_pairings_user_id", "device_pairings", ["user_id"])
    op.create_index("ix_device_pairings_device_id", "device_pairings", ["device_id"])
    op.create_index(
        "ix_device_pairings_status_expires",
        "device_pairings",
        ["pairing_status", "expires_at"],
    )


def downgrade() -> None:
    # Drop only tables created by this migration in reverse dependency order.
    op.drop_index("ix_device_pairings_status_expires", table_name="device_pairings")
    op.drop_index("ix_device_pairings_device_id", table_name="device_pairings")
    op.drop_index("ix_device_pairings_user_id", table_name="device_pairings")
    op.drop_table("device_pairings")

    op.drop_index("ix_device_sessions_expires_at", table_name="device_sessions")
    op.drop_index("ix_device_sessions_device_status", table_name="device_sessions")
    op.drop_index("ix_device_sessions_device_id", table_name="device_sessions")
    op.drop_index("ix_device_sessions_user_id", table_name="device_sessions")
    op.drop_table("device_sessions")

    op.drop_table("device_metadata")

    op.drop_index("ix_devices_type_status", table_name="devices")
    op.drop_index("ix_devices_owner_status", table_name="devices")
    op.drop_index("ix_devices_owner_user_id", table_name="devices")
    op.drop_table("devices")

    op.drop_table("users")
