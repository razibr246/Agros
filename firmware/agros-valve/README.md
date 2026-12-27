# Agros paddy water valve (ESP32)

Fail-closed paddy irrigation valve matching the unit-tested rules in `src/engine/fieldDevices.js` (`decideValve`):
- Opens **only** on an HMAC-SHA256 signed order with an explicit time limit (capped at `MAX_VALVE_MINUTES`).
- Closes automatically when the time limit, target standing water level, or lost-link timeout (`LINK_TIMEOUT_S`) is reached.
- Stays closed without a believable water reading, a signed time, or a 64-character key: it never fills blind.
- Needs a signed `T:` time line about once a minute as well as the `V:` order (format at the top of the sketch). Nothing in
  the app or the gateway sends either line yet.
- Drives the motor gate of the 3D design: shuts at boot and early on a low battery, stops at its end switches, backs off and
  gives up after three blocked tries (a gate that cannot open is shut again, never left half open), and treats a cut switch wire as a fault (`gateDrive`).
- Set `CURRENT_LIMIT_MA` from a measurement on the built gate; until then the motor never turns.
- Physical manual handle switches always override software orders.

**Status, 26 December 2026: reference design, compiles in Wokwi, NOT tested on hardware. Its rules were tried in the simulator: a forged order, a repeated order, a full field and an impossible water reading all leave it closed.**
