# Synapse AI — Integration Backend (`integration-backend`)

**Member 3** component for the **Synapse AI Cross-Device Assistant**, acting as the central HTTP, authentication, pairing, and WebSocket relay layer connecting:
- **Member 1** — Android Mobile Backend (`backend/mobile-backend/`)
- **Member 2** — Windows Laptop Backend (`backend/laptop-backend/synapse-laptop-agent/`)
- **Frontend** — Synapse AI Dashboard (`frontend/`)

> **Completed Phases:** **`I1`, `I2`, `I3`, `I4`, `I5`, and `I6`** (all tested with isolated SQLite + mocked clients).  
> Live PostgreSQL execution, real Android/Windows device testing, durable offline message queuing, and actual device-side automation are **not** performed here.

## Architecture Overview

```mermaid
flowchart LR
    M1["Android Mobile Client (Member 1)"] -->|"HTTPS + WSS (Bearer JWT)"| IB["Integration Backend (FastAPI, Member 3)"]
    M2["Windows Laptop Agent (Member 2)"] -->|"HTTPS + WSS (Bearer JWT)"| IB
    FE["Frontend Dashboard"] -->|"HTTPS (CORS allowlist)"| IB
    IB --> PG[("PostgreSQL (asyncpg / SQLAlchemy 2.x)")]
    IB --> WS["In-Memory ConnectionManager (ephemeral)"]
```

## Directory Structure

```text
backend/integration-backend/
├── app/
│   ├── __init__.py
│   ├── main.py                      # FastAPI factory, CORS, lifespan, routers
│   ├── core/
│   │   ├── config.py                # Pydantic v2 dev/test/prod settings
│   │   ├── logging.py               # Secret-safe JSON/text structured logging
│   │   ├── database.py              # Async SQLAlchemy 2.x engine, pool, session DI
│   │   ├── exceptions.py            # Safe JSON error envelope handlers
│   │   └── security.py              # Argon2id, HS256 JWT, SHA-256, rate limiter
│   ├── api/
│   │   ├── dependencies.py          # Bearer JWT + fail-closed dev auth boundary
│   │   └── routes/
│   │       ├── health.py            # GET /health, /health/live, /health/ready
│   │       ├── auth.py              # /api/v1/auth/*
│   │       ├── devices.py           # /api/v1/devices/*
│   │       ├── pairings.py          # /api/v1/pairings/*
│   │       ├── sessions.py          # /api/v1/sessions/*
│   │       └── websocket.py         # /ws/v1/devices/{device_id}
│   ├── models/                      # base, enums, user, device, device_metadata, device_session, device_pairing, refresh_token
│   ├── schemas/                     # health, auth, device, pairing, websocket
│   ├── services/                    # device_service, pairing_service, auth_service
│   ├── repositories/                # user, device, pairing, session
│   ├── websocket/                   # connection_manager (multi-device, dedup, rate limit)
│   └── middleware/                  # Reserved for future custom middleware
├── docs/
│   └── integration-contracts.md     # Contracts & status matrix for Members 1 & 2
├── migrations/
│   ├── env.py                       # Async Alembic environment
│   ├── script.py.mako
│   └── versions/
│       ├── 0001_initial_schema.py
│       ├── 0002_add_pairing_code_hash.py
│       └── 0003_auth_credentials_and_refresh_tokens.py
├── tests/                           # 9 test modules (unit, API, DB, migration, WS)
├── .env.example
├── .gitignore
├── alembic.ini
├── pyrightconfig.json
├── requirements.txt
└── README.md
```

## Authentication, Pairing & Token Lifecycle

```mermaid
sequenceDiagram
    participant C as Client Device
    participant I as Integration Backend
    participant DB as PostgreSQL

    C->>I: POST /api/v1/auth/register (email, password)
    I->>DB: Store User + Argon2id password_hash
    C->>I: POST /api/v1/pairings (authenticated)
    I->>DB: Store SHA-256(pairing_code) + expires_at
    I-->>C: pairing_identifier + pairing_code (returned once)
    C->>I: POST /api/v1/pairings/confirm (pairing_code + device)
    I->>DB: Atomic UPDATE PENDING -> PAIRED + activate device
    C->>I: POST /api/v1/auth/login (email, password, device_id)
    I->>DB: Create DeviceSession + SHA-256(refresh_token)
    I-->>C: Bearer JWT access_token + refresh_token
    C->>I: POST /api/v1/auth/refresh (refresh_token)
    I->>DB: Rotate single-use token (reuse revokes entire family)
    C->>I: WSS /ws/v1/devices/{device_id} (Authorization: Bearer ...)
    I->>DB: Verify JWT + active session + active device
```

