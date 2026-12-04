# Agros field node (ESP32)

One battery node per field point. It wakes every 15 minutes, measures, signs the message with its own key, sends it
to `/api/sensors`, and sleeps. A tip of the rain gauge wakes it briefly to count.

**Status: written, not yet built or tested on hardware by this project.** Before an officer relies on it, run a node
for a week next to a reference (a hand moisture meter, the nearest BMD station) and calibrate the soil probe.

## Parts (one node, approximate)

| Part | Measures | Pin |
|---|---|---|
| ESP32 DevKit (or a low-power board such as FireBeetle ESP32) | | |
| Capacitive soil-moisture probe v1.2 (coated; resistive probes corrode in weeks) | soil moisture (raw) | GPIO34 |
| DS18B20 waterproof probe + 4.7 kΩ pull-up | soil temperature, 10 cm deep | GPIO4 |
| BME280 in a radiation shield, 1.5 m above the crop | air temperature, humidity | SDA 21, SCL 22 |
| Tipping-bucket rain gauge (reed switch, 0.2 mm per tip; check yours) | rain | GPIO27 to GND |
| JSN-SR04T waterproof ultrasonic, pointing down at the paddy | standing water | TRIG 13, ECHO 14 |
| Analogue EC probe (coastal fields, e.g. Dacope) | salinity | GPIO32 |
| 18650 cell + 1–2 W solar panel + charger, 100k/100k divider | battery | GPIO35 |

Wi-Fi reaches only near a house or a Union Digital Centre. For open fields, swap the Wi-Fi part for a LoRa radio and
a gateway, or a SIM7600 cellular module; the message and its signature stay the same.

## Set up

1. `openssl rand -hex 32` → this node's key. Put `AGR-0001:<key>` in the server's `SENSOR_DEVICE_KEYS`
   (`.env.local` locally, Vercel project settings in production). Never commit a key.
2. Copy `config.example.h` to `config.h` (git-ignored), fill in Wi-Fi, `DEVICE_ID`, `DEVICE_KEY_HEX`, the sensors
   fitted, and `ROOT_CA` (the host's root certificate, PEM; e.g. from
   `openssl s_client -showcerts -connect agroscongress.vercel.app:443`, the last certificate in the chain).
3. Arduino IDE or `arduino-cli`: board "ESP32 Dev Module"; libraries OneWire, DallasTemperature, Adafruit BME280.
   ```
   arduino-cli compile --fqbn esp32:esp32:esp32 firmware/agros-field-node
   arduino-cli upload  --fqbn esp32:esp32:esp32 -p /dev/ttyUSB0 firmware/agros-field-node
   ```
4. Record the node in the office's device list: id, the point in the field (lat/lon), the ultrasonic mount height in
   cm above the soil, and the soil probe's calibration.

## Calibrate the soil probe in this field's soil

Take a cup of the field's soil, air-dry it, and note the node's `vwc_raw` with the probe in it (dry). Then saturate it
and note `vwc_raw` again (wet). Measure the real moisture of both (oven-dry method, or a calibrated meter) and give the
four numbers to `calibrateVwc({ dryRaw, wetRaw, dryVwc, wetVwc })` in `src/engine/sensors.js`. Without this the app
uses a generic line and says so.

## What the server and the app check

Unknown device, wrong signature, a counter that does not rise (replay), a time in the future: refused. Every value is
then checked for range (S1), stuck (S2), spikes (S3), and the node for going quiet (S4); see `src/engine/sensors.js`.
