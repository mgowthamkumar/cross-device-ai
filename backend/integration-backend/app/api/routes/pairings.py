"""Device pairing API routes (Phase I3)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Path, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedUser, get_current_user
from app.core.config import Settings
from app.core.database import get_db_session
from app.schemas.pairing import (
    PairingConfirmRequest,
    PairingConfirmResponse,
    PairingInitiateRequest,
    PairingInitiateResponse,
    PairingStatusResponse,
)
from app.services.pairing_service import PairingService

router = APIRouter(prefix="/api/v1/pairings", tags=["pairings"])


@router.post(
    "",
    response_model=PairingInitiateResponse,
    status_code=status.HTTP_201_CREATED,
)
async def initiate_pairing(
    request: Request,
    payload: PairingInitiateRequest | None = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PairingInitiateResponse:
    """Initiate a short-lived pairing session; ``pairing_code`` is returned once."""
    settings: Settings = request.app.state.settings
    expires_in_sec = payload.expires_in_sec if payload is not None else None
    return await PairingService(session, settings).initiate_pairing(
        current_user.user_id,
        expires_in_sec=expires_in_sec,
    )


@router.post("/confirm", response_model=PairingConfirmResponse)
async def confirm_pairing(
    request: Request,
    payload: PairingConfirmRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PairingConfirmResponse:
    """Confirm pairing atomically using the temporary secret ``pairing_code``."""
    settings: Settings = request.app.state.settings
    return await PairingService(session, settings).confirm_pairing(
        current_user.user_id, payload
    )


@router.get("/{pairing_identifier}", response_model=PairingStatusResponse)
async def get_pairing_status(
    request: Request,
    pairing_identifier: str = Path(min_length=8, max_length=64),
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PairingStatusResponse:
    """Retrieve pairing session status without exposing pairing secrets."""
    settings: Settings = request.app.state.settings
    return await PairingService(session, settings).get_pairing_status(
        current_user.user_id, pairing_identifier
    )


@router.post("/{pairing_identifier}/cancel", response_model=PairingStatusResponse)
async def cancel_pairing(
    request: Request,
    pairing_identifier: str = Path(min_length=8, max_length=64),
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> PairingStatusResponse:
    """Cancel an active pending pairing session owned by the authenticated user."""
    settings: Settings = request.app.state.settings
    return await PairingService(session, settings).cancel_pairing(
        current_user.user_id, pairing_identifier
    )
