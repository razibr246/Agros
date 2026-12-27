# Agros field station (ESP32 + LoRa)

Soil, water and weather from one mast, every 15 minutes, signed and kept in flash until the server has them.
**Status: runs in the Wokwi simulator; the radio build compiles there (26 Dec 2026), and nothing is tested on hardware.**
Circuit, checks and limits: [`docs/FIELD_DEVICES.md`](../../docs/FIELD_DEVICES.md).

1. `openssl rand -hex 32` makes the station's key; put `AGR-0001:<key>` in the server's `SENSOR_DEVICE_KEYS`.
2. Copy `config.example.h` to `config.h` (git-ignored) and fill it in. Keep `partitions.csv` beside the sketch.
3. Arduino IDE, board "ESP32 Dev Module", libraries OneWire, DallasTemperature and LoRa (Sandeep Mistry).
4. At switch-on send `T<unix seconds>` on the serial line within 5 seconds to set the clock.
5. Calibrate the 30 cm probe in this field's soil (`calibrateVwc`), and run a week beside a reference.

Simulator: load the files in `sim/` with the sketch at wokwi.com.
Parametric enclosure concept (OpenSCAD, **not compiled or tested**): [`cad/field_station_enclosure.scad`](cad/field_station_enclosure.scad).
