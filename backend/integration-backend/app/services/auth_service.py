"""Central authentication, session, refresh-token rotation, and revocation service (Phase I4)."""

from __future__ import annotations

import logging
import uuid
from datetime import timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.base import utcnow, uuid7
from app.models.device import Device
from app.models.device_session import DeviceSession
from app.models.enums import DeviceStatus, SessionStatus
from app.models.refresh_token import RefreshToken
from app.models.user import User
from app.repositories.device_repository import DeviceRepository
from app.repositories.session_repository import SessionRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    LoginRequest,
    SessionResponse,
    TokenPairResponse,
    UserRegisterRequest,
    UserResponse,
)

logger = logging.getLogger("synapse.integration.auth")


def serialize_user(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        email=user.email,
        username=user.username,
        is_active=user.is_active,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


def serialize_session(session_obj: DeviceSession) -> SessionResponse:
    return SessionResponse(
        id=session_obj.id,
        user_id=session_obj.user_id,
        device_id=session_obj.device_id,
        session_status=SessionStatus(session_obj.session_status),
        created_at=session_obj.created_at,
        expires_at=session_obj.expires_at,
        revoked_at=session_obj.revoked_at,
    )


class AuthService:
    """Handles user registration, device-bound login, token rotation, and revocation."""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self._session = session
        self._settings = settings
        self._users = UserRepository(session)
        self._devices = DeviceRepository(session)
        self._sessions = SessionRepository(session)

    async def register_user(self, payload: UserRegisterRequest) -> UserResponse:
        if await self._users.get_by_email(payload.email) is not None:
            raise ConflictError(
                "An account with this email already exists.",
                error_code="duplicate_email",
            )
        if payload.username and await self._users.get_by_username(payload.username) is not None:
            raise ConflictError(
                "This username is already taken.",
                error_code="duplicate_username",
            )

        now = utcnow()
        user = User(
            email=payload.email,
            username=payload.username,
            password_hash=hash_password(payload.password),
            is_active=True,
            created_at=now,
            updated_at=now,
        )
        try:
            await self._users.add(user)
            await self._session.commit()
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(
                "An account with this email or username already exists.",
                error_code="duplicate_account",
            ) from None

        logger.info("User registered | user_id=%s", user.id)
        return serialize_user(user)

    async def login(self, payload: LoginRequest) -> TokenPairResponse:
        user = await self._users.get_by_email(payload.email)
        password_ok = verify_password(
            user.password_hash if user is not None else None,
            payload.password,
        )
        if user is None or not password_ok or not user.is_active:
            logger.warning("Authentication failed | outcome=invalid_credentials")
            raise UnauthorizedError(
                "Invalid email or password.",
                error_code="invalid_credentials",
            )

        device: Device | None
        if payload.device_id is not None:
            device = await self._devices.get_by_id_for_owner(payload.device_id, user.id)
        else:
            assert payload.device_identifier is not None
            candidate = await self._devices.get_by_identifier(payload.device_identifier)
            device = candidate if (candidate is not None and candidate.owner_user_id == user.id) else None

        if device is None:
            logger.warning("Authentication failed | user_id=%s | outcome=unknown_device", user.id)
            raise ForbiddenError(
                "Device is not registered to this account.",
                error_code="device_not_authorized",
            )

        if device.status == DeviceStatus.REVOKED.value:
            logger.warning(
                "Authentication blocked | user_id=%s | device_id=%s | outcome=device_revoked",
                user.id,
                device.id,
            )
            raise ForbiddenError(
                "Device has been revoked and cannot authenticate.",
                error_code="device_revoked",
            )

        if device.status != DeviceStatus.ACTIVE.value:
            logger.warning(
                "Authentication blocked | user_id=%s | device_id=%s | status=%s",
                user.id,
                device.id,
                device.status,
            )
            raise ForbiddenError(
                "Device is not active.",
                error_code="device_not_active",
            )

        now = utcnow()
        session_expires = now + timedelta(seconds=self._settings.refresh_token_ttl_sec)
        device_session = DeviceSession(
            user_id=user.id,
            device_id=device.id,
            session_status=SessionStatus.ACTIVE,
            created_at=now,
            expires_at=session_expires,
        )
        await self._sessions.add_session(device_session)

        raw_refresh = generate_refresh_token()
        refresh_record = RefreshToken(
            session_id=device_session.id,
            family_id=uuid7(),
            token_hash=hash_token(raw_refresh),
            created_at=now,
            expires_at=session_expires,
        )
        await self._sessions.add_refresh_token(refresh_record)

        device.last_seen_at = now
        device.updated_at = now

        access_token, _jti, access_expires = create_access_token(
            user_id=user.id,
            device_id=device.id,
            session_id=device_session.id,
            settings=self._settings,
            now=now,
        )
        await self._session.commit()

        logger.info(
            "Authentication succeeded | user_id=%s | device_id=%s | session_id=%s",
            user.id,
            device.id,
            device_session.id,
        )
        return TokenPairResponse(
            access_token=access_token,
            access_token_expires_at=access_expires,
            refresh_token=raw_refresh,
            refresh_token_expires_at=session_expires,
            session_id=device_session.id,
            device_id=device.id,
            user_id=user.id,
        )

    async def refresh(self, raw_refresh_token: str) -> TokenPairResponse:
        now = utcnow()
        token_hash = hash_token(raw_refresh_token)
        token_row = await self._sessions.get_refresh_token_by_hash(
            token_hash, for_update=True
        )
        if token_row is None:
            raise UnauthorizedError(
                "Invalid refresh token.",
                error_code="invalid_refresh_token",
            )

        device_session = token_row.session
        user = device_session.user
        device = device_session.device

        # Reuse detection: presenting an already-used or revoked token revokes the entire family.
        if token_row.used_at is not None or token_row.revoked_at is not None:
            await self._sessions.revoke_token_family(
                token_row.family_id, device_session.id, now
            )
            await self._session.commit()
            logger.warning(
                "Refresh token reuse detected | user_id=%s | device_id=%s | session_id=%s | family_id=%s",
                user.id,
                device.id,
                device_session.id,
                token_row.family_id,
            )
            raise UnauthorizedError(
                "Refresh token reuse detected; session has been revoked.",
                error_code="refresh_token_reused",
            )

        if token_row.expires_at <= now or device_session.expires_at <= now:
            raise UnauthorizedError(
                "Refresh token has expired.",
                error_code="refresh_token_expired",
            )

        if (
            device_session.session_status != SessionStatus.ACTIVE.value
            or not user.is_active
            or device.status != DeviceStatus.ACTIVE.value
        ):
            raise UnauthorizedError(
                "Session is no longer active.",
                error_code="session_inactive",
            )

        new_raw_refresh = generate_refresh_token()
        new_token = RefreshToken(
            session_id=device_session.id,
            family_id=token_row.family_id,
            token_hash=hash_token(new_raw_refresh),
            created_at=now,
            expires_at=device_session.expires_at,
        )
        await self._sessions.add_refresh_token(new_token)

        consumed = await self._sessions.atomic_mark_token_used(
            token_row.id, new_token.id, now
        )
        if not consumed:
            await self._session.rollback()
            raise UnauthorizedError(
                "Refresh token has already been rotated or revoked.",
                error_code="refresh_token_reused",
            )

        device.last_seen_at = now
        device.updated_at = now

        access_token, _jti, access_expires = create_access_token(
            user_id=user.id,
            device_id=device.id,
            session_id=device_session.id,
            settings=self._settings,
            now=now,
        )
        await self._session.commit()

        logger.info(
            "Token refreshed | user_id=%s | device_id=%s | session_id=%s",
            user.id,
            device.id,
            device_session.id,
        )
        return TokenPairResponse(
            access_token=access_token,
            access_token_expires_at=access_expires,
            refresh_token=new_raw_refresh,
            refresh_token_expires_at=device_session.expires_at,
            session_id=device_session.id,
            device_id=device.id,
            user_id=user.id,
        )

    async def logout(self, user_id: uuid.UUID, session_id: uuid.UUID) -> int:
        session_obj = await self._sessions.get_session_by_id_for_user(session_id, user_id)
        if session_obj is None:
            raise NotFoundError("Session not found.", error_code="session_not_found")
        revoked = await self._sessions.revoke_session(session_id, utcnow())
        await self._session.commit()
        logger.info("Session logged out | user_id=%s | session_id=%s", user_id, session_id)
        return 1 if revoked else 0

    async def logout_all(self, user_id: uuid.UUID) -> int:
        count = await self._sessions.revoke_all_for_user(user_id, utcnow())
        await self._session.commit()
        logger.info("All sessions revoked | user_id=%s | count=%d", user_id, count)
        return count

    async def list_sessions(self, user_id: uuid.UUID) -> list[SessionResponse]:
        sessions = await self._sessions.list_sessions_for_user(user_id)
        return [serialize_session(item) for item in sessions]

    async def get_session(self, user_id: uuid.UUID, session_id: uuid.UUID) -> SessionResponse:
        session_obj = await self._sessions.get_session_by_id_for_user(session_id, user_id)
        if session_obj is None:
            raise NotFoundError("Session not found.", error_code="session_not_found")
        return serialize_session(session_obj)

    async def get_user_profile(self, user_id: uuid.UUID) -> UserResponse:
        user = await self._users.get_active_by_id(user_id)
        if user is None:
            raise NotFoundError("User not found.", error_code="user_not_found")
        return serialize_user(user)
