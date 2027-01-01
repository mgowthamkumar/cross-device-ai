"""Phase I3 tests for device registration, management, ownership, and auth boundary."""

from __future__ import annotations

import asyncio
import uuid

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import Environment, Settings
from app.core.database import build_async_engine
from app.models import User
from app.main import create_app
from tests.conftest import make_test_settings


async def _seed_users(database_url: str) -> tuple[uuid.UUID, uuid.UUID, uuid.UUID]:
    engine = build_async_engine(make_test_settings(database_url))
    try:
        factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with factory() as session:
            alice = User(email="alice@example.com", username="alice", is_active=True)
            bob = User(email="bob@example.com", username="bob", is_active=True)
            inactive = User(email="off@example.com", username="off", is_active=False)
            session.add_all([alice, bob, inactive])
            await session.commit()
            return alice.id, bob.id, inactive.id
    finally:
        await engine.dispose()


def test_production_rejects_dev_auth_header_toggle() -> None:
    with pytest.raises(ValueError, match="SYNAPSE_ENABLE_DEV_AUTH_HEADER"):
        Settings(
            environment=Environment.PRODUCTION,
            database_url="postgresql+asyncpg://app:Str0ng!Pass#99@db.local:5432/synapse",
            jwt_secret_key="q" * 48,
            allow_dev_auth_header=True,
        )


def test_register_android_laptop_list_get_duplicate_and_ownership(
    migrated_db_url: str,
) -> None:
    async def _run() -> None:
        alice_id, bob_id, _ = await _seed_users(migrated_db_url)
        settings = make_test_settings(migrated_db_url, allow_dev_auth_header=True)
        app = create_app(settings, configure_app_logging=False)
        alice_hdr = {"X-Dev-User-Id": str(alice_id)}
        bob_hdr = {"X-Dev-User-Id": str(bob_id)}

        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as client:
                # Register Android device.
                r_android = await client.post(
                    "/api/v1/devices",
                    headers=alice_hdr,
                    json={
                        "device_name": "Alice Pixel",
                        "device_type": "ANDROID",
                        "platform": "android-15",
                        "device_identifier": "and-alice-0001",
                        "metadata": {
                            "os_version": "15",
                            "app_version": "0.1.0",
                            "capabilities": {"voice": True},
                        },
                    },
                )
                assert r_android.status_code == 201
                android = r_android.json()
                assert android["owner_user_id"] == str(alice_id)
                assert android["device_type"] == "ANDROID"
                assert android["status"] == "PENDING"
                assert android["metadata"]["os_version"] == "15"
                assert android["last_seen_at"] is None

                # Register Windows laptop.
                r_win = await client.post(
                    "/api/v1/devices",
                    headers=alice_hdr,
                    json={
                        "device_name": "Alice Laptop",
                        "device_type": "WINDOWS_LAPTOP",
                        "platform": "windows-11",
                        "device_identifier": "win-alice-0001",
                    },
                )
                assert r_win.status_code == 201
                win = r_win.json()
                assert win["device_type"] == "WINDOWS_LAPTOP"
                assert win["metadata"] is None

                # Duplicate device_identifier rejected (even by another user).
                r_dup = await client.post(
                    "/api/v1/devices",
                    headers=bob_hdr,
                    json={
                        "device_name": "Bob Clone",
                        "device_type": "WINDOWS_LAPTOP",
                        "platform": "windows-11",
                        "device_identifier": "win-alice-0001",
                    },
                )
                assert r_dup.status_code == 409
                assert r_dup.json()["error"]["code"] == "duplicate_device"

                # Listing & filtering scoped to authenticated user.
                r_list_alice = await client.get("/api/v1/devices", headers=alice_hdr)
                assert r_list_alice.status_code == 200
                assert r_list_alice.json()["count"] == 2

                r_filter = await client.get(
                    "/api/v1/devices?device_type=ANDROID", headers=alice_hdr
                )
                assert r_filter.status_code == 200
                assert r_filter.json()["count"] == 1
                assert r_filter.json()["devices"][0]["id"] == android["id"]

                r_list_bob = await client.get("/api/v1/devices", headers=bob_hdr)
                assert r_list_bob.status_code == 200
                assert r_list_bob.json()["count"] == 0

                # Cross-user access denied (404 hides existence).
                assert (
                    await client.get(f"/api/v1/devices/{android['id']}", headers=bob_hdr)
                ).status_code == 404
                assert (
                    await client.put(
                        f"/api/v1/devices/{android['id']}/metadata",
                        headers=bob_hdr,
                        json={"app_version": "9.9.9"},
                    )
                ).status_code == 404
                assert (
                    await client.patch(
                        f"/api/v1/devices/{android['id']}/status",
                        headers=bob_hdr,
                        json={"status": "DISABLED"},
                    )
                ).status_code == 404
                assert (
                    await client.delete(
                        f"/api/v1/devices/{android['id']}", headers=bob_hdr
                    )
                ).status_code == 404

                # Owner can inspect, update metadata (updates last_seen_at), transition, and disable.
                r_get = await client.get(
                    f"/api/v1/devices/{win['id']}", headers=alice_hdr
                )
                assert r_get.status_code == 200

                r_meta = await client.put(
                    f"/api/v1/devices/{win['id']}/metadata",
                    headers=alice_hdr,
                    json={
                        "os_version": "11 24H2",
                        "app_version": "0.2.0",
                        "capabilities": {"clipboard": True},
                    },
                )
                assert r_meta.status_code == 200
                assert r_meta.json()["metadata"]["app_version"] == "0.2.0"
                assert r_meta.json()["last_seen_at"] is not None

                r_active = await client.patch(
                    f"/api/v1/devices/{win['id']}/status",
                    headers=alice_hdr,
                    json={"status": "ACTIVE"},
                )
                assert r_active.status_code == 200
                assert r_active.json()["status"] == "ACTIVE"

                r_disable = await client.delete(
                    f"/api/v1/devices/{win['id']}", headers=alice_hdr
                )
                assert r_disable.status_code == 200
                assert r_disable.json()["status"] == "DISABLED"

                # REVOKED is terminal.
                r_revoke = await client.patch(
                    f"/api/v1/devices/{win['id']}/status",
                    headers=alice_hdr,
                    json={"status": "REVOKED"},
                )
                assert r_revoke.status_code == 200
                r_re_enable = await client.patch(
                    f"/api/v1/devices/{win['id']}/status",
                    headers=alice_hdr,
                    json={"status": "ACTIVE"},
                )
                assert r_re_enable.status_code == 409
                assert r_re_enable.json()["error"]["code"] == "invalid_status_transition"

    asyncio.run(_run())


