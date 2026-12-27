# Agros office gateway (ESP32 + LoRa)

Hears the field stations, passes each signed message to `/api/sensors` unchanged, and radios the server's receipt back.
**Status: compiles in Wokwi (26 Dec 2026), not tested on hardware.** Circuit and the whole system: [`docs/FIELD_DEVICES.md`](../../docs/FIELD_DEVICES.md).

1. Copy `config.example.h` to `config.h` (git-ignored); fill in the Wi-Fi and the host's root certificate.
2. **Power safety (26 Dec 2026 review):** `HAS_BATTERY` defaults to `0` (no loose lithium cell). Do **not** install or power a loose backup cell as drawn; feed the gateway from a certified 5 V mini-UPS instead. See the warning in [`docs/FIELD_DEVICES.md`](../../docs/FIELD_DEVICES.md).
3. Arduino IDE, board "ESP32 Dev Module", libraries LoRa (Sandeep Mistry) and U8g2.
4. The light: green working, amber on backup battery (`HAS_BATTERY 1` only), red no internet, purple no radio found.
