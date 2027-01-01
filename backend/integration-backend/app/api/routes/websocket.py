"""Authenticated WebSocket relay route (Phase I6).

Authenticates via ``Authorization: Bearer <access_token>`` header ONLY so
tokens are never placed in URL query strings (which proxies and logs capture).
Coordinates authorized JSON messages between devices owned by the same user.
Does NOT execute Windows automation, app launching, or remote desktop actions.
"""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.api.dependencies import validate_access_token_context
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import SlidingWindowRateLimiter
from app.models.base import uuid7
from app.models.enums import DeviceStatus
from app.repositories.device_repository import DeviceRepository
from app.schemas.websocket import MessageType, PROTOCOL_VERSION, WSMessage
from app.websocket.connection_manager import ActiveConnection, ConnectionManager

router = APIRouter(tags=["websocket"])
logger = logging.getLogger("synapse.integration.websocket")


def _extract_bearer_token(websocket: WebSocket) -> str | None:
    auth_header = websocket.headers.get("authorization")
    if not auth_header:
        return None
    parts = auth_header.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return None
    return parts[1].strip()


def _system_message(
    *,
    message_type: MessageType,
    sender_device_id: uuid.UUID,
    recipient_device_id: uuid.UUID | None,
    payload: dict[str, Any],
    correlation_id: uuid.UUID | None = None,
) -> dict[str, Any]:
    return WSMessage(
        message_id=uuid7(),
        message_type=message_type,
        sender_device_id=sender_device_id,
        recipient_device_id=recipient_device_id,
        timestamp=datetime.now(timezone.utc),
        payload=payload,
        correlation_id=correlation_id,
        protocol_version=PROTOCOL_VERSION,
    ).model_dump(mode="json")


@router.websocket("/ws/v1/devices/{device_id}")
async def device_websocket(websocket: WebSocket, device_id: uuid.UUID) -> None:
    """Versioned authenticated WebSocket endpoint for cross-device messaging."""
    settings: Settings = websocket.app.state.settings
    db_manager: DatabaseManager = websocket.app.state.db
    ws_manager: ConnectionManager = websocket.app.state.ws_manager

    # Reject any query-string token attempts outright.
    if any(
        key.strip().lower() in {"token", "access_token", "auth_token", "authorization"}
        for key in websocket.query_params.keys()
    ):
        await websocket.close(code=4401)
        return

    token = _extract_bearer_token(websocket)
    if not token:
        await websocket.close(code=4401)
        return

    async with db_manager.session_factory() as db_session:
        try:
            auth_user = await validate_access_token_context(token, db_session, settings)
        except ForbiddenError:
            await websocket.close(code=4403)
            return
        except UnauthorizedError:
            await websocket.close(code=4401)
            return

    if auth_user.device_id != device_id or auth_user.session_id is None:
        await websocket.close(code=4403)
        return

    await websocket.accept()

    conn = ActiveConnection(
        connection_id=uuid7(),
        user_id=auth_user.user_id,
        device_id=device_id,
        session_id=auth_user.session_id,
        websocket=websocket,
        rate_limiter=SlidingWindowRateLimiter(
            max_requests=settings.ws_rate_limit_messages,
            window_sec=settings.ws_rate_limit_window_sec,
        ),
    )
    await ws_manager.register(conn)

    connected_evt = _system_message(
        message_type=MessageType.DEVICE_CONNECTED,
        sender_device_id=device_id,
        recipient_device_id=None,
        payload={
            "device_id": str(device_id),
            "heartbeat_interval_sec": settings.ws_heartbeat_interval_sec,
        },
    )
    await websocket.send_json(connected_evt)
    await ws_manager.broadcast_to_user(
        auth_user.user_id,
        connected_evt,
        exclude_connection_id=conn.connection_id,
    )

    try:
        while True:
            try:
                raw_text = await asyncio.wait_for(
                    websocket.receive_text(),
                    timeout=settings.ws_timeout_sec,
                )
            except TimeoutError:
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        payload={
                            "code": "heartbeat_timeout",
                            "message": "Connection closed due to inactivity timeout.",
                        },
                    )
                )
                await websocket.close(code=4408)
                break

            if len(raw_text.encode("utf-8")) > settings.ws_max_message_bytes:
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        payload={
                            "code": "message_too_large",
                            "message": "Incoming message exceeds maximum allowed size.",
                        },
                    )
                )
                continue

            allowed, retry_after = conn.rate_limiter.check("ws")
            if not allowed:
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        payload={
                            "code": "rate_limited",
                            "message": "Message rate limit exceeded.",
                            "retry_after_sec": retry_after,
                        },
                    )
                )
                continue

            try:
                parsed_json = json.loads(raw_text)
                msg = WSMessage.model_validate(parsed_json)
            except (json.JSONDecodeError, ValidationError, RecursionError):
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        payload={
                            "code": "invalid_message",
                            "message": "Message failed JSON or protocol schema validation.",
                        },
                    )
                )
                continue

            if msg.sender_device_id != device_id:
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        correlation_id=msg.message_id,
                        payload={
                            "code": "sender_mismatch",
                            "message": "sender_device_id must match authenticated device.",
                        },
                    )
                )
                continue

            if not conn.record_message_id(msg.message_id):
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.ERROR,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        correlation_id=msg.message_id,
                        payload={
                            "code": "duplicate_message",
                            "message": "Duplicate message_id ignored.",
                        },
                    )
                )
                continue

            if msg.message_type is MessageType.HEARTBEAT:
                await websocket.send_json(
                    _system_message(
                        message_type=MessageType.HEARTBEAT_ACK,
                        sender_device_id=device_id,
                        recipient_device_id=device_id,
                        correlation_id=msg.message_id,
                        payload={"status": "ok"},
                    )
                )
                continue

            if msg.message_type in (
                MessageType.COMMAND_REQUEST,
                MessageType.COMMAND_RESPONSE,
                MessageType.COMMAND_ACK,
                MessageType.DEVICE_STATUS,
            ):
                await _route_message(
                    websocket=websocket,
                    db_manager=db_manager,
                    ws_manager=ws_manager,
                    user_id=auth_user.user_id,
                    sender_device_id=device_id,
                    msg=msg,
                )
                continue

            await websocket.send_json(
                _system_message(
                    message_type=MessageType.ERROR,
                    sender_device_id=device_id,
                    recipient_device_id=device_id,
                    correlation_id=msg.message_id,
                    payload={
                        "code": "unsupported_message_type",
                        "message": "Message type is not accepted from clients.",
                    },
                )
            )
    except WebSocketDisconnect:
        pass
    finally:
        await ws_manager.unregister(conn)
        await ws_manager.broadcast_to_user(
            auth_user.user_id,
            _system_message(
                message_type=MessageType.DEVICE_DISCONNECTED,
                sender_device_id=device_id,
                recipient_device_id=None,
                payload={"device_id": str(device_id)},
            ),
            exclude_connection_id=conn.connection_id,
        )


