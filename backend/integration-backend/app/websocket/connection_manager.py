"""Ephemeral in-memory WebSocket connection manager (Phase I6).

Tracks active connections per ``(user_id, device_id)`` allowing multiple
simultaneous devices and multiple sockets per device, bounded duplicate
``message_id`` detection, per-connection rate limiting, and clean revocation
disconnects. Does NOT persist durable delivery queues or claim guaranteed
delivery when a recipient is offline.
"""

from __future__ import annotations

import asyncio
import logging
import uuid
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any

from fastapi import WebSocket

from app.core.security import SlidingWindowRateLimiter

logger = logging.getLogger("synapse.integration.websocket")

_DEFAULT_DEDUP_CAPACITY = 256


@dataclass(slots=True)
class ActiveConnection:
    """State tracked for a single authenticated WebSocket connection."""

    connection_id: uuid.UUID
    user_id: uuid.UUID
    device_id: uuid.UUID
    session_id: uuid.UUID
    websocket: WebSocket
    rate_limiter: SlidingWindowRateLimiter
    seen_message_ids: OrderedDict[uuid.UUID, None] = field(default_factory=OrderedDict)

    def record_message_id(self, message_id: uuid.UUID, *, max_seen: int = _DEFAULT_DEDUP_CAPACITY) -> bool:
        """Return ``True`` if new, or ``False`` if ``message_id`` was already seen."""
        if message_id in self.seen_message_ids:
            return False
        self.seen_message_ids[message_id] = None
        while len(self.seen_message_ids) > max_seen:
            self.seen_message_ids.popitem(last=False)
        return True


class ConnectionManager:
    """Coordinates active device WebSockets scoped strictly by ``user_id``."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._connections: dict[uuid.UUID, dict[uuid.UUID, list[ActiveConnection]]] = {}

    async def register(self, conn: ActiveConnection) -> None:
        async with self._lock:
            user_map = self._connections.setdefault(conn.user_id, {})
            user_map.setdefault(conn.device_id, []).append(conn)
        logger.info(
            "WebSocket connected | user_id=%s | device_id=%s | conn_id=%s",
            conn.user_id,
            conn.device_id,
            conn.connection_id,
        )

    async def unregister(self, conn: ActiveConnection) -> None:
        async with self._lock:
            user_map = self._connections.get(conn.user_id)
            if not user_map:
                return
            device_list = user_map.get(conn.device_id)
            if not device_list:
                return
            user_map[conn.device_id] = [
                item for item in device_list if item.connection_id != conn.connection_id
            ]
            if not user_map[conn.device_id]:
                del user_map[conn.device_id]
            if not user_map:
                del self._connections[conn.user_id]
        logger.info(
            "WebSocket disconnected | user_id=%s | device_id=%s | conn_id=%s",
            conn.user_id,
            conn.device_id,
            conn.connection_id,
        )

    async def active_device_count(self, user_id: uuid.UUID) -> int:
        async with self._lock:
            return len(self._connections.get(user_id, {}))

    async def active_connection_count(self, user_id: uuid.UUID, device_id: uuid.UUID) -> int:
        async with self._lock:
            return len(self._connections.get(user_id, {}).get(device_id, ()))

    async def _send_safe(self, conn: ActiveConnection, payload: dict[str, Any]) -> bool:
        try:
            await conn.websocket.send_json(payload)
            return True
        except Exception:
            await self.unregister(conn)
            return False

    async def send_to_device(
        self,
        user_id: uuid.UUID,
        recipient_device_id: uuid.UUID,
        payload: dict[str, Any],
    ) -> int:
        """Deliver a JSON message to all active sockets for ``(user_id, recipient_device_id)``."""
        async with self._lock:
            targets = list(self._connections.get(user_id, {}).get(recipient_device_id, ()))
        delivered = 0
        for conn in targets:
            if await self._send_safe(conn, payload):
                delivered += 1
        return delivered

    async def broadcast_to_user(
        self,
        user_id: uuid.UUID,
        payload: dict[str, Any],
        *,
        exclude_connection_id: uuid.UUID | None = None,
    ) -> int:
        """Send an event to all active device sockets owned by ``user_id``."""
        async with self._lock:
            user_map = self._connections.get(user_id, {})
            targets = [
                conn
                for conns in user_map.values()
                for conn in conns
                if conn.connection_id != exclude_connection_id
            ]
        delivered = 0
        for conn in targets:
            if await self._send_safe(conn, payload):
                delivered += 1
        return delivered

    async def disconnect_device(
        self, user_id: uuid.UUID, device_id: uuid.UUID, *, code: int = 4401
    ) -> int:
        """Close all active sockets belonging to ``(user_id, device_id)``."""
        async with self._lock:
            user_map = self._connections.get(user_id)
            if not user_map:
                return 0
            targets = user_map.pop(device_id, [])
            if not user_map:
                del self._connections[user_id]
        for conn in targets:
            try:
                await conn.websocket.close(code=code)
            except Exception:
                pass
        return len(targets)

    async def disconnect_user(self, user_id: uuid.UUID, *, code: int = 4401) -> int:
        """Close every active socket belonging to ``user_id``."""
        async with self._lock:
            user_map = self._connections.pop(user_id, {})
        targets = [conn for conns in user_map.values() for conn in conns]
        for conn in targets:
            try:
                await conn.websocket.close(code=code)
            except Exception:
                pass
        return len(targets)

    async def close_all(self, *, code: int = 1001) -> None:
        """Gracefully close all active connections during application shutdown."""
        async with self._lock:
            all_conns = [
                conn
                for user_map in self._connections.values()
                for conns in user_map.values()
                for conn in conns
            ]
            self._connections.clear()
        for conn in all_conns:
            try:
                await conn.websocket.close(code=code)
            except Exception:
                pass
