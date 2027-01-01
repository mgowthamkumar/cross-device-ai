"""Tests for Phase I2 SQLAlchemy models, constraints, relationships, and UTC timestamps."""

from __future__ import annotations

import asyncio
import uuid
from datetime import timedelta, timezone

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import selectinload

from app.models import (
    Device,
    DeviceMetadata,
    DevicePairing,
    DeviceSession,
    DeviceStatus,
    DeviceType,
    PairingStatus,
    SessionStatus,
    User,
    utcnow,
)


def _session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


def test_user_device_metadata_session_pairing_relationships(
    migrated_db_url: str,
) -> None:
    from app.core.database import build_async_engine
    from tests.conftest import make_test_settings

    async def _run() -> None:
        engine = build_async_engine(make_test_settings(migrated_db_url))
        try:
            async with _session_factory(engine)() as session:
                user = User(email="  Alice@Example.com  ", username="alice")
                laptop = Device(
                    owner=user,
                    device_name="Work Laptop",
                    device_type=DeviceType.WINDOWS_LAPTOP,
                    platform="windows-11",
                    device_identifier="win-id-0001",
                    status=DeviceStatus.ACTIVE,
                    last_seen_at=utcnow(),
                )
                phone = Device(
                    owner=user,
                    device_name="Pixel Phone",
                    device_type=DeviceType.ANDROID,
                    platform="android-15",
                    device_identifier="and-id-0001",
                    status=DeviceStatus.PENDING,
                )
                metadata = DeviceMetadata(
                    device=laptop,
                    os_version="11 24H2",
                    app_version="0.1.0",
                    capabilities={"voice": True, "notifications": True},
                    platform_info={"arch": "x64"},
                )
                now = utcnow()
                sess_one = DeviceSession(
                    user=user,
                    device=laptop,
                    session_status=SessionStatus.EXPIRED,
                    created_at=now - timedelta(hours=2),
                    expires_at=now - timedelta(hours=1),
                )
                sess_two = DeviceSession(
                    user=user,
                    device=laptop,
                    session_status=SessionStatus.ACTIVE,
                    created_at=now,
                    expires_at=now + timedelta(hours=1),
                )
                pairing_pending = DevicePairing(
                    pairing_identifier="pair-corr-00001",
                    user=user,
                    device=None,
                    pairing_status=PairingStatus.PENDING,
                    created_at=now,
                    expires_at=now + timedelta(minutes=10),
                )
                pairing_done = DevicePairing(
                    pairing_identifier="pair-corr-00002",
                    user=user,
                    device=phone,
                    pairing_status=PairingStatus.PAIRED,
                    created_at=now,
                    expires_at=now + timedelta(minutes=10),
                )
                session.add_all(
                    [user, laptop, phone, metadata, sess_one, sess_two, pairing_pending, pairing_done]
                )
                await session.commit()

                # Verify UUIDv7 PK, normalized email, UTC timestamps, and relationships.
                loaded_user = (
                    await session.execute(
                        select(User)
                        .where(User.id == user.id)
                        .options(
                            selectinload(User.devices).selectinload(Device.device_metadata),
                            selectinload(User.devices).selectinload(Device.sessions),
                            selectinload(User.pairings),
                        )
                    )
                ).scalar_one()

                assert loaded_user.email == "alice@example.com"
                assert loaded_user.id.version == 7
                assert loaded_user.created_at.tzinfo == timezone.utc
                assert len(loaded_user.devices) == 2
                assert len(loaded_user.pairings) == 2

                by_type = {d.device_type: d for d in loaded_user.devices}
                assert by_type["WINDOWS_LAPTOP"].device_metadata is not None
                assert by_type["WINDOWS_LAPTOP"].device_metadata.capabilities == {
                    "voice": True,
                    "notifications": True,
                }
                assert len(by_type["WINDOWS_LAPTOP"].sessions) == 2
                assert by_type["ANDROID"].last_seen_at is None
                assert by_type["ANDROID"].status == "PENDING"
        finally:
            await engine.dispose()

    asyncio.run(_run())


