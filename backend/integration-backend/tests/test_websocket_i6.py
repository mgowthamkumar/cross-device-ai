"""Phase I6 tests for authenticated WebSocket connections, protocol, routing, and security."""

from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from starlette.websockets import WebSocketDisconnect

from app.core.database import build_async_engine
from app.main import create_app
from app.models import Device, DeviceStatus, DeviceType, User
from app.schemas.websocket import MessageType
from tests.conftest import make_test_settings


def _seed_ws_actors(
    database_url: str,
) -> tuple[uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID]:
    """Create alice (phone + laptop + revoked tablet) and bob (laptop)."""

    async def _run() -> tuple[uuid.UUID, uuid.UUID, uuid.UUID, uuid.UUID]:
        engine = build_async_engine(make_test_settings(database_url))
        try:
            factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
            async with factory() as session:
                alice = (
                    await session.execute(select(User).where(User.email == "ws-alice@example.com"))
                ).scalar_one()
                bob = (
                    await session.execute(select(User).where(User.email == "ws-bob@example.com"))
                ).scalar_one()
                phone = Device(
                    owner_user_id=alice.id,
                    device_name="Alice Phone",
                    device_type=DeviceType.ANDROID,
                    platform="android-15",
                    device_identifier="ws-and-alice-1",
                    status=DeviceStatus.ACTIVE,
                )
                laptop = Device(
                    owner_user_id=alice.id,
                    device_name="Alice Laptop",
                    device_type=DeviceType.WINDOWS_LAPTOP,
                    platform="windows-11",
                    device_identifier="ws-win-alice-1",
                    status=DeviceStatus.ACTIVE,
                )
                revoked = Device(
                    owner_user_id=alice.id,
                    device_name="Alice Old Tablet",
                    device_type=DeviceType.ANDROID,
                    platform="android-13",
                    device_identifier="ws-and-alice-old",
                    status=DeviceStatus.REVOKED,
                )
                bob_laptop = Device(
                    owner_user_id=bob.id,
                    device_name="Bob Laptop",
                    device_type=DeviceType.WINDOWS_LAPTOP,
                    platform="windows-11",
                    device_identifier="ws-win-bob-1",
                    status=DeviceStatus.ACTIVE,
                )
                session.add_all([phone, laptop, revoked, bob_laptop])
                await session.commit()
                return phone.id, laptop.id, revoked.id, bob_laptop.id
        finally:
            await engine.dispose()

    return asyncio.run(_run())


def _msg(
    message_type: MessageType,
    sender_id: uuid.UUID,
    recipient_id: uuid.UUID | None = None,
    *,
    message_id: uuid.UUID | None = None,
    payload: dict[str, object] | None = None,
) -> dict[str, object]:
    return {
        "message_id": str(message_id or uuid.uuid4()),
        "message_type": message_type.value,
        "sender_device_id": str(sender_id),
        "recipient_device_id": str(recipient_id) if recipient_id else None,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "payload": payload or {},
        "protocol_version": "1.0",
    }


