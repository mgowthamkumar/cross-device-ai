"""Secure device pairing service with hashed secrets and atomic confirmation (Phase I3)."""

from __future__ import annotations

import hashlib
import hmac
import logging
import secrets
import uuid
from datetime import timedelta

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.exceptions import ConflictError, GoneError, NotFoundError
from app.models.base import utcnow
from app.models.device import Device
from app.models.device_metadata import DeviceMetadata
from app.models.device_pairing import DevicePairing
from app.models.enums import DeviceStatus, PairingStatus
from app.repositories.device_repository import DeviceRepository
from app.repositories.pairing_repository import PairingRepository
from app.schemas.pairing import (
    PairingConfirmRequest,
    PairingConfirmResponse,
    PairingInitiateResponse,
    PairingStatusResponse,
)
from app.services.device_service import DeviceService, serialize_device

logger = logging.getLogger("synapse.integration.pairings")


def hash_pairing_code(pairing_code: str) -> str:
    """Return the SHA-256 hex digest of a temporary pairing secret."""
    return hashlib.sha256(pairing_code.encode("utf-8")).hexdigest()


def _serialize_pairing(
    pairing: DevicePairing, *, override_status: PairingStatus | None = None
) -> PairingStatusResponse:
    return PairingStatusResponse(
        id=pairing.id,
        pairing_identifier=pairing.pairing_identifier,
        pairing_status=(
            override_status
            if override_status is not None
            else PairingStatus(pairing.pairing_status)
        ),
        device_id=pairing.device_id,
        created_at=pairing.created_at,
        expires_at=pairing.expires_at,
        completed_at=pairing.completed_at,
        cancelled_at=pairing.cancelled_at,
    )


