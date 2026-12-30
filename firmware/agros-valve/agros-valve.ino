// Agros paddy water valve controller (ESP32): a motor-driven gate that shuts itself.
// Mirrors src/engine/fieldDevices.js decideValve() (open or shut?) and gateDrive() (how to turn the motor):
//   - Drives to CLOSED at boot and after any reset.
//   - A motor gate stays where the power left it, so it shuts early when its battery runs low.
//   - Stops at the end switches, when the motor pushes too hard (backs off, 3 tries, then shuts and calls for a person), when a
//     switch wire is cut, and when the travel takes too long. Without CURRENT_LIMIT_MA it never turns the motor.
//   - Opens ONLY on an HMAC-SHA256 signed order with an explicit time window (<= MAX_VALVE_MINUTES).
//   - Closes by itself when the time limit, target standing water level, or lost link timeout is reached.
//   - Closes when the water sensor gives no believable echo: it never fills blind.
//   - Physical manual handle switch always overrides software orders.
// Two signed lines arrive on the serial port (from a radio or a gateway cable), under one rising, saved counter:
//   V:<counter>:<from>:<until>:<hmac>   an order to open (unix seconds)
//   T:<counter>:<now>:<hmac>            the time, about once a minute: sets the clock and shows the link is alive
//
// Status, 26 December 2026: reference design, compiles in Wokwi, NOT tested on hardware.
#include <Arduino.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include "config.h"

#define PIN_MOTOR_OPEN    25   // to a motor driver; never both high
#define PIN_MOTOR_CLOSE   33
#define PIN_SENSE         34   // the driver's current signal, SENSE_MV_PER_A
#define PIN_BATTERY       35   // battery through a divider, BATTERY_DIVIDER
#define PIN_AT_CLOSED     18   // end switches, normally closed to GND: HIGH = pressed, or the wire is cut
#define PIN_AT_OPEN       19
#define PIN_ALARM         32   // lamp: blinks when the gate needs a person
#define PIN_MANUAL_CLOSED 26   // LOW when physical manual handle is forced CLOSED
#define PIN_MANUAL_OPEN   27   // LOW when physical manual handle is forced OPEN
#define PIN_TRIG          13   // ultrasonic over water (same as field station)
#define PIN_ECHO          14   // through 1k/2k divider (5 V sensor echo)

Preferences prefs;
bool valveOpen = false;
bool orderVerified = false;
uint32_t orderIssuedAt = 0, orderExpiresAt = 0;
uint32_t lastLinkMs = 0;
uint32_t lastOrderNonce = 0;           // saved, so an old order cannot be sent again after a restart
uint32_t clockBase = 0, clockSetMs = 0; // from the last signed T line

static uint32_t nowUnix() { return clockBase ? clockBase + (millis() - clockSetMs) / 1000UL : 0; }

static void setValve(bool open, const char *reason) {
  if (valveOpen != open) {
    valveOpen = open;
    Serial.printf("VALVE %s (%s)\n", open ? "OPEN" : "CLOSED", reason);
  }
}

// --- the gate: mirrors gateDrive() ---
#define GATE_TRIES 3
#define GATE_LEAVE_MS 4000UL
#define START_MS 300UL       // a motor draws more for a moment as it starts
#define BACK_OFF_MS 700UL
const char *gateFault = nullptr;  // stays until a person resets the board
bool openBlocked = false;         // could not open: shut the gate and do not try again until a reset
int gateDir = 0;                  // 1 opening, -1 closing, 0 still
uint32_t moveSince = 0;
int tries = 0;

static void motor(int dir) {
  if (dir == gateDir) return;
  digitalWrite(PIN_MOTOR_OPEN, LOW); digitalWrite(PIN_MOTOR_CLOSE, LOW);
  if (gateDir && dir) delay(150);  // let it stop before turning the other way
  if (dir) digitalWrite(dir > 0 ? PIN_MOTOR_OPEN : PIN_MOTOR_CLOSE, HIGH);
  gateDir = dir; moveSince = millis();
}

static void gateSay(const char *what) {
  static const char *said = "";
  if (strcmp(said, what)) { said = what; Serial.println(what); }
}

static void gateFail(const char *why) { motor(0); gateFault = why; gateSay(why); }