def test_websocket_auth_routing_validation_dedup_and_rate_limit(
    migrated_db_url: str,
) -> None:
    password = "Ws!StrongPassword#2027"
    settings = make_test_settings(
        migrated_db_url,
        auth_rate_limit_requests=50,
        ws_max_message_bytes=1024,
        ws_rate_limit_messages=10,
        ws_rate_limit_window_sec=60,
    )
    app = create_app(settings, configure_app_logging=False)

    with TestClient(app) as client:
        assert client.post(
            "/api/v1/auth/register",
            json={"email": "ws-alice@example.com", "password": password},
        ).status_code == 201
        assert client.post(
            "/api/v1/auth/register",
            json={"email": "ws-bob@example.com", "password": password},
        ).status_code == 201

        phone_id, laptop_id, revoked_id, bob_laptop_id = _seed_ws_actors(migrated_db_url)

        phone_token = client.post(
            "/api/v1/auth/login",
            json={"email": "ws-alice@example.com", "password": password, "device_id": str(phone_id)},
        ).json()["access_token"]
        laptop_token = client.post(
            "/api/v1/auth/login",
            json={"email": "ws-alice@example.com", "password": password, "device_id": str(laptop_id)},
        ).json()["access_token"]

        # 1. Unauthenticated connection rejected.
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/ws/v1/devices/{phone_id}"):
                pass

        # 2. Query-string token rejected outright.
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(f"/ws/v1/devices/{phone_id}?token={phone_token}"):
                pass

        # 3. Connecting to another/revoked device ID rejected.
        with pytest.raises(WebSocketDisconnect):
            with client.websocket_connect(
                f"/ws/v1/devices/{revoked_id}",
                headers={"Authorization": f"Bearer {phone_token}"},
            ):
                pass

        # 4. Authenticated multi-device connections + message routing.
        with (
            client.websocket_connect(
                f"/ws/v1/devices/{phone_id}",
                headers={"Authorization": f"Bearer {phone_token}"},
            ) as ws_phone,
            client.websocket_connect(
                f"/ws/v1/devices/{laptop_id}",
                headers={"Authorization": f"Bearer {laptop_token}"},
            ) as ws_laptop,
        ):
            assert ws_phone.receive_json()["message_type"] == "DEVICE_CONNECTED"
            # Laptop receives its own DEVICE_CONNECTED; phone gets sibling DEVICE_CONNECTED.
            assert ws_laptop.receive_json()["message_type"] == "DEVICE_CONNECTED"
            assert ws_phone.receive_json()["message_type"] == "DEVICE_CONNECTED"

            # Heartbeat -> HEARTBEAT_ACK
            hb_id = uuid.uuid4()
            ws_phone.send_json(_msg(MessageType.HEARTBEAT, phone_id, message_id=hb_id))
            hb_ack = ws_phone.receive_json()
            assert hb_ack["message_type"] == "HEARTBEAT_ACK"
            assert hb_ack["correlation_id"] == str(hb_id)

            # Duplicate message_id ignored.
            ws_phone.send_json(_msg(MessageType.HEARTBEAT, phone_id, message_id=hb_id))
            dup_err = ws_phone.receive_json()
            assert dup_err["message_type"] == "ERROR"
            assert dup_err["payload"]["code"] == "duplicate_message"

            # Authorized routing: phone -> laptop.
            cmd_id = uuid.uuid4()
            ws_phone.send_json(
                _msg(
                    MessageType.COMMAND_REQUEST,
                    phone_id,
                    laptop_id,
                    message_id=cmd_id,
                    payload={"action": "ping"},
                )
            )
            routed = ws_laptop.receive_json()
            assert routed["message_type"] == "COMMAND_REQUEST"
            assert routed["message_id"] == str(cmd_id)
            ack = ws_phone.receive_json()
            assert ack["message_type"] == "COMMAND_ACK"
            assert ack["payload"]["delivered"] is True

            # Cross-user recipient rejected.
            ws_phone.send_json(
                _msg(MessageType.COMMAND_REQUEST, phone_id, bob_laptop_id, payload={"action": "steal"})
            )
            unauth_err = ws_phone.receive_json()
            assert unauth_err["message_type"] == "ERROR"
            assert unauth_err["payload"]["code"] == "unauthorized_recipient"

            # Sender mismatch rejected.
            ws_phone.send_json(_msg(MessageType.HEARTBEAT, laptop_id))
            assert ws_phone.receive_json()["payload"]["code"] == "sender_mismatch"

            # Credential key inside payload rejected.
            ws_phone.send_json(_msg(MessageType.DEVICE_STATUS, phone_id, payload={"password": "leak"}))
            assert ws_phone.receive_json()["payload"]["code"] == "invalid_message"

            # Oversized message rejected.
            ws_phone.send_text("x" * 2048)
            assert ws_phone.receive_json()["payload"]["code"] == "message_too_large"

            # Rate limiting triggers after 10 messages.
            hit_rate_limit = False
            for _ in range(8):
                ws_phone.send_json(_msg(MessageType.HEARTBEAT, phone_id))
                resp = ws_phone.receive_json()
                if resp["message_type"] == "ERROR" and resp["payload"]["code"] == "rate_limited":
                    hit_rate_limit = True
                    break
            assert hit_rate_limit is True

        # Offline recipient reports honest recipient_offline status.
        with client.websocket_connect(
            f"/ws/v1/devices/{phone_id}",
            headers={"Authorization": f"Bearer {phone_token}"},
        ) as ws_phone_only:
            assert ws_phone_only.receive_json()["message_type"] == "DEVICE_CONNECTED"
            ws_phone_only.send_json(
                _msg(MessageType.COMMAND_REQUEST, phone_id, laptop_id, payload={"action": "ping"})
            )
            offline_ack = ws_phone_only.receive_json()
            assert offline_ack["message_type"] == "COMMAND_ACK"
            assert offline_ack["payload"]["delivered"] is False
            assert offline_ack["payload"]["status"] == "recipient_offline"


