// Copy to config.h (git-ignored) and fill in. Never commit config.h: it holds the office's Wi-Fi password.
#pragma once
#define WIFI_SSID  ""
#define WIFI_PASS  ""
#define API_URL    "https://agroscongress.vercel.app/api/sensors"
#define HAS_SCREEN  1        // 2.42 inch SSD1309 at I2C 0x3C
// Default 0: NO loose backup cell (see fire-safety warning in docs/FIELD_DEVICES.md).
// Feed the gateway from a certified 5 V mini-UPS instead. Set 1 ONLY after a qualified battery check.
#define HAS_BATTERY 0
// The same radio settings as the stations. Ask BTRC which band and power may be used before transmitting outdoors.
#define LORA_HZ    433E6
#define LORA_DBM   14
#define LORA_SF    9
// The host's root certificate (PEM), e.g. the last one of: openssl s_client -showcerts -connect agroscongress.vercel.app:443
#define ROOT_CA R"(-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
)"
