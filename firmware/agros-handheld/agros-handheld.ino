// Agros handheld soil tester (ESP32): walk-around soil probe for agriculture officers.
// Same RS485 10 cm soil probe as firmware/agros-field-station, optional e-paper display, GPS UART,
// Measure and Send buttons, Wi-Fi HTTPS POST to /api/sensors with HMAC-SHA256 X-Agros-Device / X-Agros-Sig.
//
// Status, 26 December 2026: reference design, compiles in Wokwi, NOT tested on hardware.
// Circuit & limits: docs/FIELD_DEVICES.md (no NPK reading; bulk EC only, rough pH; use a soil test).
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include "config.h"

#if HAS_GPS
#include <TinyGPSPlus.h>
TinyGPSPlus gps;
#endif

// Pins matching docs/FIELD_DEVICES.md station probe convention
#define PIN_RS485_RX 16
#define PIN_RS485_TX 17
#define PIN_RS485_DE 25
#define PIN_PROBE_PWR 32
#define PIN_BTN_MEASURE 26
#define PIN_BTN_SEND 27
#define PIN_GPS_RX 34
#define PIN_GPS_TX 33

Preferences prefs;
WiFiClientSecure tls;
HTTPClient http;

struct Reading {
  bool valid = false;
  float vwc = 0, soil_t = 0, ec = 0, ph = 0;
  double lat = 0, lon = 0;
  bool hasGps = false;
  uint32_t ts = 0, atMs = 0;
};
Reading last;

static uint32_t nextCounter() {
  uint32_t n = prefs.getUInt("n", 0) + 1;
  prefs.putUInt("n", n);
  return n;
}

static String hmacHex(const String &body) {
  uint8_t key[64] = {0};
  size_t klen = strlen(DEVICE_KEY_HEX) / 2;
  if (klen > 64) klen = 64;
  for (size_t i = 0; i < klen; i++) {
    char tmp[3] = { DEVICE_KEY_HEX[2 * i], DEVICE_KEY_HEX[2 * i + 1], 0 };
    key[i] = (uint8_t)strtoul(tmp, nullptr, 16);
  }
  uint8_t out[32];
  // HMAC-SHA256 written over the plain hash: newer ESP32 cores no longer carry mbedtls_md_hmac_*
  uint8_t pad[64], inner[32];
  for (int round = 0; round < 2; round++) {
    for (int i = 0; i < 64; i++) pad[i] = key[i] ^ (round ? 0x5c : 0x36);
    mbedtls_md_context_t ctx;
    mbedtls_md_init(&ctx); mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 0);
    mbedtls_md_starts(&ctx); mbedtls_md_update(&ctx, pad, 64);
    if (round) mbedtls_md_update(&ctx, inner, 32); else mbedtls_md_update(&ctx, (const uint8_t *)body.c_str(), body.length());
    mbedtls_md_finish(&ctx, round ? out : inner); mbedtls_md_free(&ctx);
  }
  char hex[65];
  for (int i = 0; i < 32; i++) sprintf(hex + 2 * i, "%02x", out[i]);
  return String(hex);
}

static uint16_t crc16Modbus(const uint8_t *buf, size_t len) {
  uint16_t crc = 0xFFFF;
  for (size_t i = 0; i < len; i++) {
    crc ^= buf[i];
    for (int b = 0; b < 8; b++) crc = (crc & 1) ? ((crc >> 1) ^ 0xA001) : (crc >> 1);
  }
  return crc;
}

static bool readRs485Probe(Reading &out) {
  digitalWrite(PIN_PROBE_PWR, HIGH);
  delay(800);
  uint8_t req[8] = { 0x01, 0x03, 0x00, 0x00, 0x00, 0x04, 0x44, 0x09 }; // addr 1, regs 0..3: VWC, temp, EC, pH
  while (Serial2.available()) Serial2.read();
  digitalWrite(PIN_RS485_DE, HIGH);
  delay(2);
  Serial2.write(req, 8);
  Serial2.flush();
  digitalWrite(PIN_RS485_DE, LOW);

  uint8_t resp[16]; int got = 0; uint32_t t0 = millis();
  while (got < 13 && millis() - t0 < 800) { if (Serial2.available()) resp[got++] = Serial2.read(); }
  digitalWrite(PIN_PROBE_PWR, LOW);
  if (got < 13 || resp[0] != 0x01 || resp[1] != 0x03 || resp[2] != 8) return false;
  uint16_t want = (resp[12] << 8) | resp[11];
  if (crc16Modbus(resp, 11) != want) return false;

  out.vwc = ((resp[3] << 8) | resp[4]) / 10.0f;
  out.soil_t = (int16_t)((resp[5] << 8) | resp[6]) / 10.0f;
  out.ec = ((resp[7] << 8) | resp[8]) / 1000.0f; // bulk uS/cm -> dS/m (NOT laboratory ECe)
  out.ph = ((resp[9] << 8) | resp[10]) / 10.0f;  // rough estimate only
  // Time and place belong to the measurement, not to the moment it is sent from the office.
  out.ts = (uint32_t)time(nullptr);
  out.atMs = millis();
  out.hasGps = false;
#if HAS_GPS
  if (gps.location.isValid() && gps.location.age() < 10000) { out.lat = gps.location.lat(); out.lon = gps.location.lng(); out.hasGps = true; }
#endif
  out.valid = true;
  return true;
}