async def _route_message(
    *,
    websocket: WebSocket,
    db_manager: DatabaseManager,
    ws_manager: ConnectionManager,
    user_id: uuid.UUID,
    sender_device_id: uuid.UUID,
    msg: WSMessage,
) -> None:
    if msg.recipient_device_id is None:
        if msg.message_type is MessageType.DEVICE_STATUS:
            delivered = await ws_manager.broadcast_to_user(
                user_id,
                msg.model_dump(mode="json"),
            )
            await websocket.send_json(
                _system_message(
                    message_type=MessageType.COMMAND_ACK,
                    sender_device_id=sender_device_id,
                    recipient_device_id=sender_device_id,
                    correlation_id=msg.message_id,
                    payload={"delivered": delivered > 0, "connections": delivered},
                )
            )
            return
        await websocket.send_json(
            _system_message(
                message_type=MessageType.ERROR,
                sender_device_id=sender_device_id,
                recipient_device_id=sender_device_id,
                correlation_id=msg.message_id,
                payload={
                    "code": "missing_recipient",
                    "message": "recipient_device_id is required for routed messages.",
                },
            )
        )
        return

    async with db_manager.session_factory() as db_session:
        recipient = await DeviceRepository(db_session).get_by_id_for_owner(
            msg.recipient_device_id, user_id
        )

    if recipient is None or recipient.status != DeviceStatus.ACTIVE.value:
        logger.warning(
            "Message routing rejected | sender=%s | recipient=%s | reason=unauthorized_recipient",
            sender_device_id,
            msg.recipient_device_id,
        )
        await websocket.send_json(
            _system_message(
                message_type=MessageType.ERROR,
                sender_device_id=sender_device_id,
                recipient_device_id=sender_device_id,
                correlation_id=msg.message_id,
                payload={
                    "code": "unauthorized_recipient",
                    "message": "Recipient device is unauthorized or inactive.",
                },
            )
        )
        return

    delivered = await ws_manager.send_to_device(
        user_id,
        msg.recipient_device_id,
        msg.model_dump(mode="json"),
    )
    if delivered == 0:
        logger.info(
            "Message not delivered (offline) | sender=%s | recipient=%s | type=%s",
            sender_device_id,
            msg.recipient_device_id,
            msg.message_type.value,
        )
    await websocket.send_json(
        _system_message(
            message_type=MessageType.COMMAND_ACK,
            sender_device_id=sender_device_id,
            recipient_device_id=sender_device_id,
            correlation_id=msg.message_id,
            payload={
                "delivered": delivered > 0,
                "status": "forwarded" if delivered > 0 else "recipient_offline",
                "connections": delivered,
            },
        )
    )
