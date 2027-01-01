# Synapse AI — Windows Laptop Agent (`synapse-laptop-agent`)

Member 2 component for the **Synapse AI Cross-Device Assistant**, located at:

```text
backend/laptop-backend/synapse-laptop-agent/
```

> **Current Phase:** `L2.7` — Windows Laptop Backend Final Testing Checkpoint (L1.1–L2.7 verified).  
> WebSocket communication (`websocket_client.py`), Windows Credential Manager integration, login/logout and token-refresh endpoints, background cloud connection/polling, application launching, typing/UI automation (`pywinauto`), remote command execution, device revocation, and Windows Service / WinSW installation are **not** implemented yet.

## Folder Structure

```text
synapse-laptop-agent/
├── agent/
│   ├── __init__.py          # Package version and phase metadata (0.1.0, L1.3)
│   ├── main.py              # Secret-redacting rotating logging + safe bootstrap
│   ├── config.py            # Validated development/production AgentConfig
│   ├── communication/
│   │   ├── __init__.py      # Exports HTTP client, RetryPolicy, errors & HealthChecker
│   │   ├── http_client.py   # Phases L2.1, L2.2 & L2.4 async HTTPX client
│   │   ├── health_check.py  # Phase L2.3 configurable health-check module
│   │   └── websocket_client.py  # Placeholder reserved for future phase
│   ├── device/              # Planned: Windows telemetry & heartbeat payloads
│   ├── execution/           # Planned: allowlisted subprocess + pywinauto adapters
│   ├── security/
│   │   ├── __init__.py      # Exports credential, auth, redaction & signing interfaces
│   │   ├── credentials.py   # Phase L2.5 CredentialProvider protocol & dev env provider
│   │   └── auth.py          # Phase L2.5 BearerTokenAuth, TokenRefresher & RequestSigner
│   └── service/             # Planned: Windows Service / WinSW lifecycle hooks
├── tests/
│   ├── __init__.py
│   ├── test_scaffold.py     # Phase L1.1 scaffold & import smoke tests
│   ├── test_config_logging.py  # Phase L1.3 config, secret-safety & logging tests
│   ├── test_http_client.py  # Phases L2.1–L2.2 mocked async HTTP client tests
│   ├── test_health_check.py # Phase L2.3 mocked health-check validation tests
│   ├── test_retry_management.py # Phase L2.4 retry, backoff, jitter & concurrency tests
│   ├── test_security_auth.py # Phase L2.5 credential & auth preparation tests
│   └── test_http_integration.py # Phase L2.6 end-to-end integration & hardening tests
├── logs/                    # Runtime rotating logs (*.log ignored; .gitkeep tracked)
├── .env.example             # Safe configuration template
├── .gitignore
├── requirements.txt
└── README.md
```

## Phase L1.3 Changes

### Environment & Configuration Validation (`agent/config.py`)
- Supports **`development`** and **`production`** environments (`SYNAPSE_ENV`), rejecting unknown values.
- Loads optional `.env` files safely (`override=False`), so process environment variables always take precedence and missing `.env` files fall back cleanly to defaults.
- Raises a single `ConfigError` (subclass of `ValueError`) listing all validation issues:
  - `SYNAPSE_AGENT_NAME` / `SYNAPSE_DEVICE_ID`: safe identifier format (`[A-Za-z0-9][A-Za-z0-9._-]*`). Production forbids the placeholder `win-laptop-placeholder`.
  - `SYNAPSE_INTEGRATION_HTTP_URL` / `SYNAPSE_INTEGRATION_WS_URL`: valid URL with hostname, valid numeric port (`1..65535`), and no embedded credentials. Production requires **`https://`** and **`wss://`** to be explicitly configured.
  - `SYNAPSE_HEARTBEAT_INTERVAL_SEC`: integer `5..3600` (default `30`).
  - `SYNAPSE_REQUEST_TIMEOUT_SEC`: finite float `1.0..120.0` (default `10.0`).
  - `SYNAPSE_LOG_LEVEL`: `DEBUG | INFO | WARNING | ERROR | CRITICAL` (`DEBUG` is rejected in `production`).
  - `SYNAPSE_LOG_FILENAME`: plain `.log` filename only (blocks path separators, traversal `..`, trailing dots, invalid Windows characters, and reserved Windows device names such as `CON.log` / `NUL.log` / `COM1.log`).
  - `SYNAPSE_LOG_MAX_BYTES` (`1024..52428800`, default `5 MiB`), `SYNAPSE_LOG_BACKUP_COUNT` (`1..20`, default `5`), `SYNAPSE_LOG_TO_CONSOLE` (boolean).
  - `SYNAPSE_AGENT_SECRET` *(reserved, unused in L1.3)*: validated to `>= 8` non-whitespace chars if set (rejects common placeholder values in `production`), excluded from `repr(config)`, and masked as `***REDACTED***` in `to_safe_dict()`. Never echoed in validation errors.

