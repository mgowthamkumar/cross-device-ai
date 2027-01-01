"""Session management API routes (Phases I4 & I5)."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import AuthenticatedUser, get_current_user
from app.core.config import Settings
from app.core.database import get_db_session
from app.core.exceptions import UnauthorizedError
from app.schemas.auth import (
    RevocationResponse,
    SessionListResponse,
    SessionResponse,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/v1/sessions", tags=["sessions"])


@router.get("", response_model=SessionListResponse)
async def list_sessions(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> SessionListResponse:
    """List device sessions belonging to the authenticated user."""
    settings: Settings = request.app.state.settings
    sessions = await AuthService(session, settings).list_sessions(current_user.user_id)
    return SessionListResponse(sessions=sessions, count=len(sessions))


@router.get("/current", response_model=SessionResponse)
async def get_current_session(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> SessionResponse:
    """Retrieve the session bound to the caller's active Bearer access token."""
    if current_user.session_id is None:
        raise UnauthorizedError(
            "An authenticated device session is required.",
            error_code="session_required",
        )
    settings: Settings = request.app.state.settings
    return await AuthService(session, settings).get_session(
        current_user.user_id, current_user.session_id
    )


@router.delete("/{session_id}", response_model=RevocationResponse)
async def revoke_session(
    request: Request,
    session_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> RevocationResponse:
    """Revoke an individual session owned by the authenticated user."""
    settings: Settings = request.app.state.settings
    service = AuthService(session, settings)
    target = await service.get_session(current_user.user_id, session_id)
    count = await service.logout(current_user.user_id, session_id)
    await request.app.state.ws_manager.disconnect_device(
        current_user.user_id, target.device_id, code=4401
    )
    return RevocationResponse(revoked_count=count, message="Session revoked.")


@router.post("/revoke-all", response_model=RevocationResponse)
async def revoke_all_sessions(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> RevocationResponse:
    """Revoke all sessions belonging to the authenticated user."""
    settings: Settings = request.app.state.settings
    count = await AuthService(session, settings).logout_all(current_user.user_id)
    await request.app.state.ws_manager.disconnect_user(current_user.user_id, code=4401)
    return RevocationResponse(
        revoked_count=count,
        message="All user sessions revoked.",
    )
