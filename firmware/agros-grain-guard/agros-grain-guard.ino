// Agros grain store guard (ESP32): watches stored rough rice temperature and humidity.
// Reads SHT31 (I2C 0x44) inside the grain store and sends signed messages to /api/sensors.
// Safety evaluation uses the ONLY opened source in the repo: University of Arkansas Extension FSA-1074
// Table D & Table 1 (src/data/harvest/rice_emc.js -> src/engine/fieldDevices.js assessGrainStore()).
// Note: FSA-1074 is for US long-grain rough rice; Bangladeshi varieties have not been measured against it.
//
// Status, 26 December 2026: reference design, NOT yet compiled or tested on hardware.
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include "config.h"

#define SHT31_ADDR 0x44
#define PIN_BUZZER 25
#define PIN_LED    26

Preferences prefs;
WiFiClientSecure tls;
HTTPClient http;

static uint32_t nextCounter() {
  uint32_t n = prefs.getUInt("n", 0) + 1;
  prefs.putUInt("n", n);
  return n;
}

static bool readSht31(float &tempC, float &rh) {
  Wire.beginTransmission(SHT31_ADDR);
  Wire.write(0x24); Wire.write(0x00); // single-shot high repeatability
  if (Wire.endTransmission() != 0) return false;
  delay(20);
  if (Wire.requestFrom(SHT31_ADDR, 6) != 6) return false;
  uint8_t d[6];
  for (int i = 0; i < 6; i++) d[i] = Wire.read();
  uint16_t rt = (d[0] << 8) | d[1];
  uint16_t rrh = (d[3] << 8) | d[4];
  tempC = -45.0f + 175.0f * ((float)rt / 65535.0f);
  rh = 100.0f * ((float)rrh / 65535.0f);
  return true;
}

static String hmacHex(const String &body) {
  uint8_t key[64];
  size_t klen = strlen(DEVICE_KEY_HEX) / 2;
  if (klen > 64) klen = 64;
  for (size_t i = 0; i < klen; i++) {
    char tmp[3] = { DEVICE_KEY_HEX[2 * i], DEVICE_KEY_HEX[2 * i + 1], 0 };
    key[i] = (uint8_t)strtoul(tmp, nullptr, 16);
  }
  uint8_t out[32];
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, key, klen);
  mbedtls_md_hmac_update(&ctx, (const uint8_t *)body.c_str(), body.length());
  mbedtls_md_hmac_finish(&ctx, out);
  mbedtls_md_free(&ctx);
  char hex[65];
  for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", out[i]);
  return String(hex);
}

static void postReading(float tempC, float rh) {
  if (WiFi.status() != WL_CONNECTED) return;
  uint32_t ts = (uint32_t)time(nullptr);
  if (ts < 1600000000) return;
  char buf[160];
  snprintf(buf, sizeof buf, "{\"d\":\"%s\",\"n\":%u,\"t\":%u,\"r\":{\"air_t\":%.1f,\"rh\":%.1f}}",
    DEVICE_ID, (unsigned)nextCounter(), (unsigned)ts, tempC, rh);
  String body(buf), sig = hmacHex(body);
  http.setConnectTimeout(4000); http.setTimeout(5000);
  if (!http.begin(tls, API_URL)) return;
  http.addHeader("Content-Type", "text/plain");
  http.addHeader("X-Agros-Device", DEVICE_ID);
  http.addHeader("X-Agros-Sig", sig);
  http.POST(body);
  http.end();
}

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  prefs.begin("agros-gg", false);
  pinMode(PIN_BUZZER, OUTPUT); digitalWrite(PIN_BUZZER, LOW);
  pinMode(PIN_LED, OUTPUT);    digitalWrite(PIN_LED, LOW);
  tls.setCACert(ROOT_CA);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
  static uint32_t last = 0;
  if (!last || millis() - last >= (uint32_t)INTERVAL_MS) {
    last = millis();
    float t = 0, rh = 0;
    if (readSht31(t, rh)) {
      // Local rough alarm only if configured in config.h; authoritative EMC check runs in src/engine/fieldDevices.js.
      bool warn = (ALERT_MAX_RH > 0 && rh >= ALERT_MAX_RH);
      digitalWrite(PIN_LED, warn ? HIGH : LOW);
      digitalWrite(PIN_BUZZER, warn ? HIGH : LOW);
      Serial.printf("GRAIN T=%.1fC RH=%.1f%% %s\n", t, rh, warn ? "ALERT" : "OK");
      postReading(t, rh);
    }
  }
  delay(500);
}
