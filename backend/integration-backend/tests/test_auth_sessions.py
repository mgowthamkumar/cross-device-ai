"""Phase I4 tests for Argon2id auth, JWT tokens, rotation, reuse detection, and sessions."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.main import create_app
from app.models import Device, DeviceStatus, DeviceType, RefreshToken, User
from tests.conftest import make_test_settings


async def _seed_active_device(
    database_url: str,
    *,
    email: str,
    identifier: str,
    device_type: DeviceType = DeviceType.WINDOWS_LAPTOP,
    status: DeviceStatus = DeviceStatus.ACTIVE,
) -> tuple[uuid.UUID, uuid.UUID]:
    engine = build_async_engine(make_test_settings(database_url))
    try:
        factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with factory() as session:
            user = (
                await session.execute(select(User).where(User.email == email.lower()))
            ).scalar_one()
            device = Device(
                owner_user_id=user.id,
                device_name=f"Device {identifier}",
                device_type=device_type,
                platform="windows-11" if device_type is DeviceType.WINDOWS_LAPTOP else "android-15",
                device_identifier=identifier,
                status=status,
            )
            session.add(device)
            await session.commit()
            return user.id, device.id
    finally:
        await engine.dispose()


def test_argon2_hashing_and_expired_access_token_validation(migrated_db_url: str) -> None:
    raw_pw = "Str0ng!CrossDevice#42"
    digest = hash_password(raw_pw)
    assert digest.startswith("$argon2id$")
    assert raw_pw not in digest
    assert verify_password(digest, raw_pw) is True
    assert verify_password(digest, "wrong-password") is False
    assert verify_password(None, raw_pw) is False

    settings = make_test_settings(migrated_db_url, access_token_ttl_sec=60)
    past = datetime.now(timezone.utc) - timedelta(minutes=5)
    expired_token, _jti, _exp = create_access_token(
        user_id=uuid.uuid4(),
        device_id=uuid.uuid4(),
        session_id=uuid.uuid4(),
        settings=settings,
        now=past,
    )
    with pytest.raises(Exception, match="expired"):
        decode_access_token(expired_token, settings)


def test_full_auth_lifecycle_rotation_reuse_detection_and_revocation(
    migrated_db_url: str, caplog: pytest.LogCaptureFixture
) -> None:
    password = "Alice!SecurePassword#2027"

    async def _run() -> None:
        settings = make_test_settings(
            migrated_db_url,
            auth_rate_limit_requests=50,
            auth_rate_limit_window_sec=60,
        )
        app = create_app(settings, configure_app_logging=False)

        with caplog.at_level(logging.DEBUG, logger="synapse.integration"):
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app),
                    base_url="http://testserver",
                ) as client:
                    # 1. Register Alice & Bob (Argon2id hash persisted, never plaintext).
                    r_reg = await client.post(
                        "/api/v1/auth/register",
                        json={"email": "alice@example.com", "username": "alice", "password": password},
                    )
                    assert r_reg.status_code == 201
                    assert "password" not in r_reg.json()
                    assert "password_hash" not in r_reg.json()

                    assert (
                        await client.post(
                            "/api/v1/auth/register",
                            json={"email": "alice@example.com", "password": password},
                        )
                    ).status_code == 409

                    await client.post(
                        "/api/v1/auth/register",
                        json={"email": "bob@example.com", "username": "bob", "password": password},
                    )

                    # Seed active laptop, active phone, and revoked tablet for Alice.
                    _, laptop_id = await _seed_active_device(
                        migrated_db_url,
                        email="alice@example.com",
                        identifier="win-auth-01",
                    )
                    _, phone_id = await _seed_active_device(
                        migrated_db_url,
                        email="alice@example.com",
                        identifier="and-auth-01",
                        device_type=DeviceType.ANDROID,
                    )
                    _, revoked_id = await _seed_active_device(
                        migrated_db_url,
                        email="alice@example.com",
                        identifier="and-revoked-01",
                        device_type=DeviceType.ANDROID,
                        status=DeviceStatus.REVOKED,
                    )

                    # 2. Invalid credentials and revoked device blocked.
                    assert (
                        await client.post(
                            "/api/v1/auth/login",
                            json={
                                "email": "alice@example.com",
                                "password": "wrong-password-123",
                                "device_id": str(laptop_id),
                            },
                        )
                    ).status_code == 401

                    r_revoked_login = await client.post(
                        "/api/v1/auth/login",
                        json={
                            "email": "alice@example.com",
                            "password": password,
                            "device_id": str(revoked_id),
                        },
                    )
                    assert r_revoked_login.status_code == 403
                    assert r_revoked_login.json()["error"]["code"] == "device_revoked"

                    # Bob cannot log into Alice's device.
                    assert (
                        await client.post(
                            "/api/v1/auth/login",
                            json={
                                "email": "bob@example.com",
                                "password": password,
                                "device_id": str(laptop_id),
                            },
                        )
                    ).status_code == 403

                    # 3. Valid logins for laptop & phone (independent sessions).
                    r_login_win = await client.post(
                        "/api/v1/auth/login",
                        json={
                            "email": "alice@example.com",
                            "password": password,
                            "device_id": str(laptop_id),
                        },
                    )
                    assert r_login_win.status_code == 200
                    win_tokens = r_login_win.json()
                    win_hdr = {"Authorization": f"Bearer {win_tokens['access_token']}"}

                    r_login_phone = await client.post(
                        "/api/v1/auth/login",
                        json={
                            "email": "alice@example.com",
                            "password": password,
                            "device_id": str(phone_id),
                        },
                    )
                    assert r_login_phone.status_code == 200
                    phone_tokens = r_login_phone.json()
                    phone_hdr = {"Authorization": f"Bearer {phone_tokens['access_token']}"}

                    # Verify DB stores only SHA-256 hash of refresh token.
                    engine = build_async_engine(settings)
                    try:
                        factory = async_sessionmaker(engine, class_=AsyncSession)
                        async with factory() as session:
                            rt = (
                                await session.execute(
                                    select(RefreshToken).where(
                                        RefreshToken.token_hash
                                        == hash_token(win_tokens["refresh_token"])
                                    )
                                )
                            ).scalar_one()
                            assert rt.token_hash != win_tokens["refresh_token"]
                    finally:
                        await engine.dispose()

                    # 4. /auth/me & /sessions work with Bearer JWT.
                    r_me = await client.get("/api/v1/auth/me", headers=win_hdr)
                    assert r_me.status_code == 200
                    assert r_me.json()["email"] == "alice@example.com"

                    r_sessions = await client.get("/api/v1/sessions", headers=win_hdr)
                    assert r_sessions.status_code == 200
                    assert r_sessions.json()["count"] == 2

                    r_curr = await client.get("/api/v1/sessions/current", headers=win_hdr)
                    assert r_curr.status_code == 200
                    assert r_curr.json()["id"] == win_tokens["session_id"]

                    # 5. Refresh-token rotation issues a new pair.
                    r_refresh = await client.post(
                        "/api/v1/auth/refresh",
                        json={"refresh_token": win_tokens["refresh_token"]},
                    )
                    assert r_refresh.status_code == 200
                    rotated = r_refresh.json()
                    assert rotated["refresh_token"] != win_tokens["refresh_token"]

                    # 6. Reuse detection: replaying the old refresh token revokes the entire session!
                    r_reuse = await client.post(
                        "/api/v1/auth/refresh",
                        json={"refresh_token": win_tokens["refresh_token"]},
                    )
                    assert r_reuse.status_code == 401
                    assert r_reuse.json()["error"]["code"] == "refresh_token_reused"

                    # The rotated refresh token and its session's access token are now revoked!
                    assert (
                        await client.post(
                            "/api/v1/auth/refresh",
                            json={"refresh_token": rotated["refresh_token"]},
                        )
                    ).status_code == 401
                    assert (
                        await client.get(
                            "/api/v1/auth/me",
                            headers={"Authorization": f"Bearer {rotated['access_token']}"},
                        )
                    ).status_code == 401

                    # Phone session remains valid independently.
                    assert (
                        await client.get("/api/v1/auth/me", headers=phone_hdr)
                    ).status_code == 200

                    # 7. Individual logout invalidates phone session immediately.
                    r_logout = await client.post("/api/v1/auth/logout", headers=phone_hdr)
                    assert r_logout.status_code == 200
                    assert r_logout.json()["revoked_count"] == 1
                    assert (
                        await client.get("/api/v1/auth/me", headers=phone_hdr)
                    ).status_code == 401

                    # 8. Log back in, revoke device -> session invalidated and re-login blocked!
                    r_relogin = await client.post(
                        "/api/v1/auth/login",
                        json={
                            "email": "alice@example.com",
                            "password": password,
                            "device_id": str(phone_id),
                        },
                    )
                    assert r_relogin.status_code == 200
                    new_phone_hdr = {
                        "Authorization": f"Bearer {r_relogin.json()['access_token']}"
                    }

                    r_revoke_dev = await client.post(
                        f"/api/v1/devices/{phone_id}/revoke", headers=new_phone_hdr
                    )
                    assert r_revoke_dev.status_code == 200
                    assert r_revoke_dev.json()["status"] == "REVOKED"
                    assert (
                        await client.get("/api/v1/auth/me", headers=new_phone_hdr)
                    ).status_code in (401, 403)
                    assert (
                        await client.post(
                            "/api/v1/auth/login",
                            json={
                                "email": "alice@example.com",
                                "password": password,
                                "device_id": str(phone_id),
                            },
                        )
                    ).status_code == 403

        logs = "\n".join(rec.getMessage() for rec in caplog.records)
        assert password not in logs
        assert win_tokens["access_token"] not in logs
        assert win_tokens["refresh_token"] not in logs

    asyncio.run(_run())


def test_auth_rate_limiting_and_logout_all(migrated_db_url: str) -> None:
    password = "RateLimit!Password#1"

    async def _run() -> None:
        settings = make_test_settings(
            migrated_db_url,
            auth_rate_limit_requests=3,
            auth_rate_limit_window_sec=60,
        )
        app = create_app(settings, configure_app_logging=False)
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as client:
                await client.post(
                    "/api/v1/auth/register",
                    json={"email": "rl@example.com", "password": password},
                )
                _, dev1 = await _seed_active_device(
                    migrated_db_url, email="rl@example.com", identifier="rl-dev-1"
                )
                _, dev2 = await _seed_active_device(
                    migrated_db_url, email="rl@example.com", identifier="rl-dev-2"
                )

                r1 = await client.post(
                    "/api/v1/auth/login",
                    json={"email": "rl@example.com", "password": password, "device_id": str(dev1)},
                )
                r2 = await client.post(
                    "/api/v1/auth/login",
                    json={"email": "rl@example.com", "password": password, "device_id": str(dev2)},
                )
                r3 = await client.post(
                    "/api/v1/auth/login",
                    json={"email": "rl@example.com", "password": "bad", "device_id": str(dev1)},
                )
                r4 = await client.post(
                    "/api/v1/auth/login",
                    json={"email": "rl@example.com", "password": "bad", "device_id": str(dev1)},
                )
                assert [r1.status_code, r2.status_code, r3.status_code, r4.status_code] == [
                    200,
                    200,
                    401,
                    429,
                ]
                assert "Retry-After" in r4.headers

                hdr1 = {"Authorization": f"Bearer {r1.json()['access_token']}"}
                hdr2 = {"Authorization": f"Bearer {r2.json()['access_token']}"}
                r_all = await client.post("/api/v1/auth/logout-all", headers=hdr1)
                assert r_all.status_code == 200
                assert r_all.json()["revoked_count"] == 2
                assert (await client.get("/api/v1/auth/me", headers=hdr2)).status_code == 401

    asyncio.run(_run())