### Logging & Secret Protection (`agent/main.py`)
- Added `SecretRedactingFilter`, `SecretRedactingFormatter`, and `redact_sensitive_text()` on every log handler to mask exact configured secrets, `Bearer` / `Basic` headers, JSON/quoted and unquoted key-value secrets (`api_key`, `token`, `secret`, `password`, `authorization`), embedded URL credentials, and secrets inside exception tracebacks.
- Switched file logging to `RotatingFileHandler` with configurable `maxBytes` and `backupCount` (UTF-8).
- Safe fallback to console/stderr logging with a warning if the log directory or file cannot be opened (`OSError`).
- Graceful CLI error handling: invalid configuration writes a concise error message to `stderr` (without secrets or tracebacks) and exits with code `2`; unexpected startup errors are redacted and exit with code `1`.

### Phases L2.1 & L2.2 — HTTP Communication, Timeouts & Error Handling (`agent/communication/http_client.py`)
- Reusable `SynapseHttpClient` wrapping a single lazily initialized `httpx.AsyncClient` (guarded with `asyncio.Lock`) with `start()`, `close()`, and `async with` lifecycle support.
- Applies `AgentConfig.request_timeout_sec` consistently to `connect`, `read`, `write`, and `pool` timeouts; enforces `verify=True` (TLS verification cannot be disabled) and `follow_redirects=False`.
- Provides `get()` and `post()` accepting only safe relative API paths anchored at `/` (blocks schemes, protocol-relative hosts, backslashes, control chars, and `..` segments). No automatic retries in L2.2.
- Preserves the structured exception hierarchy (`HttpClientError` base) with explicit `error_category` and `elapsed_ms`:
  - `HttpTimeoutError`: `connect_timeout`, `read_timeout`, `write_timeout`, `pool_timeout`, or `timeout`
  - `HttpConnectionError`: `connection_refused`, `dns_failure`, `tls_error`, or `network_error`
  - `HttpStatusError`: `http_client_error` (`4xx`, `is_client_error`) or `http_server_error` (`5xx`, `is_server_error`)
- Suppresses raw exception chaining (`from None`) so underlying HTTPX exception strings cannot leak credentials or query parameters into tracebacks.
- Emits safe structured logs (`method`, sanitized `path`, `category`, `status`/`reason`, `elapsed ms`); raises `httpx`/`httpcore` loggers to `WARNING` so third-party logs cannot leak raw URL query parameters.
- Keeps the shared `AsyncClient` usable and cleanly closable after any failed request.
- `agent/communication/websocket_client.py` remains a docstring-only placeholder for a future phase.

### Phase L2.3 — Health-Check Communication (`agent/communication/health_check.py`)
- Reusable on-demand `HealthChecker` accepting the shared `SynapseHttpClient` (never creates its own client, never closes the shared client, and performs no background polling).
- **No assumed API contract:** Because `backend/integration-backend/` is not yet available in this repository, `SYNAPSE_HEALTH_ENDPOINT` defaults to `None` (not `/health`) and `HealthChecker` requires an explicit validated relative endpoint path.
- Returns `HealthCheckResult` (`status`, sanitized `endpoint`, `http_status_code`, `response_time_ms`, safe `error_category`, UTC `checked_at`) using `HealthStatus`: `HEALTHY`, `UNHEALTHY`, `UNAVAILABLE`, or `INVALID_RESPONSE`.
- Uses configurable `HealthResponseContract` (placeholder defaults for `status_field`, `healthy_values`, `unhealthy_values`, and `allowed_content_types`) or an optional custom `validator` callback. Rejects non-JSON content types, malformed JSON, missing/non-string/unknown status fields, and never treats HTTP 200 as healthy without explicit validation.
- Maps HTTP `5xx` → `UNHEALTHY` (`http_server_error`), unexpected HTTP `4xx` → `INVALID_RESPONSE` (`http_client_error`), and timeouts/connection failures → `UNAVAILABLE`.
- Logs only `result`, sanitized `endpoint`, `status_code`, `elapsed ms`, and `category`—never response bodies, headers, tokens, or query strings.

