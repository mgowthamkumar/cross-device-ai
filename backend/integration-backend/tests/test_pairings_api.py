"""Phase I3 tests for secure device pairing, expiry, reuse, races, and rollbacks."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.database import build_async_engine
from app.main import create_app
from app.models import Device, DevicePairing, User, utcnow
from app.services.pairing_service import hash_pairing_code
from tests.conftest import make_test_settings


async def _seed_users(database_url: str) -> tuple[uuid.UUID, uuid.UUID]:
    engine = build_async_engine(make_test_settings(database_url))
    try:
        factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with factory() as session:
            alice = User(email="pair-alice@example.com", username="pair_alice")
            bob = User(email="pair-bob@example.com", username="pair_bob")
            session.add_all([alice, bob])
            await session.commit()
            return alice.id, bob.id
    finally:
        await engine.dispose()


def test_pairing_initiation_confirmation_reuse_and_secret_safety(
    migrated_db_url: str, caplog: pytest.LogCaptureFixture
) -> None:
    async def _run() -> None:
        alice_id, bob_id = await _seed_users(migrated_db_url)
        settings = make_test_settings(
            migrated_db_url, allow_dev_auth_header=True, pairing_ttl_sec=600
        )
        app = create_app(settings, configure_app_logging=False)
        alice_hdr = {"X-Dev-User-Id": str(alice_id)}
        bob_hdr = {"X-Dev-User-Id": str(bob_id)}

        with caplog.at_level(logging.DEBUG, logger="synapse.integration"):
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app),
                    base_url="http://testserver",
                ) as client:
                    # 1. Initiate pairing.
                    r_init = await client.post(
                        "/api/v1/pairings",
                        headers=alice_hdr,
                        json={"expires_in_sec": 300},
                    )
                    assert r_init.status_code == 201
                    initiated = r_init.json()
                    pairing_code = initiated["pairing_code"]
                    pairing_identifier = initiated["pairing_identifier"]
                    assert len(pairing_code) >= 32
                    assert initiated["pairing_status"] == "PENDING"

                    # Confirm DB stores ONLY SHA-256 hash, never plaintext pairing_code.
                    engine = build_async_engine(settings)
                    try:
                        factory = async_sessionmaker(engine, class_=AsyncSession)
                        async with factory() as session:
                            row = (
                                await session.execute(
                                    select(DevicePairing).where(
                                        DevicePairing.pairing_identifier == pairing_identifier
                                    )
                                )
                            ).scalar_one()
                            assert row.pairing_code_hash == hash_pairing_code(pairing_code)
                            assert row.pairing_code_hash != pairing_code
                            assert pairing_code not in repr(row)
                    finally:
                        await engine.dispose()

                    # Status endpoint never returns pairing_code or hash.
                    r_status = await client.get(
                        f"/api/v1/pairings/{pairing_identifier}", headers=alice_hdr
                    )
                    assert r_status.status_code == 200
                    assert "pairing_code" not in r_status.json()
                    assert "pairing_code_hash" not in r_status.json()
                    assert pairing_code not in r_status.text

                    # Bob cannot read, cancel, or confirm Alice's pairing session.
                    assert (
                        await client.get(
                            f"/api/v1/pairings/{pairing_identifier}", headers=bob_hdr
                        )
                    ).status_code == 404
                    assert (
                        await client.post(
                            f"/api/v1/pairings/{pairing_identifier}/cancel", headers=bob_hdr
                        )
                    ).status_code == 404
                    assert (
                        await client.post(
                            "/api/v1/pairings/confirm",
                            headers=bob_hdr,
                            json={
                                "pairing_code": pairing_code,
                                "device": {
                                    "device_name": "Bob Hijack",
                                    "device_type": "ANDROID",
                                    "platform": "android",
                                    "device_identifier": "bob-hijack-01",
                                },
                            },
                        )
                    ).status_code == 404

                    # Invalid pairing code rejected.
                    assert (
                        await client.post(
                            "/api/v1/pairings/confirm",
                            headers=alice_hdr,
                            json={
                                "pairing_code": "invalid-pairing-code-0000000000",
                                "device": {
                                    "device_name": "Unknown",
                                    "device_type": "ANDROID",
                                    "platform": "android",
                                    "device_identifier": "unknown-pair-01",
                                },
                            },
                        )
                    ).status_code == 404

                    # Successful pairing registers device as ACTIVE.
                    r_confirm = await client.post(
                        "/api/v1/pairings/confirm",
                        headers=alice_hdr,
                        json={
                            "pairing_code": pairing_code,
                            "device": {
                                "device_name": "Alice Paired Laptop",
                                "device_type": "WINDOWS_LAPTOP",
                                "platform": "windows-11",
                                "device_identifier": "win-paired-0001",
                            },
                        },
                    )
                    assert r_confirm.status_code == 200
                    paired_body = r_confirm.json()
                    assert paired_body["pairing"]["pairing_status"] == "PAIRED"
                    assert paired_body["pairing"]["completed_at"] is not None
                    assert paired_body["device"]["status"] == "ACTIVE"
                    assert paired_body["device"]["owner_user_id"] == str(alice_id)

                    # Reuse attempt fails with 409 Conflict.
                    r_reuse = await client.post(
                        "/api/v1/pairings/confirm",
                        headers=alice_hdr,
                        json={
                            "pairing_code": pairing_code,
                            "device": {
                                "device_name": "Second Laptop",
                                "device_type": "WINDOWS_LAPTOP",
                                "platform": "windows-11",
                                "device_identifier": "win-paired-0002",
                            },
                        },
                    )
                    assert r_reuse.status_code == 409
                    assert r_reuse.json()["error"]["code"] == "pairing_already_used"

                    # Cannot cancel an already-paired session.
                    assert (
                        await client.post(
                            f"/api/v1/pairings/{pairing_identifier}/cancel",
                            headers=alice_hdr,
                        )
                    ).status_code == 409

        combined_logs = "\n".join(rec.getMessage() for rec in caplog.records)
        assert pairing_code not in combined_logs

    asyncio.run(_run())


def test_pairing_expiry_cancellation_and_rollback_on_duplicate(
    migrated_db_url: str,
) -> None:
    async def _run() -> None:
        alice_id, _ = await _seed_users(migrated_db_url)
        settings = make_test_settings(migrated_db_url, allow_dev_auth_header=True)
        app = create_app(settings, configure_app_logging=False)
        alice_hdr = {"X-Dev-User-Id": str(alice_id)}

        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as client:
                # Seed an existing device for rollback test.
                r_dev = await client.post(
                    "/api/v1/devices",
                    headers=alice_hdr,
                    json={
                        "device_name": "Existing Phone",
                        "device_type": "ANDROID",
                        "platform": "android-15",
                        "device_identifier": "dup-rollback-01",
                    },
                )
                assert r_dev.status_code == 201
                existing_id = r_dev.json()["id"]

                # Rollback: confirming with duplicate device_identifier keeps pairing PENDING.
                r_pair = await client.post("/api/v1/pairings", headers=alice_hdr)
                code = r_pair.json()["pairing_code"]
                pid = r_pair.json()["pairing_identifier"]

                r_dup = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={
                        "pairing_code": code,
                        "device": {
                            "device_name": "Duplicate Attempt",
                            "device_type": "ANDROID",
                            "platform": "android-15",
                            "device_identifier": "dup-rollback-01",
                        },
                    },
                )
                assert r_dup.status_code == 409
                r_still_pending = await client.get(
                    f"/api/v1/pairings/{pid}", headers=alice_hdr
                )
                assert r_still_pending.json()["pairing_status"] == "PENDING"

                # Confirming same pairing with existing owned device succeeds and activates it.
                r_ok = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={"pairing_code": code, "device_id": existing_id},
                )
                assert r_ok.status_code == 200
                assert r_ok.json()["device"]["id"] == existing_id
                assert r_ok.json()["device"]["status"] == "ACTIVE"

                # Cancellation prevents confirmation.
                r_cancel_init = await client.post("/api/v1/pairings", headers=alice_hdr)
                cancel_code = r_cancel_init.json()["pairing_code"]
                cancel_pid = r_cancel_init.json()["pairing_identifier"]

                r_cancelled = await client.post(
                    f"/api/v1/pairings/{cancel_pid}/cancel", headers=alice_hdr
                )
                assert r_cancelled.status_code == 200
                assert r_cancelled.json()["pairing_status"] == "CANCELLED"
                assert r_cancelled.json()["cancelled_at"] is not None

                r_after_cancel = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={"pairing_code": cancel_code, "device_id": existing_id},
                )
                assert r_after_cancel.status_code == 409
                assert r_after_cancel.json()["error"]["code"] == "pairing_cancelled"

                # Expiration returns 410 Gone and persists EXPIRED.
                r_exp_init = await client.post("/api/v1/pairings", headers=alice_hdr)
                exp_code = r_exp_init.json()["pairing_code"]
                exp_pid = r_exp_init.json()["pairing_identifier"]

                engine = build_async_engine(settings)
                try:
                    factory = async_sessionmaker(engine, class_=AsyncSession)
                    async with factory() as session:
                        past = utcnow() - timedelta(minutes=2)
                        await session.execute(
                            update(DevicePairing)
                            .where(DevicePairing.pairing_identifier == exp_pid)
                            .values(
                                created_at=past - timedelta(minutes=5),
                                expires_at=past,
                            )
                        )
                        await session.commit()
                finally:
                    await engine.dispose()

                r_expired = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={"pairing_code": exp_code, "device_id": existing_id},
                )
                assert r_expired.status_code == 410
                assert r_expired.json()["error"]["code"] == "pairing_expired"

                r_exp_status = await client.get(
                    f"/api/v1/pairings/{exp_pid}", headers=alice_hdr
                )
                assert r_exp_status.json()["pairing_status"] == "EXPIRED"

                # XOR validation rejects both or neither device_id / device.
                r_both = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={
                        "pairing_code": "valid-length-code-123456",
                        "device_id": existing_id,
                        "device": {
                            "device_name": "Both",
                            "device_type": "ANDROID",
                            "platform": "android",
                            "device_identifier": "both-0001",
                        },
                    },
                )
                assert r_both.status_code == 422

                r_neither = await client.post(
                    "/api/v1/pairings/confirm",
                    headers=alice_hdr,
                    json={"pairing_code": "valid-length-code-123456"},
                )
                assert r_neither.status_code == 422

    asyncio.run(_run())


def test_concurrent_pairing_attempts_allow_exactly_one_winner(
    migrated_db_url: str,
) -> None:
    async def _run() -> None:
        alice_id, _ = await _seed_users(migrated_db_url)
        settings = make_test_settings(migrated_db_url, allow_dev_auth_header=True)
        app = create_app(settings, configure_app_logging=False)
        alice_hdr = {"X-Dev-User-Id": str(alice_id)}

        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver",
            ) as client:
                r_init = await client.post("/api/v1/pairings", headers=alice_hdr)
                code = r_init.json()["pairing_code"]

                r1, r2 = await asyncio.gather(
                    client.post(
                        "/api/v1/pairings/confirm",
                        headers=alice_hdr,
                        json={
                            "pairing_code": code,
                            "device": {
                                "device_name": "Race One",
                                "device_type": "ANDROID",
                                "platform": "android",
                                "device_identifier": "race-dev-0001",
                            },
                        },
                    ),
                    client.post(
                        "/api/v1/pairings/confirm",
                        headers=alice_hdr,
                        json={
                            "pairing_code": code,
                            "device": {
                                "device_name": "Race Two",
                                "device_type": "WINDOWS_LAPTOP",
                                "platform": "windows",
                                "device_identifier": "race-dev-0002",
                            },
                        },
                    ),
                )
                statuses = sorted([r1.status_code, r2.status_code])
                assert statuses == [200, 409]

                # Only the winning device should remain persisted.
                engine = build_async_engine(settings)
                try:
                    factory = async_sessionmaker(engine, class_=AsyncSession)
                    async with factory() as session:
                        devices = (await session.execute(select(Device))).scalars().all()
                        assert len(devices) == 1
                finally:
                    await engine.dispose()

    asyncio.run(_run())
