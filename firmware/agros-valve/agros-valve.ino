// Agros paddy water valve controller (ESP32): fail-closed irrigation valve.
// Mirrors src/engine/fieldDevices.js decideValve():
//   - Defaults CLOSED (relay LOW) at boot and after any reset.
//   - Opens ONLY on an HMAC-SHA256 signed order with an explicit time window (<= MAX_VALVE_MINUTES).
//   - Closes by itself when the time limit, target standing water level, or lost link timeout is reached.
//   - Physical manual handle switch always overrides software orders.
//
// Status, 26 December 2026: reference design, NOT yet compiled or tested on hardware.
#include <Arduino.h>
#include <mbedtls/md.h>
#include <time.h>
#include "config.h"

#define PIN_RELAY         25   // HIGH = energize valve open, LOW = fail-closed
#define PIN_MANUAL_CLOSED 26   // LOW when physical manual handle is forced CLOSED
#define PIN_MANUAL_OPEN   27   // LOW when physical manual handle is forced OPEN
#define PIN_TRIG          13   // ultrasonic over water (same as field station)
#define PIN_ECHO          14   // through 1k/2k divider (5 V sensor echo)

bool valveOpen = false;
bool orderVerified = false;
uint32_t orderIssuedAt = 0, orderExpiresAt = 0;
uint32_t lastLinkMs = 0;
uint32_t lastOrderNonce = 0;

static void setValve(bool open, const char *reason) {
  if (valveOpen != open) {
    valveOpen = open;
    digitalWrite(PIN_RELAY, open ? HIGH : LOW);
    Serial.printf("VALVE %s (%s)\n", open ? "OPEN" : "CLOSED", reason);
  }
}

static bool verifyHmac(const String &msg, const char *sigHex) {
  if (strlen(sigHex) != 64) return false;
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
  mbedtls_md_hmac_update(&ctx, (const uint8_t *)msg.c_str(), msg.length());
  mbedtls_md_hmac_finish(&ctx, out);
  mbedtls_md_free(&ctx);
  uint8_t diff = 0;
  for (int i = 0; i < 32; i++) {
    char tmp[3] = { sigHex[2 * i], sigHex[2 * i + 1], 0 };
    diff |= out[i] ^ (uint8_t)strtoul(tmp, nullptr, 16);
  }
  return diff == 0;
}

static float readWaterCm() {
  digitalWrite(PIN_TRIG, LOW); delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 30000UL);
  if (us == 0) return -1.0f;
  float distCm = us / 58.0f;
  return max(0.0f, (float)MOUNT_CM - distCm);
}

/** Expected serial/radio command format: "V:<nonce>:<issued_s>:<expires_s>:<64 hex hmac over first 4 fields>" */
static void handleSignedOrder(const String &line) {
  int lastColon = line.lastIndexOf(':');
  if (lastColon <= 0) return;
  String payload = line.substring(0, lastColon);
  String sig = line.substring(lastColon + 1);
  sig.trim();
  if (!payload.startsWith("V:") || !verifyHmac(payload, sig.c_str())) {
    Serial.println("VALVE_BAD_SIG");
    return;
  }
  int c1 = payload.indexOf(':', 2), c2 = payload.indexOf(':', c1 + 1);
  if (c1 < 0 || c2 < 0) return;
  uint32_t nonce = (uint32_t)strtoul(payload.substring(2, c1).c_str(), nullptr, 10);
  uint32_t issued = (uint32_t)strtoul(payload.substring(c1 + 1, c2).c_str(), nullptr, 10);
  uint32_t expires = (uint32_t)strtoul(payload.substring(c2 + 1).c_str(), nullptr, 10);
  if (nonce <= lastOrderNonce || expires <= issued) return;
  lastOrderNonce = nonce;
  orderIssuedAt = issued;
  uint32_t cap = issued + (uint32_t)MAX_VALVE_MINUTES * 60UL;
  orderExpiresAt = min(expires, cap);
  orderVerified = true;
  lastLinkMs = millis();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, LOW); // fail-closed at boot
  pinMode(PIN_MANUAL_CLOSED, INPUT_PULLUP);
  pinMode(PIN_MANUAL_OPEN, INPUT_PULLUP);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
}

void loop() {
  if (Serial.available()) handleSignedOrder(Serial.readStringUntil('\n'));

  // Physical manual handle always wins
  if (digitalRead(PIN_MANUAL_CLOSED) == LOW) { setValve(false, "VALVE_MANUAL_CLOSED"); delay(200); return; }
  if (digitalRead(PIN_MANUAL_OPEN) == LOW)   { setValve(true,  "VALVE_MANUAL_OPEN");   delay(200); return; }

  if (!orderVerified) { setValve(false, "VALVE_NO_ORDER"); delay(200); return; }
  uint32_t nowS = (uint32_t)time(nullptr);
  if (nowS < orderIssuedAt) { setValve(false, "VALVE_NOT_STARTED"); delay(200); return; }
  if (nowS >= orderExpiresAt) { orderVerified = false; setValve(false, "VALVE_EXPIRED"); delay(200); return; }
  if ((millis() - lastLinkMs) / 1000UL > (uint32_t)LINK_TIMEOUT_S) { orderVerified = false; setValve(false, "VALVE_LINK_LOST"); delay(200); return; }

  float waterCm = readWaterCm();
  if (waterCm >= TARGET_WATER_CM) { orderVerified = false; setValve(false, "VALVE_FULL"); delay(200); return; }

  setValve(true, "VALVE_OK");
  delay(200);
}