/** Stuck on the way: half open is the worst place to stay, so a gate that cannot open is shut again. */
static void gateStuck(const char *why) {
  if (!valveOpen) return gateFail(why);
  motor(0); gateSay(why); openBlocked = true; tries = 0;
  setValve(false, "VALVE_GATE_STUCK");
}

static void gateStep() {
  if (gateFault || openBlocked) digitalWrite(PIN_ALARM, (millis() / 400) % 2);
  if (gateFault) return;
  if (CURRENT_LIMIT_MA <= 0) { motor(0); gateSay("GATE_NO_LIMIT_SET"); return; }
  bool atClosed = digitalRead(PIN_AT_CLOSED) == HIGH, atOpen = digitalRead(PIN_AT_OPEN) == HIGH;
  if (atClosed && atOpen) return gateFail("GATE_SWITCH_FAULT");
  if (valveOpen ? atOpen : atClosed) { motor(0); tries = 0; gateSay(valveOpen ? "GATE_IS_OPEN" : "GATE_IS_CLOSED"); return; }
  int dir = valveOpen ? 1 : -1;
  if (gateDir != dir) { motor(dir); gateSay(dir > 0 ? "GATE_OPENING" : "GATE_CLOSING"); return; }
  uint32_t ms = millis() - moveSince;
  if (ms > GATE_LEAVE_MS && (valveOpen ? atClosed : atOpen)) return gateFail("GATE_SWITCH_FAULT");
  if (ms > MAX_TRAVEL_S * 1000UL) return gateStuck("GATE_TOO_SLOW");
  if (ms < START_MS) return;
  float ma = analogReadMilliVolts(PIN_SENSE) * 1000.0f / SENSE_MV_PER_A;
  if (ma > CURRENT_LIMIT_MA) {
    if (++tries >= GATE_TRIES) return gateStuck("GATE_JAMMED");
    gateSay("GATE_BLOCKED");
    motor(-dir);                          // let go of whatever is in the way
    uint32_t t = millis();
    while (millis() - t < BACK_OFF_MS && digitalRead(dir > 0 ? PIN_AT_CLOSED : PIN_AT_OPEN) == LOW) delay(5);
    motor(0); delay(500);
  }
}

/** Low for ten readings in a row: one dip while the motor starts does not count. It stays low until a reset. */
static bool batteryLow() {
  static int n = 0; static uint32_t last = 0; static bool low = false;
  if (low || millis() - last < 200) return low;
  last = millis();
  float v = analogReadMilliVolts(PIN_BATTERY) * BATTERY_DIVIDER / 1000.0f;
  n = v < BATTERY_LOW_V ? n + 1 : 0;
  return low = n >= 10;
}

static bool verifyHmac(const String &msg, const char *sigHex) {
  if (strlen(sigHex) != 64 || strlen(DEVICE_KEY_HEX) != 64) return false; // no key, no orders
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
    if (round) mbedtls_md_update(&ctx, inner, 32); else mbedtls_md_update(&ctx, (const uint8_t *)msg.c_str(), msg.length());
    mbedtls_md_finish(&ctx, round ? out : inner); mbedtls_md_free(&ctx);
  }
  uint8_t diff = 0;
  for (int i = 0; i < 32; i++) {
    char tmp[3] = { sigHex[2 * i], sigHex[2 * i + 1], 0 };
    diff |= out[i] ^ (uint8_t)strtoul(tmp, nullptr, 16);
  }
  return diff == 0;
}

static_assert(MOUNT_CM - TARGET_WATER_CM > SENSOR_BLIND_CM, "the target water level is too near the sensor to be measured");
static float readWaterCm() {
  digitalWrite(PIN_TRIG, LOW); delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);
  unsigned long us = pulseIn(PIN_ECHO, HIGH, 30000UL);
  if (us == 0) return -1.0f;
  float distCm = us / 58.0f;
  if (distCm < SENSOR_BLIND_CM || distCm > MOUNT_CM + 5.0f) return -1.0f; // too near to measure, or beyond the soil
  return max(0.0f, (float)MOUNT_CM - distCm);
}

static bool freshNonce(uint32_t nonce) {
  if (nonce <= lastOrderNonce) return false;
  lastOrderNonce = nonce;
  prefs.putUInt("n", nonce);
  return true;
}

