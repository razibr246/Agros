# Agros handheld soil tester (ESP32)

Walk-around soil tester for agriculture officers: the same RS485 10 cm soil probe as the field station, GPS position
(`lat`/`lon` accepted by `parseMessage` in `src/engine/sensors.js`), Measure and Send buttons, e-paper display hook,
and signed Wi-Fi upload to `/api/sensors`.

**Status, 26 December 2026: reference firmware written, NOT yet compiled or tested on hardware.**

1. Copy `config.example.h` to `config.h` (git-ignored) and fill in Wi-Fi, device key and root CA.
2. Put `AGR-H001:<key>` in the server's `SENSOR_DEVICE_KEYS`.
3. Limits: no NPK reading (see CGIAR/CUNORI study linked in `docs/FIELD_DEVICES.md`); EC is bulk EC (not ECe), pH is rough.
