# Agros field devices

Our own devices for the farmer's land and the officer's desk, so that Agros does not depend on satellites alone.
**Status, 27 December 2026: designs, compiled reference firmware and simulations. Nothing here has been built or tested on hardware.**

## How the data travels

```
field station --LoRa 433 MHz--> office gateway --Wi-Fi, HTTPS--> /api/sensors --checks S1..S7--> app
      ^                               |                               |
      +------ receipt "A<n>:<ack>" ---+------------ ack --------------+
```

1. Every 15 minutes the station measures, writes two signed messages (soil, weather) to its own flash and sends them.
2. The gateway passes each message on unchanged. It holds no station's key, so it cannot alter one.
3. The server checks the signature and that the counter rose, stores the message, and signs a receipt.
4. The station deletes a message only on that receipt. Without a network it keeps a week (1344 messages).

Code: [`firmware/agros-field-station`](../firmware/agros-field-station), [`firmware/agros-gateway`](../firmware/agros-gateway),
[`api/_sensors.js`](../api/_sensors.js), [`src/engine/sensors.js`](../src/engine/sensors.js).

## The devices (3D designs)

The links are private to the project owner until shared.

| Device | For | What it does | 3D design |
| --- | --- | --- | --- |
| Field station | farmer, officer | Soil at 10 and 30 cm, standing water, rain, wind, light, leaf wetness | [open](https://claude.ai/artifact/VWjbBB1e4dnyd6vki8KtD6) |
| Handheld soil tester | officer | Walk-round soil readings with position | [open](https://claude.ai/artifact/BVSngP9kjtHoscVfbzSZcW) |
| Insect camera trap | officer | Photographs insects on a trap | [open](https://claude.ai/artifact/LyGz3UGWhjFUV772VJpBY9) |
| Paddy water valve | farmer | Lets water into a paddy field | [open](https://claude.ai/artifact/GRrhHuc6T2N78zdiiXqF4S) |
| Office gateway | office | Radio to internet, with a screen and status light | [open](https://claude.ai/artifact/MdWpzV3jj7rEY4mbA3hDvW) |
| Field robot | officer | Carries a soil probe and a camera through a field | [open](https://claude.ai/artifact/7Lz6gmHknRi2p9FE9VCqXU) |
| Grain store guard | farmer | Watches stored grain | [open](https://claude.ai/artifact/FoTggjqG5K8K7GpAgioCZU) |
| Village voice box | farmer | Speaks Agros's messages aloud | [open](https://claude.ai/artifact/Qw8o73j5NLu9izBgYrkGf1) |

The station, gateway, handheld, valve and grain guard have firmware. The trap, robot and voice box are mechanical designs so far.

## Field station circuit (ESP32 DevKitC)

| Part | Pins |
| --- | --- |
| RS485 soil probe, 10 cm (moisture, temperature, EC, pH) | RX 16, TX 17, DE 25 |
| Capacitive probe, 30 cm | 33 |
| DS18B20, 30 cm (4.7 kΩ pull-up) | 4 |
| Ultrasonic over the water | TRIG 13, ECHO 14 through 1k/2k (it answers at 5 V) |
| SHT31 air (0x44), BH1750 light (0x23), DS3231 clock (0x68, UTC) | SDA 21, SCL 22 |
| Wind cups, vane (AS5600), rain bucket, leaf plate | 26, 36, 27, 39 |
| Battery through 100k/100k | 35 |
| Sensor power switch (HIGH = on) | 32 |
| LoRa RA-02 | SCK 18, MISO 19, MOSI 23, NSS 5, RST to EN |

Gateway: LoRa SCK 18, MISO 19, MOSI 23, NSS 5, RST 14; screen SDA 21, SCL 22; light 4; adapter sense 34.

## What was checked

- The station's sketch runs in the Wokwi simulator (files in `firmware/agros-field-station/sim`): every sensor gave a value,
  messages queued while the gateway was off and drained to none when it came back, and bucket tips were counted.
- Two messages copied from that run pass our server's signature check (`api/sensors.test.js`).

## What was not

- The LoRa radio and deep sleep: Wokwi simulates neither. All six
  sketches compile there (26 and 27 December 2026), but no radio link has been tried.
- Battery life, range, strength in a storm, waterproofing, and every sensor's accuracy.

## Hazards, and what was changed in the models (27 December 2026)

A design review on 26 December found faults that could hurt someone. The models were redrawn to reduce them and reviewed again.
Nothing has been built, a review can miss things, and the firmware does not make a dangerous build safe: someone qualified
must check a design before anyone makes or uses it.

- **Gateway:** the loose lithium cell is gone from the model; a certified 5 V mini-UPS feeds it. Do not add a cell. The main
  board's circuit is still not designed.
- **Field station:** a factory-made protected pack with a fuse replaces the loose cells, and the mast stands deeper. Its hold
  in soft, wet soil is a calculation, not a test.
- **Village voice box:** the second review found new faults: raising a heavy pole by hand, an open pit, loudness in front of
  the horn, rain at the speaker, and weak rails under the solar panel. These are being reduced. It has no firmware.
- **Field robot:** a spring sleeve now meets a foot before the probe does, and the frame, handle and battery are fixed
  down. It has no firmware, and stopping when the signal is lost is only a written rule.
- **Paddy water valve:** the firmware was tried in the simulator: it shut on a low battery, on a blocked opening and on a full
  field, and stopped on a cut switch wire. The motor's current limit must be measured on a real gate; until it is set, the
  motor never turns. Nothing sends the valve its signed lines yet.
- **Grain store guard:** the light is never green when a sensor is silent, a reading is damaged or grain is hot (simulator, 27
  December). Pushing the spear in can tip a person into the grain: never stand on or lean over loose grain.

## Limits to say out loud

- No NPK reading. In a CGIAR/CUNORI comparison, low-cost NPK probes hardly followed the laboratory (R² 0.00006 to 0.25,
  [source](https://cgspace.cgiar.org/server/api/core/bitstreams/fe955214-2ee7-490a-9f63-1d5a7fa09f96/content)). Use a soil test.
- The probe's EC is bulk EC, not the laboratory's ECe, and its pH is rough.
- The wind factor (2.7) is a guess until compared with a reference anemometer.
- We found no BTRC rule that frees 433 MHz LoRa from a licence. Ask BTRC before transmitting outdoors.
- Seed variety and sowing date cannot be sensed: the farmer enters them in the app.

## Work still open (updated 27 December 2026)

1. **Gateway power:** no firmware change makes a loose cell safe; use the mini-UPS. A no-cell build default (`HAS_BATTERY 0`) is now added in `firmware/agros-gateway/config.example.h`.
2. **Handheld soil tester:** reference firmware added in `firmware/agros-handheld/` (compiles in Wokwi, not tested on hardware). `parseMessage` and `toValues` in `src/engine/sensors.js` now accept bounded optional `lat`/`lon`, tested in `src/engine/fieldDevices.test.js`.
3. **Paddy water valve:** reference firmware added in `firmware/agros-valve/` (compiles in Wokwi, not tested on hardware); fail-closed rules (`decideValve`) implemented and tested in `src/engine/fieldDevices.js` / `fieldDevices.test.js`.
4. **Grain store guard:** reference firmware added in `firmware/agros-grain-guard/` (compiles in Wokwi, not tested on hardware); `assessGrainStore` reuses the opened `FSA-1074` table (`src/data/harvest/rice_emc.js`); the light rules (`guardLight`) are the same in the app and the firmware, and were run in the simulator for seven cases.
5. **App:** officer page added at `/officer/devices` (`src/pages/officer/FieldDevices.jsx`), listing all 8 devices with explicit **design / not tested** labels and the gateway battery warning.

Remaining hardware work: compile & bench-test each firmware on real ESP32 hardware, verify BTRC 433 MHz rules, and calibrate sensors beside laboratory/reference instruments.

Rules: follow `AGENTS.md`. Never call a device tested, safe or accurate without a record. No prices or limits from
memory. No keys in the repository. Check `git status` first and change only the lines you need; do not commit or push.
Do not touch the Telegram bot's settings: it is limited to one number on purpose. Finish with `npm test` and `npm run build`.