/** One signed line, V or T (see the top); the hmac covers everything before its own colon. */
static void handleSignedLine(const String &line) {
  int lastColon = line.lastIndexOf(':');
  if (lastColon <= 0) return;
  String payload = line.substring(0, lastColon);
  String sig = line.substring(lastColon + 1);
  sig.trim();
  bool isOrder = payload.startsWith("V:"), isTime = payload.startsWith("T:");
  if ((!isOrder && !isTime) || !verifyHmac(payload, sig.c_str())) {
    Serial.println("VALVE_BAD_SIG");
    return;
  }
  int c1 = payload.indexOf(':', 2), c2 = payload.indexOf(':', c1 + 1);
  if (c1 < 0) return;
  if (isTime) {
    uint32_t t = (uint32_t)strtoul(payload.substring(c1 + 1).c_str(), nullptr, 10);
    if (t < 1600000000UL || !freshNonce((uint32_t)strtoul(payload.substring(2, c1).c_str(), nullptr, 10))) return;
    clockBase = t; clockSetMs = millis(); lastLinkMs = millis();
    return;
  }
  if (c2 < 0) return;
  uint32_t nonce = (uint32_t)strtoul(payload.substring(2, c1).c_str(), nullptr, 10);
  uint32_t issued = (uint32_t)strtoul(payload.substring(c1 + 1, c2).c_str(), nullptr, 10);
  uint32_t expires = (uint32_t)strtoul(payload.substring(c2 + 1).c_str(), nullptr, 10);
  if (expires <= issued || !freshNonce(nonce)) return;
  orderIssuedAt = issued;
  uint32_t cap = issued + (uint32_t)MAX_VALVE_MINUTES * 60UL;
  orderExpiresAt = min(expires, cap);
  orderVerified = true;
  lastLinkMs = millis();
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_MOTOR_OPEN, OUTPUT); digitalWrite(PIN_MOTOR_OPEN, LOW);
  pinMode(PIN_MOTOR_CLOSE, OUTPUT); digitalWrite(PIN_MOTOR_CLOSE, LOW);
  pinMode(PIN_ALARM, OUTPUT); digitalWrite(PIN_ALARM, LOW);
  pinMode(PIN_AT_CLOSED, INPUT_PULLUP); pinMode(PIN_AT_OPEN, INPUT_PULLUP);
  Serial.setTimeout(50); // a half-sent line must not hold up the motor's checks
  prefs.begin("agros-valve", false);
  lastOrderNonce = prefs.getUInt("n", 0);
  pinMode(PIN_MANUAL_CLOSED, INPUT_PULLUP);
  pinMode(PIN_MANUAL_OPEN, INPUT_PULLUP);
  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
}

/** Open or shut: mirrors decideValve(). Runs five times a second; the gate itself is watched all the time. */
static void decide() {
  if (batteryLow()) return setValve(false, "VALVE_BATTERY_LOW");
  if (openBlocked) return setValve(false, "VALVE_GATE_STUCK");
  if (digitalRead(PIN_MANUAL_CLOSED) == LOW) return setValve(false, "VALVE_MANUAL_CLOSED");
  if (digitalRead(PIN_MANUAL_OPEN) == LOW) return setValve(true, "VALVE_MANUAL_OPEN");
  if (!orderVerified) return setValve(false, "VALVE_NO_ORDER");
  uint32_t nowS = nowUnix();
  if (!nowS) return setValve(false, "VALVE_NO_CLOCK");
  if (nowS < orderIssuedAt) return setValve(false, "VALVE_NOT_STARTED");
  if (nowS >= orderExpiresAt) { orderVerified = false; return setValve(false, "VALVE_EXPIRED"); }
  if ((millis() - lastLinkMs) / 1000UL > (uint32_t)LINK_TIMEOUT_S) { orderVerified = false; return setValve(false, "VALVE_LINK_LOST"); }
  float waterCm = readWaterCm();
  if (waterCm < 0) return setValve(false, "VALVE_NO_WATER_READING");
  if (waterCm >= TARGET_WATER_CM) { orderVerified = false; return setValve(false, "VALVE_FULL"); }
  setValve(true, "VALVE_OK");
}

void loop() {
  static uint32_t last = 0;
  if (Serial.available()) handleSignedLine(Serial.readStringUntil('\n'));
  if (millis() - last >= 200) { last = millis(); decide(); }
  gateStep();
  delay(5);
}
