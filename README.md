# Synapse AI — Cross Device AI Assistant

Synapse AI is a cross-device AI assistant platform designed to unify **Windows** desktops/laptops and **Android** phones/tablets under a single intelligent control surface.

> **Current Status:** Phase 1 — Frontend Prototype (Mock Data Only). No backend server, real device control, cloud connectivity, or live authentication is connected yet.

## Project Structure

```text
cross-device-ai/
├── frontend/                  # React + Vite + TypeScript + Tailwind CSS dashboard
│   ├── public/
│   └── src/
│       ├── assets/            # Brand marks and static assets
│       ├── components/        # Reusable UI primitives, layout shell, feature widgets
│       ├── context/           # App-wide mock state (devices, activity, security, settings)
│       ├── data/              # Typed mock datasets for Windows & Android devices
│       ├── hooks/             # Reusable hooks (voice simulation, toasts, media queries)
│       ├── pages/             # Route views: Dashboard, VoiceAssistant, Devices, Security, Settings
│       ├── types/             # Shared TypeScript interfaces prepared for API integration
│       ├── App.tsx
│       └── main.tsx
├── backend/                   # Planned: Mesh relay, device orchestration, and auth API
├── docs/                      # Architecture notes and future integration specifications
└── README.md
```

## Running the Frontend

```bash
cd frontend
npm install
npm run dev
```

Available scripts inside `frontend/`:

- `npm run dev` — Start the Vite development server
- `npm run typecheck` — Run TypeScript type checks
- `npm run build` — Type-check and create a production build in `frontend/dist`
- `npm run preview` — Preview the production build locally

## Included Pages

1. **Dashboard** — AI assistant core status, connected device cards, quick action buttons, and filterable recent activity.
2. **Voice Assistant** — Simulated microphone orb, waveform visualizer, target-device selector, quick prompt chips, and interactive conversation area.
3. **Connected Devices** — Example Windows and Android devices with online/standby/offline status, search/filtering, mock pairing wizard, and device inspector dialog.
4. **Security** — Mock UI for authorised users, authentication methods, and cross-device permission settings.
5. **Settings** — Application, appearance, voice, notification, and privacy preferences with local mock state reset.
