"""Centralized exception hierarchy and FastAPI exception handlers (Phase I1)."""

from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("synapse.integration.errors")


class AppError(Exception):
    """Base application exception producing a safe, consistent JSON error envelope."""

    def __init__(
        self,
        message: str,
        *,
        error_code: str = "application_error",
        status_code: int = 400,
    ) -> None:
        self.message = message
        self.error_code = error_code
        self.status_code = status_code
        super().__init__(message)


class DatabaseUnavailableError(AppError):
    """Raised when the database cannot be reached safely."""

    def __init__(self, message: str = "Database service is temporarily unavailable.") -> None:
        super().__init__(
            message,
            error_code="database_unavailable",
            status_code=503,
        )


class UnauthorizedError(AppError):
    """Raised when authentication is missing, disabled, or invalid."""

    def __init__(
        self,
        message: str = "Authentication is required.",
        *,
        error_code: str = "unauthorized",
    ) -> None:
        super().__init__(message, error_code=error_code, status_code=401)


class NotFoundError(AppError):
    """Raised when a requested resource does not exist or is not owned by the caller."""

    def __init__(
        self,
        message: str = "Resource not found.",
        *,
        error_code: str = "not_found",
    ) -> None:
        super().__init__(message, error_code=error_code, status_code=404)


class ConflictError(AppError):
    """Raised on duplicate registrations or invalid lifecycle state transitions."""

    def __init__(
        self,
        message: str = "Operation conflicts with current resource state.",
        *,
        error_code: str = "conflict",
    ) -> None:
        super().__init__(message, error_code=error_code, status_code=409)


class GoneError(AppError):
    """Raised when a temporary resource (such as a pairing request) has expired."""

    def __init__(
        self,
        message: str = "Resource has expired.",
        *,
        error_code: str = "expired",
    ) -> None:
        super().__init__(message, error_code=error_code, status_code=410)


class ForbiddenError(AppError):
    """Raised when an authenticated caller lacks permission for an action."""

    def __init__(
        self,
        message: str = "Access is forbidden.",
        *,
        error_code: str = "forbidden",
    ) -> None:
        super().__init__(message, error_code=error_code, status_code=403)


class TooManyRequestsError(AppError):
    """Raised when a caller exceeds configured rate limits."""

    def __init__(
        self,
        message: str = "Too many requests; please retry later.",
        *,
        retry_after_sec: int = 60,
        error_code: str = "rate_limited",
    ) -> None:
        self.retry_after_sec = retry_after_sec
        super().__init__(message, error_code=error_code, status_code=429)




def _error_response(status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status_code,
        content={"error": {"code": code, "message": message}},
    )


def register_exception_handlers(app: FastAPI) -> None:
    """Register centralized exception handlers ensuring safe JSON error responses."""

    @app.exception_handler(TooManyRequestsError)
    async def handle_rate_limit_error(
        _request: Request, exc: TooManyRequestsError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(exc.retry_after_sec)},
            content={"error": {"code": exc.error_code, "message": exc.message}},
        )

    @app.exception_handler(AppError)
    async def handle_app_error(_request: Request, exc: AppError) -> JSONResponse:
        logger.warning(
            "Application error | code=%s | status=%d",
            exc.error_code,
            exc.status_code,
        )
        return _error_response(exc.status_code, exc.error_code, exc.message)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_error(
        _request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        safe_message = exc.detail if isinstance(exc.detail, str) else "Request failed."
        return _error_response(exc.status_code, "http_error", safe_message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        # Expose field locations and types only — never echo raw request values.
        fields = [
            ".".join(str(part) for part in err.get("loc", ()))
            for err in exc.errors()
        ]
        summary = ", ".join(fields) if fields else "request"
        return _error_response(
            422,
            "validation_error",
            f"Invalid request parameters ({summary}).",
        )

    @app.exception_handler(SQLAlchemyError)
    async def handle_sqlalchemy_error(
        _request: Request, exc: SQLAlchemyError
    ) -> JSONResponse:
        logger.error("Database error | type=%s", type(exc).__name__)
        return _error_response(
            503,
            "database_error",
            "Database operation failed.",
        )

    @app.exception_handler(Exception)
    async def handle_unexpected_error(
        _request: Request, exc: Exception
    ) -> JSONResponse:
        logger.error("Unhandled exception | type=%s", type(exc).__name__)
        return _error_response(
            500,
            "internal_server_error",
            "An unexpected internal error occurred.",
        )
