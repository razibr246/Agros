# Agros grain store guard (ESP32)

Monitors temperature and relative humidity inside stored grain and sends signed readings to `/api/sensors`.
The repository checks readings against the **only opened source**: University of Arkansas Cooperative Extension
**FSA-1074** (`src/data/harvest/rice_emc.js`, Table D & Table 1: safe rough-rice moisture `12%` long-term / `14%` short-term cool),
implemented in `src/engine/fieldDevices.js` (`assessGrainStore`).

`ALERT_MAX_RH` defaults to `0` (disabled) so no unverified limit is hard-coded from memory.

**Status, 26 December 2026: reference design, NOT yet compiled or tested on hardware.**
