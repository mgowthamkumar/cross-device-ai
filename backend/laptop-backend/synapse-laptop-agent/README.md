# Synapse AI — Windows Laptop Agent (`synapse-laptop-agent`)

Member 2 component for the **Synapse AI Cross-Device Assistant**, located at:

```text
backend/laptop-backend/synapse-laptop-agent/
```

> **Current Phase:** `L1.1` — Project Structure & Bootstrap Only.  
> Remote execution, authentication, live HTTPX/WebSocket networking, actual Windows UI automation (`pywinauto`), and Windows Service / WinSW installation are **not** implemented yet.

## Folder Structure

```text
synapse-laptop-agent/
├── agent/
│   ├── __init__.py          # Package version and phase metadata
│   ├── main.py              # Minimal bootstrap entry point and logging setup
│   ├── config.py            # Typed environment-backed AgentConfig
│   ├── communication/       # Planned: HTTPX REST + WebSockets client
│   ├── device/              # Planned: Windows telemetry & heartbeat payloads
│   ├── execution/           # Planned: allowlisted subprocess + pywinauto adapters
│   ├── security/            # Planned: auth, signing & permission checks
│   └── service/             # Planned: Windows Service / WinSW lifecycle hooks
├── tests/
│   ├── __init__.py
│   └── test_scaffold.py     # Phase L1.1 pytest smoke tests
├── logs/                    # Runtime logs (*.log ignored; .gitkeep tracked)
├── .env.example             # Safe configuration template
├── .gitignore
├── requirements.txt
└── README.md
```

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
cd backend/laptop-backend/synapse-laptop-agent
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

## Running the Phase L1.1 Bootstrap & Tests

```powershell
# Run bootstrap entry point (logs readiness to console and logs/)
python -m agent.main

# Run smoke tests
pytest
```

## Phase L1.1 Scope Guardrails

- No remote command execution
- No authentication implementation
- No Windows Service / WinSW installation
- No active UI automation (`pywinauto`) or network connections
