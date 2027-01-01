# Synapse AI — Cross Device AI Assistant

Synapse AI is a cross-device AI assistant platform designed to unify **Windows** desktops/laptops and **Android** phones/tablets under a single control surface.

> **Current Status:** Complete Frontend Prototype (`v0.4.0-prototype`, Mock Data Only). All device control, voice capture, biometric/voice verification, notifications, and backend APIs are simulated locally in the browser with no real backend or hardware connections yet.

## Frontend Technology Stack

- **React 19** + **React Router 7**
- **TypeScript 5.8** (strict type checking)
- **Vite 6** (dev server & production bundler)
- **Tailwind CSS 4** (`@tailwindcss/vite`)
- **Lucide React** (accessible iconography)
- **State & Persistence:** React Context (`AppContext`) backed by browser `localStorage`

## Installation & Development

```bash
cd frontend
npm install
npm run dev
```

Available scripts inside `frontend/`:

- `npm run dev` — Start the Vite development server
- `npm run typecheck` — Run TypeScript type checks (`tsc --noEmit`)
- `npm run build` — Type-check (`tsc -b`) and build production assets to `frontend/dist`
- `npm run preview` — Preview the production build locally

Environment example: copy `frontend/.env.example` to `frontend/.env.local` when configuring future backend endpoints. Keep `VITE_USE_MOCK_SERVICES=true` while running in prototype mode. Do not commit real API keys, tokens, or passwords.

## Project Structure

```text
synapse-ai/
├── frontend/                           # React + Vite + TypeScript + Tailwind CSS app
│   ├── .env.example                    # Documented frontend env vars (no secrets)
│   ├── public/
│   └── src/
│       ├── assets/                     # Brand mark (synapse-mark.svg)
│       ├── components/
│       │   ├── common/                 # Badge, BatteryLevel, Button, Card, ConfirmDialog,
│       │   │                           # InfoBanner, ModalDialog, NotificationCenter,
│       │   │                           # PageHeader, SegmentedControl, StatTile,
│       │   │                           # StatusIndicator, ToastRegion, ToggleSwitch
│       │   ├── dashboard/              # AssistantStatusHero, DeviceCard,
│       │   │                           # QuickActionsPanel, RecentActivityFeed
│       │   ├── devices/                # DeviceDetailDrawer, DeviceInspectorPanel,
│       │   │                           # PairDeviceDialog
│       │   ├── layout/                 # AppShell, MobileDrawer, Sidebar, TopBar
│       │   ├── security/               # AuthSimulators (mock fingerprint & voice checks)
│       │   └── voice/                  # CommandCategories, ConversationPanel,
│       │                               # DeviceSelector, VoiceOrb,
│       │                               # VoiceSettingsPanel, WaveformVisualizer
│       ├── context/                    # AppContext (centralised persisted mock state)
│       ├── data/                       # Typed mock datasets (devices, users, sessions, etc.)
│       ├── hooks/                      # useDocumentTitle, useMediaQuery, useToasts,
│       │                               # useVoiceSimulation
│       ├── pages/                      # Dashboard, VoiceAssistant, Devices, Security, Settings
│       ├── services/                   # Backend-integration boundary & mock adapters
│       │   ├── config.ts               # Runtime env parsing & integration status flags
│       │   ├── types.ts                # ApiResponse, ApiError, ConnectionStatus, WS types
│       │   ├── apiClient.ts            # Reusable API client interface (mock-guarded)
│       │   ├── deviceService.ts        # DeviceCommunicationService + mock adapter
│       │   ├── authService.ts          # AuthService + mock adapter
│       │   ├── wsClient.ts             # WebSocketClient + local mock adapter
│       │   └── index.ts
│       ├── types/                      # Shared domain interfaces
│       ├── App.tsx
│       ├── index.css                   # Theme tokens, glass surfaces, motion-safe animations
│       └── main.tsx
├── backend/
│   ├── README.md                       # Planned backend overview
│   └── mobile-backend/                 # Reserved for Member 1 (Android mobile backend)
├── docs/
│   └── architecture.md                 # Frontend architecture notes
└── README.md
```

