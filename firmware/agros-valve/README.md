# Agros paddy water valve (ESP32)

Fail-closed paddy irrigation valve matching the unit-tested rules in `src/engine/fieldDevices.js` (`decideValve`):
- Opens **only** on an HMAC-SHA256 signed order with an explicit time limit (capped at `MAX_VALVE_MINUTES`).
- Closes automatically when the time limit, target standing water level, or lost-link timeout (`LINK_TIMEOUT_S`) is reached.
- Physical manual handle switches always override software orders.

**Status, 26 December 2026: reference design, NOT yet compiled or tested on hardware.**
