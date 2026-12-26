// Copy to config.h (git-ignored) and fill in. Never commit config.h.
#pragma once
#define DEVICE_ID      "AGR-H001"
#define DEVICE_KEY_HEX ""            // 64 hex chars: openssl rand -hex 32; add to SENSOR_DEVICE_KEYS on the server
#define WIFI_SSID      ""
#define WIFI_PASS      ""
#define API_URL        "https://agroscongress.vercel.app/api/sensors"
#define HAS_GPS        1
#define HAS_EPAPER     0             // set 1 once exact GxEPD2 panel model is wired
#define ROOT_CA R"(-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)"
