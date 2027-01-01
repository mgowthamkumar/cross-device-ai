# Integration Contracts (Member 3 -> Members 1, 2 & Frontend)

Status legend:
- **IMPLEMENTED**: Implemented and unit/integration tested inside `backend/integration-backend/`.
- **NOT IMPLEMENTED**: Intentionally deferred or belongs to another team member.
- **AGREED**: Confirmed jointly across members (none finalized yet with external backends).
- **PROPOSED**: Draft contract defined by Member 3 awaiting sign-off.
- **PENDING MEMBER 1**: Awaits confirmation/implementation by Android Mobile Backend.
- **PENDING MEMBER 2**: Awaits confirmation/implementation by Windows Laptop Backend.

> Never assume Member 1 or Member 2 already implements an endpoint merely
> because it appears here. Integration tests inside `backend/integration-backend/`
> use isolated mocks and SQLite until live backends are connected.

## Contract Matrix

| # | Contract Area | Value / Path | Integration Backend | Coordination Status |
| --- | --- | --- | --- | --- |
| 1 | Base URLs | Production: `https://<host>` / `wss://<host>`; Local dev: `http://127.0.0.1:8000` | IMPLEMENTED (env-driven) | PROPOSED / PENDING MEMBER 1 & 2 |
| 2 | Health Endpoints | `GET /health`, `GET /health/live`, `GET /health/ready` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 3 | Device Identity Format | Internal `id`: RFC 9562 UUIDv7; External `device_identifier`: opaque unique string (no MAC/IMEI/secrets) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 4 | Device Type Identifiers | `ANDROID`, `WINDOWS_LAPTOP` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 5 | Device Statuses | `PENDING`, `ACTIVE`, `DISABLED`, `REVOKED` (`REVOKED` terminal) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 6 | Device Registration API | `POST /api/v1/devices`, `GET /api/v1/devices`, `GET/PATCH/DELETE /api/v1/devices/{id}`, `PUT .../metadata`, `PATCH .../status`, `POST .../revoke` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 7 | Pairing API | `POST /api/v1/pairings`, `POST /api/v1/pairings/confirm`, `GET /api/v1/pairings/{pairing_identifier}`, `POST .../cancel` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 8 | Authentication API | `POST /api/v1/auth/register`, `login`, `refresh`, `logout`, `logout-all`, `GET /api/v1/auth/me` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 9 | Token Format & Expiry | `Authorization: Bearer <HS256 JWT>` (`15 min` default, `sub`/`did`/`sid`/`jti`/`iss`/`aud`/`typ`); opaque 256-bit refresh token (`7 days` default, SHA-256 hashed in DB) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 10 | Token Refresh & Reuse | Single-use rotation on `POST /api/v1/auth/refresh`; presenting used/revoked token revokes entire `family_id` & owning `DeviceSession` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 11 | Device Revocation | `POST /api/v1/devices/{id}/revoke` sets `REVOKED`, revokes all device sessions & refresh tokens, disconnects active WS (`4403`), blocks re-login | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 12 | WebSocket URL | `wss://<host>/ws/v1/devices/{device_id}` (production WSS; local WS) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 13 | WebSocket Auth | `Authorization: Bearer <access_token>` header ONLY; query-string `?token=` rejected (`4401`) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 14 | Message Envelope | JSON `WSMessage` (`protocol_version="1.0"`, `message_id`, `message_type`, `sender_device_id`, `recipient_device_id`, `timestamp`, `payload`, `correlation_id`) | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 15 | Supported Message Types | `DEVICE_CONNECTED`, `DEVICE_DISCONNECTED`, `HEARTBEAT`, `HEARTBEAT_ACK`, `COMMAND_REQUEST`, `COMMAND_RESPONSE`, `COMMAND_ACK`, `DEVICE_STATUS`, `ERROR` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 16 | Error Format | HTTP: `{"error": {"code": "...", "message": "..."}}`; WS: `message_type="ERROR"` with `payload.code` & `payload.message` | IMPLEMENTED | PROPOSED / PENDING MEMBER 1 & 2 |
| 17 | Timeout & Reconnect | WS heartbeat `30s`, inactivity timeout `90s` (`4408`), max payload `65536` bytes, rate limit `30 msg / 10s`; exponential backoff reconnect is client-side | IMPLEMENTED (server) | PROPOSED / PENDING MEMBER 1 & 2 |
| 18 | Durable Offline Queues | Guaranteed delivery when recipient is offline | NOT IMPLEMENTED | Reports `status="recipient_offline"` honestly |

