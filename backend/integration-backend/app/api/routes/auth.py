"""Authentication API routes (Phases I4 & I5)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import (
    AuthenticatedUser,
    enforce_auth_rate_limit,
    get_current_user,
)
from app.core.config import Settings
from app.core.database import get_db_session
from app.core.exceptions import UnauthorizedError
from app.schemas.auth import (
    LoginRequest,
    RefreshTokenRequest,
    RevocationResponse,
    TokenPairResponse,
    UserRegisterRequest,
    UserResponse,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register_user(
    request: Request,
    payload: UserRegisterRequest,
    session: AsyncSession = Depends(get_db_session),
) -> UserResponse:
    """Create a new user account using Argon2id password hashing."""
    enforce_auth_rate_limit(request, "register")
    settings: Settings = request.app.state.settings
    return await AuthService(session, settings).register_user(payload)


@router.post("/login", response_model=TokenPairResponse)
async def login(
    request: Request,
    payload: LoginRequest,
    session: AsyncSession = Depends(get_db_session),
) -> TokenPairResponse:
    """Authenticate user credentials for an active owned device and issue tokens."""
    enforce_auth_rate_limit(request, "login")
    settings: Settings = request.app.state.settings
    return await AuthService(session, settings).login(payload)


@router.post("/refresh", response_model=TokenPairResponse)
async def refresh_token(
    request: Request,
    payload: RefreshTokenRequest,
    session: AsyncSession = Depends(get_db_session),
) -> TokenPairResponse:
    """Rotate a single-use refresh token and detect token reuse."""
    enforce_auth_rate_limit(request, "refresh")
    settings: Settings = request.app.state.settings
    return await AuthService(session, settings).refresh(payload.refresh_token)


@router.post("/logout", response_model=RevocationResponse)
async def logout(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> RevocationResponse:
    """Revoke the current device session and disconnect its active WebSockets."""
    if current_user.session_id is None:
        raise UnauthorizedError(
            "An authenticated device session is required to log out.",
            error_code="session_required",
        )
    settings: Settings = request.app.state.settings
    count = await AuthService(session, settings).logout(
        current_user.user_id, current_user.session_id
    )
    if current_user.device_id is not None:
        await request.app.state.ws_manager.disconnect_device(
            current_user.user_id, current_user.device_id, code=4401
        )
    return RevocationResponse(revoked_count=count, message="Logged out cleanly.")


@router.post("/logout-all", response_model=RevocationResponse)
async def logout_all(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> RevocationResponse:
    """Revoke every active session for the authenticated user across all devices."""
    settings: Settings = request.app.state.settings
    count = await AuthService(session, settings).logout_all(current_user.user_id)
    await request.app.state.ws_manager.disconnect_user(current_user.user_id, code=4401)
    return RevocationResponse(
        revoked_count=count,
        message="All user sessions revoked.",
    )


@router.get("/me", response_model=UserResponse)
async def get_me(
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
) -> UserResponse:
    """Return the authenticated user's profile."""
    settings: Settings = request.app.state.settings
    return await AuthService(session, settings).get_user_profile(current_user.user_id)