### Phase L2.4 — Retry and Connection Management (`agent/communication/http_client.py`)
- Configurable `RetryPolicy` backed by `AgentConfig` (`SYNAPSE_HTTP_MAX_RETRIES`, `SYNAPSE_HTTP_RETRY_INITIAL_DELAY_SEC`, `SYNAPSE_HTTP_RETRY_MAX_DELAY_SEC`, `SYNAPSE_HTTP_RETRY_JITTER_RATIO`). Defaults to `max_retries=0` to preserve L2.2 no-retry behavior unless explicitly enabled.
- Supports bounded exponential backoff, randomized jitter (`0.0..0.5`), and safe `Retry-After` parsing (delta-seconds or HTTP-date) capped at `max_delay_sec`.
- **Safety rules:**
  - `GET` retries timeouts, retryable connection categories (`connection_refused`, `dns_failure`, `network_error`), and `{502, 503, 504}`.
  - `POST` is never retried unless both `allow_post_retry=True` and `idempotent=True` are specified.
  - Never retries `4xx` (including `400`, `401`, `403`, `404`, `422`) or `tls_error`.
  - Never swallows `asyncio.CancelledError`; cancellation aborts retries immediately.
- Uses `asyncio.Lock` around both `start()` and `close()` so concurrent requests reuse a single `httpx.AsyncClient` and shutdown stays clean and idempotent.

### Phase L2.5 — Secure Communication Preparation (`agent/security/`)
- **`CredentialProvider` & `EnvCredentialProvider` (`credentials.py`):** Async credential interface returning `CredentialRecord` (`token` excluded from `repr()` and masked in `to_safe_dict()`). `EnvCredentialProvider` is explicitly documented as **development/testing only** (Windows Credential Manager is **not** implemented yet) and rejects placeholder secrets in production.
- **`AuthStrategy`, `BearerTokenAuth`, `TokenRefresher`, `RequestSigner` (`auth.py`):** Modular preparation interfaces with expiration skew checks, optional refresh hooks (no invented login or refresh endpoint), and strict separation between `AuthenticationError` subclasses and HTTP/network errors.
- **`SynapseHttpClient` integration:** Accepts optional `auth_strategy`. When enabled, blocks sensitive tokens in URLs or `params` (`ensure_no_token_in_query`), attaches per-request `Authorization` headers only when valid, never mutates default headers, clears provider state on `close()`, and keeps `verify=True`, `follow_redirects=False`, retry rules (`401`/`403` never retried), and secret-safe logging intact.
### Phase L2.6 — HTTP Integration Testing & Hardening
- Added `tests/test_http_integration.py` covering end-to-end workflows across `AgentConfig`, secret-redacting rotating file logging, `SynapseHttpClient`, `RetryPolicy`, `HealthChecker`, `EnvCredentialProvider`, and `BearerTokenAuth` using mocked transports and providers.
- Hardened query-parameter token blocking (`api-key`, `access-token`, `auth-token`, `x-api-key`, `x-auth-token`, percent-encoded variants), case-insensitive auth header merging (prevents duplicate conflicting `Authorization` headers), direct `SynapseHttpClient` URL/timeout validation, and `BearerTokenAuth` provider/`expiry_skew_seconds`/refresher-return validation.
- Explicitly verified that `302` redirects are neither followed nor retried, TLS errors and `401`/`403`/auth failures are never retried, and retry limits cannot be bypassed.
- **Still deferred (not implemented):** production authentication protocol, login/token-refresh endpoints, Windows Credential Manager storage, certificate pinning (pending rotation strategy), WebSockets, background polling, remote execution, and Windows Service / WinSW installation.

### Phase L2.7 — Final Testing Checkpoint & Audit
- Audited project foundation (Python `3.12.13`, `.venv`, imports, bootstrap exit `0`, rotating logs, shutdown), HTTP communication (`SynapseHttpClient`, `HealthChecker`, `RetryPolicy`), authentication preparation (`CredentialProvider`, `EnvCredentialProvider`, `BearerTokenAuth`, `TokenRefresher`, `RequestSigner`), static source security scan, and Windows operational readiness.
- Note: `agent/__init__.py` keeps `__phase__ = "L1.3"` and `websocket_client.py` retains its placeholder docstring to preserve existing L1.1–L2.2 regression tests unmodified.

## Implemented vs. Pending Capabilities

