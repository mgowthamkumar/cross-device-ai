# Synapse AI — Frontend Architecture

## Design Goals

- **Clean Separation of Concerns:** Pages compose feature components, which consume typed state via `AppContext` and custom hooks (`useVoiceSimulation`, `useToasts`, `useDocumentTitle`, `useMediaQuery`).
- **Ready for Real Integrations:** Every entity in `frontend/src/types/index.ts` (`Device`, `ActivityEntry`, `AuthorizedUser`, `AuthMethod`, `PermissionSetting`, `VoiceMessage`, `AppPreferences`) is modeled cleanly so mock providers in `AppContext` can later be swapped for REST/WebSocket clients without rewriting UI components.
- **Responsive & Accessible:** Desktop uses a persistent sidebar (`>= 1024px`); smaller viewports use a swipeable native `<dialog>` navigation drawer. All dialogs use native `<dialog>` with `showModal()`, focus management, and keyboard dismissal. Status indicators always pair color with icons and text labels.

## Future Integration Seams

1. **Device Bridge Agent (Windows & Android):** Replace `mockDevices` and simulated ping/toggle/handoff actions in `AppContext` with live device telemetry streams.
2. **Voice Pipeline:** Replace `useVoiceSimulation` with real microphone capture (Web Audio / native bridge) and streaming STT/TTS endpoints.
3. **Security & Auth:** Replace mock users, auth methods, and permission toggles with real identity verification and signed device certificates.
