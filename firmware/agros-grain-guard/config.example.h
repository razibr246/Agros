// Copy to config.h (git-ignored) and fill in. Never commit config.h.
#pragma once
#define DEVICE_ID      "AGR-G001"
#define DEVICE_KEY_HEX ""
#define WIFI_SSID      ""
#define WIFI_PASS      ""
#define API_URL        "https://agroscongress.vercel.app/api/sensors"
#define INTERVAL_MS    900000UL  // 15 minutes
// Above this many °C the light blinks red. The officer sets it; at 0 the end of the moisture table (37.8 °C) is used. No
// source for a heating limit in stored paddy was found, so none is claimed.
#define HOT_C          0
#define ROOT_CA R"(-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)"