def test_device_type_and_status_validation() -> None:
    with pytest.raises(ValueError, match="device_type"):
        Device(
            owner_user_id=uuid.uuid4(),
            device_name="Bad Device",
            device_type="IOS",
            platform="ios",
            device_identifier="ios-001",
        )
    with pytest.raises(ValueError, match="status"):
        Device(
            owner_user_id=uuid.uuid4(),
            device_name="Bad Status",
            device_type=DeviceType.ANDROID,
            platform="android",
            device_identifier="and-002",
            status="ONLINE",
        )
    with pytest.raises(ValueError, match="session_status"):
        DeviceSession(
            user_id=uuid.uuid4(),
            device_id=uuid.uuid4(),
            session_status="UNKNOWN",
            expires_at=utcnow() + timedelta(minutes=5),
        )
    with pytest.raises(ValueError, match="pairing_status"):
        DevicePairing(
            pairing_identifier="pair-valid-1234",
            user_id=uuid.uuid4(),
            pairing_status="ACCEPTED",
            expires_at=utcnow() + timedelta(minutes=5),
        )


def test_unique_and_foreign_key_and_check_constraints(migrated_db_url: str) -> None:
    from app.core.database import build_async_engine
    from tests.conftest import make_test_settings

    async def _run() -> None:
        engine = build_async_engine(make_test_settings(migrated_db_url))
        try:
            async with _session_factory(engine)() as session:
                u1 = User(email="dup@example.com", username="dupuser")
                session.add(u1)
                await session.commit()
                u1_id = u1.id

                # Duplicate email rejected.
                session.add(User(email="dup@example.com", username="other"))
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # Duplicate username rejected.
                session.add(User(email="other@example.com", username="dupuser"))
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # Foreign key violation rejected on devices (PRAGMA foreign_keys=ON).
                session.add(
                    Device(
                        owner_user_id=uuid.uuid4(),
                        device_name="Orphan",
                        device_type=DeviceType.ANDROID,
                        platform="android",
                        device_identifier="orphan-1",
                    )
                )
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # Duplicate device_identifier rejected.
                d1 = Device(
                    owner_user_id=u1_id,
                    device_name="First",
                    device_type=DeviceType.WINDOWS_LAPTOP,
                    platform="windows",
                    device_identifier="unique-dev-01",
                )
                session.add(d1)
                await session.commit()
                d1_id = d1.id

                session.add(
                    Device(
                        owner_user_id=u1_id,
                        device_name="Second",
                        device_type=DeviceType.WINDOWS_LAPTOP,
                        platform="windows",
                        device_identifier="unique-dev-01",
                    )
                )
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # DB-level CHECK rejects invalid device_type even via raw SQL.
                with pytest.raises(IntegrityError):
                    await session.execute(
                        text(
                            "INSERT INTO devices (id, owner_user_id, device_name, "
                            "device_type, platform, device_identifier, status) "
                            "VALUES (:id, :uid, 'Raw', 'MACOS', 'mac', 'raw-1', 'PENDING')"
                        ),
                        {"id": uuid.uuid4().hex, "uid": u1_id.hex},
                    )
                await session.rollback()

                # DB-level CHECK rejects REVOKED session without revoked_at.
                now = utcnow()
                session.add(
                    DeviceSession(
                        user_id=u1_id,
                        device_id=d1_id,
                        session_status=SessionStatus.REVOKED,
                        created_at=now,
                        expires_at=now + timedelta(hours=1),
                        revoked_at=None,
                    )
                )
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # DB-level CHECK rejects short pairing identifier.
                session.add(
                    DevicePairing(
                        pairing_identifier="1234",
                        user_id=u1_id,
                        created_at=now,
                        expires_at=now + timedelta(minutes=5),
                    )
                )
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()

                # DB-level CHECK rejects expires_at <= created_at.
                session.add(
                    DevicePairing(
                        pairing_identifier="pair-expired-01",
                        user_id=u1_id,
                        created_at=now,
                        expires_at=now - timedelta(minutes=1),
                    )
                )
                with pytest.raises(IntegrityError):
                    await session.commit()
                await session.rollback()
        finally:
            await engine.dispose()

    asyncio.run(_run())
