"""Domain enum constants for devices, sessions, and pairing preparation."""

from __future__ import annotations

from enum import Enum


class DeviceType(str, Enum):
    """Supported Synapse AI client device types (proposed contract)."""

    ANDROID = "ANDROID"
    WINDOWS_LAPTOP = "WINDOWS_LAPTOP"


class DeviceStatus(str, Enum):
    """Lifecycle status values for registered devices."""

    PENDING = "PENDING"
    ACTIVE = "ACTIVE"
    REVOKED = "REVOKED"
    DISABLED = "DISABLED"


class SessionStatus(str, Enum):
    """Lifecycle status values for future device sessions."""

    ACTIVE = "ACTIVE"
    EXPIRED = "EXPIRED"
    REVOKED = "REVOKED"


class PairingStatus(str, Enum):
    """Lifecycle status values for future device pairing records."""

    PENDING = "PENDING"
    PAIRED = "PAIRED"
    EXPIRED = "EXPIRED"
    CANCELLED = "CANCELLED"