## Existing Frontend Features

1. **Dashboard (`/`)** — Unified control centre showing operational status, live metrics (total/online/standby/offline devices, authorised users, security posture), workspace shortcut links, interactive device overview (click through to `/devices?device=<id>`), recent voice commands, device connection events, simulated quick actions, and filterable activity feed.
2. **Voice Assistant (`/voice`)** — Interactive microphone orb with active/inactive states, 4-stage pipeline (`Ready`, `Listening`, `Processing`, `Responding`), 21-bar animated sound-wave visualizer, target device selector with offline warning & simulated reconnect, typed command composer with validation, empty conversation state, clear history confirmation, 6 supported command categories (`Laptop control`, `Mobile control`, `Application management`, `File management`, `System information`, `General AI assistance`), and synced voice settings (language, voice profile, speed, voice response toggle, preview).
3. **Connected Devices (`/devices`)** — Device dashboard with summary metrics, global offline warning banner, search and platform/status/authorisation filters, selectable device cards, inline tabbed inspector (`Details`, `Permissions`, `Monitoring`, `Security`) featuring inline rename, 6 separate per-device mock permissions, simulated connection quality meter & history, sync/ping actions, multi-step simulated pairing wizard (Windows/Android, pairing code, progress, cancel, success/failure preview), and confirmed revoke/remove actions.
4. **Security (`/security`)** — Authorised users & roles (`Primary Admin`, `Secondary User`, `Guest`), add/suspend/revoke/restore/remove flows, device-specific user access toggles, simulated fingerprint and voice authentication previews, PIN/password & MFA policy settings, active session management (`Sign Out` / `Sign Out Others`), login activity history, security event history, suspicious access alert banner (`Simulate Alert` & `Acknowledge`), authentication methods, and workspace permission policies.
5. **Settings (`/settings`)** — User profile, application preferences, appearance (theme atmosphere, compact density, reduced effects), voice & audio (synced with Voice Assistant), device preferences, security preferences (synced with Security), notification controls, privacy controls, application version & backend integration status, plus confirmed **Reset Preferences** and **Reset All Mock Data** actions.
6. **Global UX** — Persistent header Notification Centre (unread badge, `All`/`Unread` filter, mark read, dismiss, clear), toast notifications (`info`, `success`, `warning`, `error`), native `<dialog>` confirmations, keyboard focus management, responsive desktop sidebar & swipeable mobile drawer, and motion-preference-safe animations.

## Mock-Only Functionality

The following are **simulated locally in the browser** and perform zero real OS, biometric, network, or cloud operations:

- Microphone capture, speech-to-text, text-to-speech, and AI command execution
- Windows and Android device discovery, pairing codes, pings, syncs, and handoffs
- Fingerprint scanning, voiceprint verification, PIN/password policies, and MFA checks
- Authorisation enforcement, remote session revocation, and suspicious access alerts
- REST API and WebSocket adapters inside `frontend/src/services/`

## Future Backend Integration Architecture

The frontend is prepared to connect to three separately developed backend services via the interfaces in `frontend/src/services/`:

1. **Windows Laptop Backend** (`backend/laptop-backend/` — planned) — Executes approved Windows actions, app launching, media/lock controls, and telemetry reporting.
2. **Android Mobile Backend** (`backend/mobile-backend/` — Member 1) — Companion agent for Android notifications, clipboard relay, battery telemetry, and mobile controls.
3. **Central Integration Backend** (`backend/integration-backend/` — planned) — Coordinates authentication, pairing handshakes, REST endpoints (`VITE_API_BASE_URL`), and real-time WebSocket relay (`VITE_WS_BASE_URL`) between the frontend and both device agents.

`frontend/src/services/apiClient.ts` intentionally refuses live HTTP calls while `VITE_USE_MOCK_SERVICES=true` or `VITE_API_BASE_URL` is unset, ensuring no fake live API successes are ever emitted.
