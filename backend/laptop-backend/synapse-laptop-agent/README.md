# Synapse AI — Windows Laptop Agent (`synapse-laptop-agent`)

Member 2 component for the **Synapse AI Cross-Device Assistant**, located at:

```text
backend/laptop-backend/synapse-laptop-agent/
```

> **Current Phase:** `L2.2` — Connection Timeout and Error Handling (`agent/communication/http_client.py`).  
> WebSocket communication (`websocket_client.py`), automatic retries, authentication, remote execution, live Windows UI automation (`pywinauto`), and Windows Service / WinSW installation are **not** implemented yet.

## Folder Structure

```text
synapse-laptop-agent/
├── agent/
│   ├── __init__.py          # Package version and phase metadata (0.1.0, L1.3)
│   ├── main.py              # Secret-redacting rotating logging + safe bootstrap
│   ├── config.py            # Validated development/production AgentConfig
│   ├── communication/
│   │   ├── __init__.py      # Exports SynapseHttpClient & structured HTTP errors
│   │   ├── http_client.py   # Phase L2.1 reusable async HTTPX client (TLS verified)
│   │   └── websocket_client.py  # Placeholder reserved for Phase L2.2
│   ├── device/              # Planned: Windows telemetry & heartbeat payloads
│   ├── execution/           # Planned: allowlisted subprocess + pywinauto adapters
│   ├── security/            # Planned: auth, signing & permission checks
│   └── service/             # Planned: Windows Service / WinSW lifecycle hooks
├── tests/
│   ├── __init__.py
│   ├── test_scaffold.py     # Phase L1.1 scaffold & import smoke tests
│   ├── test_config_logging.py  # Phase L1.3 config, secret-safety & logging tests
│   └── test_http_client.py  # Phase L2.1 mocked async HTTP client tests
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

# Run complete test suite
pytest -v
```

## Scope Guardrails (Through Phase L1.3)

- No cloud or backend network calls
- No authentication implementation
- No remote command execution
- No active UI automation (`pywinauto`)
- No Windows Service / WinSW installation
