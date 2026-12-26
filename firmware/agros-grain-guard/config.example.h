// Copy to config.h (git-ignored) and fill in. Never commit config.h.
#pragma once
#define DEVICE_ID      "AGR-G001"
#define DEVICE_KEY_HEX ""
#define WIFI_SSID      ""
#define WIFI_PASS      ""
#define API_URL        "https://agroscongress.vercel.app/api/sensors"
#define INTERVAL_MS    900000UL  // 15 minutes
// Leave 0 until set from an opened grain-storage source (server/app checks FSA-1074 Table D & Table 1 EMC).
#define ALERT_MAX_RH   0
#define ROOT_CA R"(-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)"