| Capability | Status |
| --- | --- |
| Project scaffold, Python 3.12+ `.venv`, imports, and bootstrap (`main.py`) | **Implemented** (L1.1–L1.3) |
| Validated `development`/`production` config & secret-redacting rotating logs | **Implemented** (L1.3) |
| Async reusable HTTP client (`GET`/`POST`), timeouts, structured errors, path & TLS/redirect guards | **Implemented** (L2.1–L2.2) |
| Configurable on-demand health-check module (`HealthChecker`) | **Implemented** (L2.3) |
| Bounded retry policy, exponential backoff, jitter, `Retry-After`, POST idempotency, cancellation, locking | **Implemented** (L2.4) |
| Credential-provider & auth preparation (`EnvCredentialProvider` dev-only, `BearerTokenAuth`, redaction, query guards) | **Implemented (preparation only)** (L2.5–L2.6) |
| Background execution / Windows Service (WinSW) | **Not implemented / Future phase** |
| Login / logout & production authentication protocol | **Not implemented / Future phase** |
| Windows Credential Manager encrypted storage | **Not implemented / Future phase** |
| Background cloud connection, WebSockets (`websocket_client.py`), & network reconnect loop | **Not implemented / Future phase** |
| Application launching, typing, & UI automation (`pywinauto`) | **Not implemented / Future phase** |
| Remote command execution (allowlisted `subprocess`) | **Not implemented / Future phase** |
| Device revocation enforcement & runtime permission policies | **Not implemented / Future phase** |

## Known Limitations

- `EnvCredentialProvider` reads process environment variables strictly for development/testing and is **not** equivalent to Windows Credential Manager.
- Python `str` objects are immutable and cannot be reliably wiped from RAM after use.
- Certificate pinning is intentionally deferred until a documented certificate-rotation strategy exists.
- `ensure_no_token_in_query()` enforces credential-free URLs/params only when `auth_strategy` is attached to `SynapseHttpClient` (preserving unauthenticated L2.1–L2.4 query-sanitization tests).
- Health-check endpoint (`SYNAPSE_HEALTH_ENDPOINT`) defaults to `None` until the integration backend contract is published.
- No live Windows operational automation, service wrapper, or cloud socket loop is active yet.

## Integration Dependencies for Member 3 (`integration-backend`)

Before connecting the laptop agent to a live integration backend, Member 3 needs to finalize and publish:

1. **Base URLs & TLS certificates:** Production `https://` and `wss://` origins and a certificate-rotation strategy (required before considering certificate pinning).
2. **Health-check API contract:** Canonical relative endpoint path, HTTP status semantics, and exact JSON schema (`status_field`, healthy/unhealthy tokens).
3. **Authentication & device identity protocol:** Login/pairing flow, token format, expiration/refresh endpoint contract, revocation/de-authorization error codes, and whether request signing (`RequestSigner`) is required.
4. **WebSocket protocol contract:** Path, auth handshake, heartbeat/ping cadence, message envelope schema, reconnect/backoff expectations, and command acknowledgement format.
5. **Security & permission policy:** Canonical allowlist of permitted actions/commands, scopes, idempotency-key semantics for retryable `POST` routes, and rate-limit/`Retry-After` behavior.

## Technology Preparation (Python 3.12+)

- **HTTPX** (`httpx`) — Future REST communication with `integration-backend`.
- **WebSockets** (`websockets`) — Future real-time command and telemetry channel.
- **pywinauto** (`pywinauto`, Windows only) — Future Windows UI automation adapters.
- **subprocess** (Python stdlib) — Future allowlisted local command execution.
- **Windows Service / WinSW** (external Windows binary, planned) — Future background service packaging.
- **Pytest** (`pytest`) — Unit and smoke testing.

## Local Setup (Windows PowerShell)

Requires **Python 3.12+**.

```powershell
cd backend\laptop-backend\synapse-laptop-agent

# If Python 3.12 is registered with the py launcher:
py -3.12 -m venv .venv
# Otherwise point directly to your Python 3.12 executable:
# & "<path-to-python3.12.exe>" -m venv .venv

.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

## Running Bootstrap & Tests

```powershell
# Run bootstrap entry point (logs validated config summary to console and logs/)
python -m agent.main

# Run complete test suite with warnings visible
.\.venv\Scripts\python.exe -m pytest -v -W default

# Verify test discovery/collection count
.\.venv\Scripts\python.exe -m pytest --collect-only -q
```

## Scope Guardrails (Through Phase L2.7)

- No WebSocket communication (`websocket_client.py` remains a placeholder)
- No production authentication protocol or Windows Credential Manager integration
- No background polling or scheduled tasks
- No remote command execution
- No active UI automation (`pywinauto`)
- No Windows Service / WinSW installation