## 1. Health Endpoint Contract (`GET /health`, `/health/live`, `/health/ready`)

- `GET /health/live` → `HTTP 200`: `{"status": "alive", "service": "...", "version": "0.1.0", "checked_at": "..."}` (process liveness only).
- `GET /health` & `GET /health/ready` → `HTTP 200` (DB healthy) or `HTTP 503` (DB unavailable/timeout/uninitialized):
  ```json
  {
    "status": "healthy",
    "application": "healthy",
    "database": "healthy",
    "service": "synapse-integration-backend",
    "version": "0.1.0",
    "environment": "production",
    "checked_at": "2027-01-02T00:00:00+00:00",
    "checks": {
      "database": {
        "status": "healthy",
        "latency_ms": 1.24,
        "error_category": null
      }
    }
  }
  ```
- *Note for Member 2:* Matches `HealthResponseContract(status_field="status", healthy_values={"healthy"}, unhealthy_values={"unhealthy"})` with `SYNAPSE_HEALTH_ENDPOINT=/health` (or `/health/ready`). Pending confirmation.

## 2. Authentication & Device-Bound Session Contract (Phase I4)

- Passwords hashed with **Argon2id** (`argon2-cffi`). Biometric/OS unlock remains strictly a device-side responsibility; backend verifies credentials + device ownership.
- `POST /api/v1/auth/login` requires `email`, `password`, and **exactly one** of `device_id` or `device_identifier`. Only `ACTIVE` devices owned by the active user receive tokens.
- Access tokens are short-lived HS256 JWTs (`Authorization: Bearer <token>`). Every protected call validates signature, expiry, `DeviceSession.session_status == ACTIVE`, `User.is_active`, and `Device.status == ACTIVE`.
- Production rejects `SYNAPSE_ENABLE_DEV_AUTH_HEADER=true` and requires `SYNAPSE_JWT_SECRET_KEY` (`>= 32` chars, non-placeholder).

## 3. Pairing Contract (Phase I3)

- `POST /api/v1/pairings` returns `pairing_identifier` (non-secret correlation ID) and **`pairing_code`** (256-bit CSPRNG secret, returned **once**). Only its SHA-256 hex digest is persisted in `device_pairings.pairing_code_hash`.
- `POST /api/v1/pairings/confirm` consumes `pairing_code` atomically (`UPDATE ... WHERE pairing_status='PENDING' AND expires_at > now`, plus `FOR UPDATE` on PostgreSQL) and links either `device_id` (existing owned device) or `device` (new registration). Concurrent attempts return `[200, 409]`.
- Default TTL: `600s` (configurable `60..3600s`).

## 4. WebSocket Protocol Contract (Phase I6)

- Endpoint: `/ws/v1/devices/{device_id}`
- Auth header: `Authorization: Bearer <access_token>` (query-string `?token=` is **rejected** with close code `4401` to align with Member 2's query-param security rule).
- Close codes: `4401` (unauthenticated / revoked session / logout), `4403` (forbidden / wrong device / revoked or disabled device), `4408` (inactivity timeout), `1001` (server shutdown).
- Sample `COMMAND_REQUEST`:
  ```json
  {
    "message_id": "019425c0-0000-7000-8000-000000000001",
    "message_type": "COMMAND_REQUEST",
    "sender_device_id": "<android-device-uuid>",
    "recipient_device_id": "<windows-laptop-uuid>",
    "timestamp": "2027-01-02T00:00:00+00:00",
    "payload": { "action": "ping" },
    "correlation_id": null,
    "protocol_version": "1.0"
  }
  ```
- Backend routes strictly between `ACTIVE` devices owned by the **same** user. Actual Windows/Android command execution belongs strictly to Members 2 and 1.

## 5. Open Coordination Questions

- **Member 1 (`mobile-backend`):** Confirm device pairing UX transport (QR / copy-paste / deep link), `device_identifier` rotation strategy, Android `Keystore` token storage, and supported `payload.action` schemas.
- **Member 2 (`laptop-backend`):** Confirm `SYNAPSE_HEALTH_ENDPOINT=/health/ready`, `Authorization: Bearer` header on WebSocket handshake, `RefreshTokenRequest` wiring into `TokenRefresher`, and `COMMAND_REQUEST` / `COMMAND_RESPONSE` payload schemas.
- **Frontend:** Confirm `SYNAPSE_ALLOWED_ORIGINS` list and session-based auth UX (no dev header in production).