def test_websocket_multiple_connections_disconnect_cleanup_and_timeout(
    migrated_db_url: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    password = "WsTimeout!Password#2027"
    settings = make_test_settings(
        migrated_db_url,
        auth_rate_limit_requests=50,
    )
    app = create_app(settings, configure_app_logging=False)

    with TestClient(app) as client:
        assert client.post(
            "/api/v1/auth/register",
            json={"email": "ws-alice@example.com", "password": password},
        ).status_code == 201
        assert client.post(
            "/api/v1/auth/register",
            json={"email": "ws-bob@example.com", "password": password},
        ).status_code == 201

        phone_id, laptop_id, _, _ = _seed_ws_actors(migrated_db_url)
        phone_token = client.post(
            "/api/v1/auth/login",
            json={"email": "ws-alice@example.com", "password": password, "device_id": str(phone_id)},
        ).json()["access_token"]
        laptop_token = client.post(
            "/api/v1/auth/login",
            json={"email": "ws-alice@example.com", "password": password, "device_id": str(laptop_id)},
        ).json()["access_token"]

        # Two simultaneous connections on the same phone + disconnect event cleanup.
        with client.websocket_connect(
            f"/ws/v1/devices/{laptop_id}",
            headers={"Authorization": f"Bearer {laptop_token}"},
        ) as ws_laptop:
            assert ws_laptop.receive_json()["message_type"] == "DEVICE_CONNECTED"
            with (
                client.websocket_connect(
                    f"/ws/v1/devices/{phone_id}",
                    headers={"Authorization": f"Bearer {phone_token}"},
                ) as ws_p1,
                client.websocket_connect(
                    f"/ws/v1/devices/{phone_id}",
                    headers={"Authorization": f"Bearer {phone_token}"},
                ) as ws_p2,
            ):
                assert ws_p1.receive_json()["message_type"] == "DEVICE_CONNECTED"
                assert ws_p2.receive_json()["message_type"] == "DEVICE_CONNECTED"
                # ws_p1 also receives the sibling DEVICE_CONNECTED event for ws_p2.
                assert ws_p1.receive_json()["message_type"] == "DEVICE_CONNECTED"
                ws_p1.send_json(_msg(MessageType.HEARTBEAT, phone_id))
                assert ws_p1.receive_json()["message_type"] == "HEARTBEAT_ACK"
                ws_p2.send_json(_msg(MessageType.HEARTBEAT, phone_id))
                assert ws_p2.receive_json()["message_type"] == "HEARTBEAT_ACK"

            saw_disconnect = False
            for _ in range(6):
                evt = ws_laptop.receive_json()
                if evt["message_type"] == "DEVICE_DISCONNECTED":
                    saw_disconnect = True
                    break
            assert saw_disconnect is True

        # Deterministic inactivity timeout triggers heartbeat_timeout ERROR & close (4408).
        async def _instant_timeout(coro: object, timeout: float | None = None) -> object:
            close_fn = getattr(coro, "close", None)
            if callable(close_fn):
                close_fn()
            raise TimeoutError()

        monkeypatch.setattr("app.api.routes.websocket.asyncio.wait_for", _instant_timeout)
        with client.websocket_connect(
            f"/ws/v1/devices/{phone_id}",
            headers={"Authorization": f"Bearer {phone_token}"},
        ) as ws_timeout:
            assert ws_timeout.receive_json()["message_type"] == "DEVICE_CONNECTED"
            err = ws_timeout.receive_json()
            assert err["message_type"] == "ERROR"
            assert err["payload"]["code"] == "heartbeat_timeout"


def test_ws_message_rejects_nested_secrets_depth_and_nan() -> None:
    from pydantic import ValidationError

    from app.schemas.websocket import WSMessage

    base = {
        "message_id": uuid.uuid4(),
        "message_type": MessageType.DEVICE_STATUS,
        "sender_device_id": uuid.uuid4(),
    }

    with pytest.raises(ValidationError, match="credential"):
        WSMessage(**base, payload={"nested": [{"access_token": "leak"}]})

    deep: dict[str, object] = {"leaf": "ok"}
    for _ in range(10):
        deep = {"next": deep}
    with pytest.raises(ValidationError, match="nesting"):
        WSMessage(**base, payload=deep)

    with pytest.raises(ValidationError, match="JSON-serializable"):
        WSMessage(**base, payload={"bad": float("nan")})


