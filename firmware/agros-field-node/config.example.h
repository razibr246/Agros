// Copy to config.h (git-ignored) and fill in. Never commit config.h: it holds this node's secret key.
#pragma once
#define WIFI_SSID      "your-wifi"
#define WIFI_PASS      "your-wifi-password"
#define API_URL        "https://agroscongress.vercel.app/api/sensors"
#define DEVICE_ID      "AGR-0001"
// 32 random bytes as 64 hex characters; the same value goes in the server's SENSOR_DEVICE_KEYS for this DEVICE_ID.
// Make one with:  openssl rand -hex 32
#define DEVICE_KEY_HEX "0000000000000000000000000000000000000000000000000000000000000000"
#define INTERVAL_S     900      // one message every 15 minutes
// Root certificate of the server (PEM), so the node talks only to the real endpoint. Paste the current root CA of
// the host here; see README.md for how to get it.
#define ROOT_CA        ""
// Which sensors this node carries (1 = fitted).
#define HAS_SOIL_PROBE   1   // capacitive soil-moisture probe on GPIO34
#define HAS_DS18B20      1   // soil temperature on GPIO4
#define HAS_BME280       1   // air temperature and humidity on I2C (SDA 21, SCL 22)
#define HAS_RAIN_GAUGE   1   // tipping bucket reed switch on GPIO27 (to GND, internal pull-up)
#define HAS_ULTRASONIC   0   // waterproof ultrasonic (JSN-SR04T) TRIG 13 / ECHO 14, for standing water in paddy
#define HAS_EC_PROBE     0   // analogue EC probe on GPIO32 (needs its own calibration, see README)
