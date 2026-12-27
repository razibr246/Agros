// Agros grain store guard (ESP32): watches stored rough rice temperature and humidity.
// Reads three SHT31 inside the spear (80, 50 and 20 cm below the grain surface), shows one light and sends the depth that
// needs attention, signed, to /api/sensors. With a probe dead it sends nothing, so the app shows the guard as quiet.
// Light: green = the three readings look dry (never "safe to eat"), amber = damp, red = wet, red blinking = hot,
// violet blinking = no reading. An SHT31 has only two addresses, so the third sits on a second pair of wires.
// Safety evaluation uses the ONLY opened source in the repo: University of Arkansas Extension FSA-1074
// Table D & Table 1 (src/data/harvest/rice_emc.js -> src/engine/fieldDevices.js assessGrainStore()).
// Note: FSA-1074 is for US long-grain rough rice; Bangladeshi varieties have not been measured against it.
//
// Status, 27 December 2026: reference design, compiled and run in Wokwi (seven scenes), NOT tested on hardware.
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include <time.h>
#include "config.h"
#include "guard_rules.h"

#define PIN_BUZZER 25
#define PIN_RED    26   // three-colour light, common cathode
#define PIN_GREEN  27
#define PIN_BLUE   14
struct Place { TwoWire *bus; uint8_t addr; const char *name; };
const Place PLACES[3] = { { &Wire, 0x44, "80 cm" }, { &Wire, 0x45, "50 cm" }, { &Wire1, 0x44, "20 cm" } };
Probe probes[3];
Light light = FAULT;

Preferences prefs;
WiFiClientSecure tls;
HTTPClient http;

static uint32_t nextCounter() {
  uint32_t n = prefs.getUInt("n", 0) + 1;
  prefs.putUInt("n", n);
  return n;
}

/** The SHT31's own check byte over two bytes (polynomial 0x31, start 0xFF). */
static uint8_t crc8(const uint8_t *p) {
  uint8_t c = 0xFF;
  for (int i = 0; i < 2; i++) { c ^= p[i]; for (int b = 0; b < 8; b++) c = c & 0x80 ? (c << 1) ^ 0x31 : c << 1; }
  return c;
}

static void readProbe(const Place &at, Probe &p) {
  p.read = false;
  at.bus->beginTransmission(at.addr);
  at.bus->write(0x24); at.bus->write(0x00); // single shot, high repeatability
  if (at.bus->endTransmission() != 0) return;
  delay(20);
  if (at.bus->requestFrom(at.addr, (uint8_t)6) != 6) return;
  uint8_t d[6];
  for (int i = 0; i < 6; i++) d[i] = at.bus->read();
  if (crc8(d) != d[2] || crc8(d + 3) != d[5]) return; // a damaged reading is no reading
  p.tempC = -45.0f + 175.0f * ((d[0] << 8) | d[1]) / 65535.0f;
  p.rh = 100.0f * ((d[3] << 8) | d[4]) / 65535.0f;
  p.read = true;
}

static void showLight() {
  bool beat = (millis() / 500) % 2;
  bool red = light == DAMP || light == WET || ((light == HOT || light == FAULT) && beat);
  digitalWrite(PIN_RED, red);
  digitalWrite(PIN_GREEN, light == DRY || light == DAMP);
  digitalWrite(PIN_BLUE, light == FAULT && beat);
  digitalWrite(PIN_BUZZER, light == HOT && (millis() / 1000) % 60 == 0); // one short beep a minute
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
  Wire1.begin(32, 33);
  prefs.begin("agros-gg", false);
  for (int pin : { PIN_BUZZER, PIN_RED, PIN_GREEN, PIN_BLUE }) { pinMode(pin, OUTPUT); digitalWrite(pin, LOW); }
  tls.setCACert(ROOT_CA);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  configTime(0, 0, "pool.ntp.org", "time.google.com");
}

void loop() {
  static uint32_t last = 0;
  if (!last || millis() - last >= (uint32_t)INTERVAL_MS) {
    last = millis();
    for (int i = 0; i < 3; i++) {
      readProbe(PLACES[i], probes[i]);
      if (probes[i].read) Serial.printf("GRAIN %s T=%.1fC RH=%.1f%%\n", PLACES[i].name, probes[i].tempC, probes[i].rh);
      else Serial.printf("GRAIN %s NO READING\n", PLACES[i].name);
    }
    int worst;
    light = guardLight(probes, HOT_C, worst);
    static const char *NAMES[] = { "LOOKS DRY", "DAMP", "WET", "HOT", "FAULT" };
    Serial.printf("LIGHT %s\n", NAMES[light]);
    if (worst >= 0) postReading(probes[worst].tempC, probes[worst].rh);
  }
  showLight();
  delay(50);
}
