"""Tests for Alembic upgrade, downgrade, unrelated-table safety, and model drift."""

from __future__ import annotations

import asyncio

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.runtime.migration import MigrationContext
from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection

from app.core.database import build_async_engine
from app.models import Base
from tests.conftest import make_alembic_config, make_test_settings

EXPECTED_TABLES = {
    "users",
    "devices",
    "device_metadata",
    "device_sessions",
    "device_pairings",
    "refresh_tokens",
}


def test_alembic_upgrade_downgrade_and_preserves_unrelated_tables(
    test_db_url: str,
) -> None:
    alembic_cfg = make_alembic_config(test_db_url)

    async def _create_unrelated() -> None:
        engine = build_async_engine(make_test_settings(test_db_url))
        try:
            async with engine.begin() as conn:
                await conn.execute(
                    text("CREATE TABLE unrelated_audit (id INTEGER PRIMARY KEY, note TEXT)")
                )
                await conn.execute(
                    text("INSERT INTO unrelated_audit (id, note) VALUES (1, 'keep-me')")
                )
        finally:
            await engine.dispose()

    asyncio.run(_create_unrelated())

    # Upgrade to head.
    command.upgrade(alembic_cfg, "head")

    async def _inspect_upgraded() -> tuple[set[str], list[tuple[object, ...]], dict[str, set[str]]]:
        engine = build_async_engine(make_test_settings(test_db_url))
        try:
            async with engine.connect() as conn:
                def _check(sync_conn: Connection) -> tuple[set[str], list[tuple[object, ...]], dict[str, set[str]]]:
                    insp = inspect(sync_conn)
                    tables = set(insp.get_table_names())
                    indexes = {
                        tbl: {
                            name
                            for idx in insp.get_indexes(tbl)
                            if (name := idx["name"]) is not None
                        }
                        for tbl in EXPECTED_TABLES
                    }
                    ctx = MigrationContext.configure(
                        sync_conn,
                        opts={
                            "target_metadata": Base.metadata,
                            "compare_type": True,
                            "compare_server_default": False,
                            "include_object": lambda _obj, name, type_, _ref, _cmp: (
                                False if type_ == "table" and name == "unrelated_audit" else True
                            ),
                        },
                    )
                    diffs = compare_metadata(ctx, Base.metadata)
                    return tables, diffs, indexes

                return await conn.run_sync(_check)
        finally:
            await engine.dispose()

    tables, diffs, indexes = asyncio.run(_inspect_upgraded())
    assert EXPECTED_TABLES.issubset(tables)
    assert "unrelated_audit" in tables
    assert "ix_devices_owner_user_id" in indexes["devices"]
    assert "ix_device_sessions_user_id" in indexes["device_sessions"]
    assert "ix_device_sessions_device_id" in indexes["device_sessions"]
    assert "ix_device_pairings_user_id" in indexes["device_pairings"]
    assert "ix_device_pairings_device_id" in indexes["device_pairings"]
    assert "ix_refresh_tokens_session_id" in indexes["refresh_tokens"]
    assert "ix_refresh_tokens_family_id" in indexes["refresh_tokens"]
    # Zero schema drift between migrated tables and SQLAlchemy models.
    assert diffs == []

    # Downgrade to base drops only the 5 migration tables, preserving unrelated data.
    command.downgrade(alembic_cfg, "base")

    async def _inspect_downgraded() -> tuple[set[str], str]:
        engine = build_async_engine(make_test_settings(test_db_url))
        try:
            async with engine.connect() as conn:
                tables_after = await conn.run_sync(
                    lambda sc: set(inspect(sc).get_table_names())
                )
                note = (
                    await conn.execute(text("SELECT note FROM unrelated_audit WHERE id = 1"))
                ).scalar_one()
                return tables_after, str(note)
        finally:
            await engine.dispose()

    tables_after, note = asyncio.run(_inspect_downgraded())
    assert EXPECTED_TABLES.isdisjoint(tables_after)
    assert "unrelated_audit" in tables_after
    assert note == "keep-me"

    # Re-applying upgrade head must be reproducible.
    command.upgrade(alembic_cfg, "head")
