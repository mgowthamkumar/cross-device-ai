"""Add hashed pairing secret and audit timestamps to device_pairings (Phase I3).

Revision ID: 0002_add_pairing_code_hash
Revises: 0001_initial_schema
Create Date: 2027-01-02 01:00:00.000000+00:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_add_pairing_code_hash"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("device_pairings") as batch_op:
        batch_op.add_column(sa.Column("pairing_code_hash", sa.Text(), nullable=True))
        batch_op.add_column(
            sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.add_column(
            sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True)
        )
        batch_op.create_unique_constraint(
            "uq_device_pairings_pairing_code_hash", ["pairing_code_hash"]
        )
        batch_op.create_check_constraint(
            "pairing_code_hash_sha256_len",
            "pairing_code_hash IS NULL OR length(pairing_code_hash) = 64",
        )


def downgrade() -> None:
    with op.batch_alter_table("device_pairings") as batch_op:
        batch_op.drop_constraint("pairing_code_hash_sha256_len", type_="check")
        batch_op.drop_constraint("uq_device_pairings_pairing_code_hash", type_="unique")
        batch_op.drop_column("cancelled_at")
        batch_op.drop_column("completed_at")
        batch_op.drop_column("pairing_code_hash")