class PairingService:
    """Manages short-lived, single-use, owner-scoped pairing sessions."""

    def __init__(self, session: AsyncSession, settings: Settings) -> None:
        self._session = session
        self._settings = settings
        self._pairing_repo = PairingRepository(session)
        self._device_repo = DeviceRepository(session)
        self._device_service = DeviceService(session)

    async def initiate_pairing(
        self, user_id: uuid.UUID, *, expires_in_sec: int | None = None
    ) -> PairingInitiateResponse:
        """Create a new pairing session returning the secret ``pairing_code`` once."""
        max_ttl = self._settings.pairing_ttl_sec
        ttl_sec = max_ttl if expires_in_sec is None else min(expires_in_sec, max_ttl)

        now = utcnow()
        expires_at = now + timedelta(seconds=ttl_sec)
        pairing_identifier = f"pair_{secrets.token_hex(8)}"
        pairing_code = secrets.token_urlsafe(32)
        code_hash = hash_pairing_code(pairing_code)

        pairing = DevicePairing(
            pairing_identifier=pairing_identifier,
            pairing_code_hash=code_hash,
            user_id=user_id,
            device_id=None,
            pairing_status=PairingStatus.PENDING,
            created_at=now,
            expires_at=expires_at,
        )
        try:
            await self._pairing_repo.add(pairing)
            await self._session.commit()
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(
                "Could not create a unique pairing session; please retry.",
                error_code="pairing_conflict",
            ) from None

        # Never log pairing_code or pairing_code_hash.
        logger.info(
            "Pairing initiated | pairing_identifier=%s | expires_at=%s",
            pairing.pairing_identifier,
            pairing.expires_at.isoformat(),
        )
        return PairingInitiateResponse(
            id=pairing.id,
            pairing_identifier=pairing.pairing_identifier,
            pairing_code=pairing_code,
            pairing_status=PairingStatus.PENDING,
            created_at=pairing.created_at,
            expires_at=pairing.expires_at,
        )

    async def confirm_pairing(
        self, user_id: uuid.UUID, payload: PairingConfirmRequest
    ) -> PairingConfirmResponse:
        """Validate and atomically consume a pairing secret inside one transaction."""
        now = utcnow()
        code_hash = hash_pairing_code(payload.pairing_code)

        pairing = await self._pairing_repo.get_by_code_hash(code_hash, for_update=True)
        if (
            pairing is None
            or pairing.pairing_code_hash is None
            or not hmac.compare_digest(pairing.pairing_code_hash, code_hash)
            or pairing.user_id != user_id
        ):
            raise NotFoundError(
                "Pairing session not found.",
                error_code="pairing_not_found",
            )

        status = PairingStatus(pairing.pairing_status)
        if status is PairingStatus.CANCELLED:
            raise ConflictError(
                "Pairing session has been cancelled.",
                error_code="pairing_cancelled",
            )
        if status is PairingStatus.PAIRED:
            raise ConflictError(
                "Pairing session has already been used.",
                error_code="pairing_already_used",
            )
        if status is PairingStatus.EXPIRED or pairing.expires_at <= now:
            if status is PairingStatus.PENDING:
                await self._pairing_repo.mark_expired(pairing.id, now)
                await self._session.commit()
            raise GoneError(
                "Pairing session has expired.",
                error_code="pairing_expired",
            )

        device: Device
        metadata: DeviceMetadata | None = None
        if payload.device_id is not None:
            existing = await self._device_repo.get_by_id_for_owner(
                payload.device_id, user_id
            )
            if existing is None:
                raise NotFoundError("Device not found.", error_code="device_not_found")
            if existing.status == DeviceStatus.REVOKED.value:
                raise ConflictError(
                    "Revoked devices cannot be paired.",
                    error_code="device_revoked",
                )
            device = existing
            metadata = existing.__dict__.get("device_metadata")
        else:
            assert payload.device is not None
            device, metadata = await self._device_service.register_device(
                user_id,
                payload.device,
                initial_status=DeviceStatus.ACTIVE,
                commit=False,
            )

        # Atomic conditional UPDATE guarantees exactly one concurrent winner.
        confirmed = await self._pairing_repo.atomic_confirm(
            pairing.id, user_id, device.id, now
        )
        if not confirmed:
            await self._session.rollback()
            raise ConflictError(
                "Pairing session has already been used or expired.",
                error_code="pairing_already_used",
            )

        device.status = DeviceStatus.ACTIVE.value
        device.last_seen_at = now
        device.updated_at = now

        try:
            await self._session.commit()
        except IntegrityError:
            await self._session.rollback()
            raise ConflictError(
                "Pairing could not be completed due to a conflicting update.",
                error_code="pairing_conflict",
            ) from None

        await self._session.refresh(pairing)
        logger.info(
            "Pairing confirmed | pairing_identifier=%s | device_id=%s | outcome=paired",
            pairing.pairing_identifier,
            device.id,
        )
        return PairingConfirmResponse(
            pairing=_serialize_pairing(pairing),
            device=serialize_device(device, metadata),
        )

    async def get_pairing_status(
        self, user_id: uuid.UUID, pairing_identifier: str
    ) -> PairingStatusResponse:
        """Return safe status metadata for the owning user (never returns secrets)."""
        pairing = await self._pairing_repo.get_by_identifier_for_user(
            pairing_identifier, user_id
        )
        if pairing is None:
            raise NotFoundError(
                "Pairing session not found.",
                error_code="pairing_not_found",
            )

        now = utcnow()
        override: PairingStatus | None = None
        if (
            pairing.pairing_status == PairingStatus.PENDING.value
            and pairing.expires_at <= now
        ):
            await self._pairing_repo.mark_expired(pairing.id, now)
            await self._session.commit()
            override = PairingStatus.EXPIRED
        return _serialize_pairing(pairing, override_status=override)

    async def cancel_pairing(
        self, user_id: uuid.UUID, pairing_identifier: str
    ) -> PairingStatusResponse:
        """Cancel a pending pairing session owned by ``user_id``."""
        pairing = await self._pairing_repo.get_by_identifier_for_user(
            pairing_identifier, user_id
        )
        if pairing is None:
            raise NotFoundError(
                "Pairing session not found.",
                error_code="pairing_not_found",
            )

        now = utcnow()
        status = PairingStatus(pairing.pairing_status)
        if status is PairingStatus.PAIRED:
            raise ConflictError(
                "Cannot cancel a completed pairing session.",
                error_code="pairing_already_used",
            )
        if status is PairingStatus.CANCELLED:
            raise ConflictError(
                "Pairing session is already cancelled.",
                error_code="pairing_cancelled",
            )
        if status is PairingStatus.EXPIRED or pairing.expires_at <= now:
            if status is PairingStatus.PENDING:
                await self._pairing_repo.mark_expired(pairing.id, now)
                await self._session.commit()
            raise GoneError(
                "Pairing session has expired.",
                error_code="pairing_expired",
            )

        cancelled = await self._pairing_repo.atomic_cancel(pairing.id, user_id, now)
        if not cancelled:
            await self._session.rollback()
            raise ConflictError(
                "Pairing session can no longer be cancelled.",
                error_code="pairing_conflict",
            )
        await self._session.commit()
        await self._session.refresh(pairing)
        logger.info(
            "Pairing cancelled | pairing_identifier=%s",
            pairing.pairing_identifier,
        )
        return _serialize_pairing(pairing)