def test_unauthorized_and_validation_errors(migrated_db_url: str) -> None:
    async def _run() -> None:
        alice_id, _, inactive_id = await _seed_users(migrated_db_url)

        # Disabled dev header -> fails closed even with valid UUID.
        app_closed = create_app(
            make_test_settings(migrated_db_url, allow_dev_auth_header=False),
            configure_app_logging=False,
        )
        async with app_closed.router.lifespan_context(app_closed):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app_closed),
                base_url="http://testserver",
            ) as client:
                r = await client.get(
                    "/api/v1/devices", headers={"X-Dev-User-Id": str(alice_id)}
                )
                assert r.status_code == 401
                assert r.json()["error"]["code"] == "auth_not_configured"

        # Enabled dev header -> still rejects missing, malformed, unknown, and inactive users.
        app = create_app(
            make_test_settings(migrated_db_url, allow_dev_auth_header=True),
            configure_app_logging=False,
        )
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as client:
                assert (await client.get("/api/v1/devices")).status_code == 401
                assert (
                    await client.get(
                        "/api/v1/devices", headers={"X-Dev-User-Id": "not-a-uuid"}
                    )
                ).status_code == 401
                assert (
                    await client.get(
                        "/api/v1/devices", headers={"X-Dev-User-Id": str(uuid.uuid4())}
                    )
                ).status_code == 401
                assert (
                    await client.get(
                        "/api/v1/devices", headers={"X-Dev-User-Id": str(inactive_id)}
                    )
                ).status_code == 401

                alice_hdr = {"X-Dev-User-Id": str(alice_id)}
                # Rejects sensitive keys inside metadata and unknown fields.
                r_secret = await client.post(
                    "/api/v1/devices",
                    headers=alice_hdr,
                    json={
                        "device_name": "Bad Meta",
                        "device_type": "ANDROID",
                        "platform": "android",
                        "device_identifier": "and-bad-meta-1",
                        "metadata": {"capabilities": {"access_token": "leak-me"}},
                    },
                )
                assert r_secret.status_code == 422
                assert "leak-me" not in r_secret.text

                r_extra = await client.post(
                    "/api/v1/devices",
                    headers=alice_hdr,
                    json={
                        "device_name": "Extra",
                        "device_type": "IOS",
                        "platform": "ios",
                        "device_identifier": "ios-bad-1",
                        "unexpected": True,
                    },
                )
                assert r_extra.status_code == 422

    asyncio.run(_run())
