# Agros grain store guard (ESP32)

Monitors temperature and relative humidity inside stored grain and sends signed readings to `/api/sensors`.
The repository checks readings against the **only opened source**: University of Arkansas Cooperative Extension
**FSA-1074** (`src/data/harvest/rice_emc.js`, Table D & Table 1: safe rough-rice moisture `12%` long-term / `14%` short-term cool),
implemented in `src/engine/fieldDevices.js` (`assessGrainStore`).

Three SHT31 sensors sit 80, 50 and 20 cm below the grain surface. The light rules are in `guard_rules.h`, the same as
`guardLight` in `src/engine/fieldDevices.js`: change both together. A dead sensor blinks violet and sends nothing.
`HOT_C` defaults to `0`: the light then counts grain as hot above 37.8 °C, where the moisture table ends. That is not a
published limit for heating paddy; the officer can set a lower one.

**Status, 27 December 2026: reference design. Compiled and run in Wokwi: the light was right for dry, damp, wet and hot grain,
a silent sensor and a damaged reading. NOT tested on hardware.**