static void showReading(const char *status) {
  Serial.printf("[%s] VWC=%.1f%% T=%.1fC EC=%.2fdS/m pH=%.1f GPS=%s(%.5f,%.5f)\n",
    status, last.vwc, last.soil_t, last.ec, last.ph, last.hasGps ? "ok" : "none", last.lat, last.lon);
  // Note: add GxEPD2 e-paper rendering call here when panel model is chosen and wired.
}

static bool sendReading() {
  if (!last.valid) { showReading("no reading"); return false; }
  if (WiFi.status() != WL_CONNECTED) { WiFi.begin(WIFI_SSID, WIFI_PASS); showReading("no wifi"); return false; }
  uint32_t ts = last.ts;
  // Measured before the clock was set: work back from now.
  if (ts < 1600000000 && time(nullptr) > 1600000000) ts = (uint32_t)time(nullptr) - (millis() - last.atMs) / 1000UL;
  if (ts < 1600000000) { showReading("no clock"); return false; }

  uint32_t n = nextCounter();
  char buf[256];
  if (last.hasGps) {
    snprintf(buf, sizeof buf,
      "{\"d\":\"%s\",\"n\":%u,\"t\":%u,\"r\":{\"vwc\":%.1f,\"soil_t\":%.1f,\"ec\":%.2f,\"ph\":%.1f,\"lat\":%.6f,\"lon\":%.6f}}",
      DEVICE_ID, (unsigned)n, (unsigned)ts, last.vwc, last.soil_t, last.ec, last.ph, last.lat, last.lon);
  } else {
    snprintf(buf, sizeof buf,
      "{\"d\":\"%s\",\"n\":%u,\"t\":%u,\"r\":{\"vwc\":%.1f,\"soil_t\":%.1f,\"ec\":%.2f,\"ph\":%.1f}}",
      DEVICE_ID, (unsigned)n, (unsigned)ts, last.vwc, last.soil_t, last.ec, last.ph);
  }
  String body(buf), sig = hmacHex(body);
  http.setConnectTimeout(4000); http.setTimeout(5000);
  if (!http.begin(tls, API_URL)) return false;
  http.addHeader("Content-Type", "text/plain");
  http.addHeader("X-Agros-Device", DEVICE_ID);
  http.addHeader("X-Agros-Sig", sig);
  int code = http.POST(body);
  http.end();
  showReading(code == 200 ? "sent" : "send failed");
  return code == 200;
}

void setup() {
  Serial.begin(115200);
  prefs.begin("agros-hh", false);
  pinMode(PIN_RS485_DE, OUTPUT); digitalWrite(PIN_RS485_DE, LOW);
  pinMode(PIN_PROBE_PWR, OUTPUT); digitalWrite(PIN_PROBE_PWR, LOW);
  pinMode(PIN_BTN_MEASURE, INPUT_PULLUP);
  pinMode(PIN_BTN_SEND, INPUT_PULLUP);
  Serial2.begin(4800, SERIAL_8N1, PIN_RS485_RX, PIN_RS485_TX);
#if HAS_GPS
  Serial1.begin(9600, SERIAL_8N1, PIN_GPS_RX, PIN_GPS_TX);
#endif
  tls.setCACert(ROOT_CA);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
#if HAS_GPS
  while (Serial1.available()) gps.encode(Serial1.read());
#endif
  if (digitalRead(PIN_BTN_MEASURE) == LOW) {
    delay(40);
    if (readRs485Probe(last)) showReading("measured"); else showReading("probe error");
    while (digitalRead(PIN_BTN_MEASURE) == LOW) delay(20);
  }
  if (digitalRead(PIN_BTN_SEND) == LOW) {
    delay(40);
    sendReading();
    while (digitalRead(PIN_BTN_SEND) == LOW) delay(20);
  }
}