## HTTP API Endpoints

- **Health:** `GET /health`, `GET /health/live`, `GET /health/ready`
- **Auth (`/api/v1/auth`):** `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me`
- **Devices (`/api/v1/devices`):** `POST ""`, `GET ""`, `GET /{device_id}`, `PATCH /{device_id}`, `PUT /{device_id}/metadata`, `PATCH /{device_id}/status`, `POST /{device_id}/revoke`, `DELETE /{device_id}` (safe soft-disable)
- **Pairings (`/api/v1/pairings`):** `POST ""`, `POST /confirm`, `GET /{pairing_identifier}`, `POST /{pairing_identifier}/cancel`
- **Sessions (`/api/v1/sessions`):** `GET ""`, `GET /current`, `DELETE /{session_id}`, `POST /revoke-all`
- **WebSocket:** `/ws/v1/devices/{device_id}` (`Authorization: Bearer` header only; `?token=` rejected)

## Setup, Migrations & Tests (Windows PowerShell)

Requires **Python 3.12+**.

```powershell
cd backend\integration-backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env

# Configure PostgreSQL SYNAPSE_DATABASE_URL and strong SYNAPSE_JWT_SECRET_KEY in .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn --factory app.main:get_app --reload

# Run complete test suite (isolated SQLite; no live Postgres or devices needed)
.\.venv\Scripts\python.exe -m pytest -v -W default
```

## Security Architecture

- **Password hashing:** Argon2id (`argon2-cffi`) with dummy-hash verification for missing users.
- **Tokens:** Short-lived HS256 JWT access tokens (`15 min`) bound to `DeviceSession` (`sid`) + `Device` (`did`), verified on every HTTP/WS request; 256-bit refresh tokens stored solely as SHA-256 hashes with single-use rotation and **family-wide reuse revocation**.
- **Pairing:** 256-bit CSPRNG `pairing_code` returned once, SHA-256 hashed in DB, constant-time compare, short TTL (`600s` default), atomic conditional `UPDATE` prevents reuse/races.
- **Transport & secrets:** Production enforces `postgresql+asyncpg://`, strong `SYNAPSE_JWT_SECRET_KEY` (`>=32` chars), `allow_dev_auth_header=False`, `debug=False`, `log_level != DEBUG`, explicit CORS origins, and secret-redacting JSON logs (SQLAlchemy/asyncpg clamped to `WARNING`).
- **Rate limiting & bounds:** In-memory sliding-window limiters on `/auth/*` (`429` + `Retry-After`) and WebSocket messages, max message byte size, duplicate `message_id` LRU detection, and strict credential-key blocking in metadata and WS payloads.

## Deployment Preparation & Known Limitations

- **PostgreSQL runtime verification pending:** Migrations `0001`–`0003` are verified via live SQLite (`compare_metadata == []`, upgrade/downgrade) and PostgreSQL offline DDL (`alembic upgrade head --sql`). Run `alembic upgrade head` against a live PostgreSQL instance before production deployment.
- **Per-process rate limiting & WS state:** `SlidingWindowRateLimiter` and `ConnectionManager` live in process memory; multi-worker production deployments should migrate them to Redis/shared state.
- **No guaranteed offline delivery:** WebSockets report `status="recipient_offline"` when the target device is disconnected (no durable message queue).
- **Upstream Starlette warning:** `TestClient` emits `StarletteDeprecationWarning` regarding `httpx` vs `httpx2` inside Starlette `1.11.2`.
- **No device automation:** Windows automation, app launching, and mobile OS actions belong exclusively to Members 2 and 1.

See [docs/integration-contracts.md](docs/integration-contracts.md) for Member 1 and Member 2 contracts and open coordination items.
