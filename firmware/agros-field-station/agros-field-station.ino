// Agros field station: one ESP32 on a mast in the field. Every 15 minutes it wakes, measures soil (10 and 30 cm), standing
// water and weather, writes two signed messages to its own flash, and sends what is waiting by LoRa to the gateway
// (firmware/agros-gateway), which passes them on to /api/sensors unchanged. Nothing is thrown away until the server has
// signed that it holds the message, so a day without a network loses no data.
//
// The message format and every check are in src/engine/sensors.js. Two messages, because one LoRa packet holds 255 bytes.
// Simulated in Wokwi (sim/); not yet built or tested on hardware: run it a week beside a reference and calibrate it first.
#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <sys/time.h>
#include "driver/rtc_io.h"
#include "mbedtls/md.h"
#include "config.h"
#if !SIMULATION
#include <LoRa.h>
#endif

#define PIN_DS18B20 4    // soil temperature at 30 cm
#define PIN_NSS 5        // LoRa chip select; in the simulator a switch: is the gateway in reach?
#define PIN_TRIG 13
#define PIN_ECHO 14      // through 1k/2k: the sensor answers at 5 V
#define PIN_RS_RX 16
#define PIN_RS_TX 17
#define PIN_RS_DE 25
#define PIN_WIND 26
#define PIN_RAIN 27
#define PIN_POWER 32     // HIGH turns on the sensors that draw much (soil probes, ultrasonic, leaf plate)
#define PIN_SOIL2 33     // capacitive probe at 30 cm
#define PIN_BAT 35       // 100k/100k divider
#define PIN_VANE 36      // AS5600 analogue output, 0..3.3 V = 0..360 degrees
#define PIN_LEAF 39
#define SHT31 0x44
#define BH1750 0x23
#define RTC_CHIP 0x68    // DS3231, kept in UTC

RTC_DATA_ATTR volatile uint32_t rainTips = 0;   // survives deep sleep
RTC_DATA_ATTR int64_t nextDue = 0;       // when the next measurement is due; a bucket tip must not move it
Preferences prefs;
volatile uint32_t windPulses = 0; volatile uint32_t lastPulse = 0;
void IRAM_ATTR onWind() { uint32_t t = millis(); if (t - lastPulse > 8) { windPulses++; lastPulse = t; } }
void IRAM_ATTR onRain() { static uint32_t last = 0; uint32_t t = millis(); if (t - last > 150) { rainTips = rainTips + 1; last = t; } }   // tips while awake

// ---- signature ---------------------------------------------------------------------------------------------------
static int hexval(char c) { return c <= '9' ? c - '0' : (c | 0x20) - 'a' + 10; }
static void hmac(const String &text, uint8_t mac[32]) {
  uint8_t key[32];
  for (int i = 0; i < 32; i++) key[i] = (hexval(DEVICE_KEY_HEX[2 * i]) << 4) | hexval(DEVICE_KEY_HEX[2 * i + 1]);
  // HMAC-SHA256 written over the plain hash: newer ESP32 cores no longer carry mbedtls_md_hmac_*
  uint8_t pad[64], inner[32];
  const mbedtls_md_info_t *sha = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  for (int round = 0; round < 2; round++) {
    for (int i = 0; i < 64; i++) pad[i] = (i < 32 ? key[i] : 0) ^ (round ? 0x5c : 0x36);
    mbedtls_md_context_t ctx;
    mbedtls_md_init(&ctx); mbedtls_md_setup(&ctx, sha, 0); mbedtls_md_starts(&ctx); mbedtls_md_update(&ctx, pad, 64);
    if (round) mbedtls_md_update(&ctx, inner, 32); else mbedtls_md_update(&ctx, (const uint8_t *)text.c_str(), text.length());
    mbedtls_md_finish(&ctx, round ? mac : inner); mbedtls_md_free(&ctx);
  }
  memset(pad, 0, sizeof pad);
  memset(key, 0, sizeof key);
}
static String hex(const uint8_t *b, int n) { String s; char t[3]; for (int i = 0; i < n; i++) { sprintf(t, "%02x", b[i]); s += t; } return s; }

// ---- sensors -----------------------------------------------------------------------------------------------------
static float median5(int pin, bool milli) {
  int v[5];
  for (int i = 0; i < 5; i++) { v[i] = milli ? analogReadMilliVolts(pin) : analogRead(pin); delay(8); }
  for (int i = 0; i < 4; i++) for (int j = i + 1; j < 5; j++) if (v[j] < v[i]) { int t = v[i]; v[i] = v[j]; v[j] = t; }
  return v[2];
}
static uint8_t crc8(const uint8_t *d, int n) { uint8_t c = 0xFF; while (n--) { c ^= *d++; for (int i = 0; i < 8; i++) c = c & 0x80 ? (c << 1) ^ 0x31 : c << 1; } return c; }
static bool readAir(float &t, float &rh) {
  Wire.beginTransmission(SHT31); Wire.write(0x24); Wire.write(0x00);
  if (Wire.endTransmission()) return false;
  delay(20);
  uint8_t b[6];
  if (Wire.requestFrom(SHT31, 6) != 6) return false;
  for (auto &x : b) x = Wire.read();
  if (crc8(b, 2) != b[2] || crc8(b + 3, 2) != b[5]) return false;
  t = -45 + 175.0f * ((b[0] << 8) | b[1]) / 65535; rh = 100.0f * ((b[3] << 8) | b[4]) / 65535;
  return true;
}
static float readLux() {   // the measuring time is shortened to 31/69, so the noon sun (over 100,000 lux) still fits
  auto cmd = [](uint8_t c) { Wire.beginTransmission(BH1750); Wire.write(c); return Wire.endTransmission() == 0; };
  if (!cmd(0x01)) return NAN;
  cmd(0x40 | (31 >> 5)); cmd(0x60 | (31 & 31)); cmd(0x20);
  delay(100);
  if (Wire.requestFrom(BH1750, 2) != 2) return NAN;
  uint16_t raw = Wire.read() << 8; raw |= Wire.read();
  return raw / 1.2f * 69 / 31;
}
static uint16_t crc16(const uint8_t *d, int n) { uint16_t c = 0xFFFF; while (n--) { c ^= *d++; for (int i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return c; }
static bool readProbe(float &vwc, float &t, float &ec, float &ph) {   // Modbus RTU, function 3, registers 0..3
  uint8_t q[8] = {PROBE_ADDR, 3, 0, 0, 0, 4}, a[13];
  uint16_t c = crc16(q, 6); q[6] = c & 255; q[7] = c >> 8;
  for (int tries = 0; tries < 3; tries++) {
    while (Serial2.available()) Serial2.read();
    digitalWrite(PIN_RS_DE, HIGH); Serial2.write(q, 8); Serial2.flush(); digitalWrite(PIN_RS_DE, LOW);
    Serial2.setTimeout(600);
    if (Serial2.readBytes(a, 13) == 13 && a[0] == PROBE_ADDR && a[1] == 3 && a[2] == 8 && crc16(a, 11) == (a[11] | (a[12] << 8))) {
      vwc = ((a[3] << 8) | a[4]) / 10.0f; t = (int16_t)((a[5] << 8) | a[6]) / 10.0f;
      ec = ((a[7] << 8) | a[8]) / 1000.0f; ph = ((a[9] << 8) | a[10]) / 10.0f;   // microsiemens per cm to dS/m
      return true;
    }
    delay(200);
  }
  return false;
}
static float readDistance() {
  float d[5];
  for (int i = 0; i < 5; i++) {
    digitalWrite(PIN_TRIG, LOW); delayMicroseconds(4); digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(20); digitalWrite(PIN_TRIG, LOW);
    unsigned long us = pulseIn(PIN_ECHO, HIGH, 30000);
    d[i] = us ? us / 58.0f : 1e6; delay(60);
  }
  for (int i = 0; i < 4; i++) for (int j = i + 1; j < 5; j++) if (d[j] < d[i]) { float t = d[i]; d[i] = d[j]; d[j] = t; }
  return d[2] > 1000 ? NAN : d[2];
}
static void readWind(float &mean, float &gust) {   // the mean over WIND_S seconds and the fastest 3 seconds of them
  const float perPulse = 2 * PI * CUP_RADIUS_M * CUP_FACTOR / CUP_PULSES;
  uint32_t at[WIND_S + 1]; float best = 0;
  windPulses = 0; attachInterrupt(PIN_WIND, onWind, FALLING); at[0] = 0;
  for (int s = 1; s <= WIND_S; s++) { delay(1000); at[s] = windPulses; if (s >= 3) best = max(best, (at[s] - at[s - 3]) / 3.0f); }
  detachInterrupt(PIN_WIND);
  mean = at[WIND_S] * perPulse / WIND_S; gust = max(best * perPulse, mean);
}

// ---- clock -------------------------------------------------------------------------------------------------------
static int bcd(int v) { return (v >> 4) * 10 + (v & 15); }
static uint8_t toBcd(int v) { return (v / 10) << 4 | v % 10; }
static time_t readClock() {   // 0 when the clock is missing or was never set
  Wire.beginTransmission(RTC_CHIP); Wire.write(0);
  if (Wire.endTransmission() || Wire.requestFrom(RTC_CHIP, 7) != 7) return 0;
  int b[7]; for (auto &x : b) x = Wire.read();
  struct tm d = {}; d.tm_sec = bcd(b[0] & 0x7F); d.tm_min = bcd(b[1]); d.tm_hour = bcd(b[2] & 0x3F);
  d.tm_mday = bcd(b[4]); d.tm_mon = bcd(b[5] & 0x1F) - 1; d.tm_year = 100 + bcd(b[6]);
  if ((b[0] & 0x80) || d.tm_year < 126) return 0;
  setenv("TZ", "UTC0", 1); tzset();
  return mktime(&d);
}
static void setClock(time_t t) {
  struct tm d; gmtime_r(&t, &d);
  uint8_t b[8] = {0, toBcd(d.tm_sec), toBcd(d.tm_min), toBcd(d.tm_hour), (uint8_t)(d.tm_wday + 1), toBcd(d.tm_mday), toBcd(d.tm_mon + 1), toBcd(d.tm_year - 100)};
  Wire.beginTransmission(RTC_CHIP); Wire.write(b, 8); Wire.endTransmission();
}
static int64_t nowS() { struct timeval tv; gettimeofday(&tv, nullptr); return tv.tv_sec; }

// ---- messages waiting in flash: /m<n>, from `head` to `next` - 1 ---------------------------------------------------
#define KEEP 1344        // a week without a gateway; then the oldest goes
#define SEND_MAX 12      // messages sent at one wake
static String path(uint32_t n) { return "/m" + String(n); }
static void queueMessage(const String &readings, time_t t) {
  uint32_t n = prefs.getUInt("next", 1), head = prefs.getUInt("head", 1);
  String body = String("{\"d\":\"") + DEVICE_ID + "\",\"n\":" + n + ",\"t\":" + (uint32_t)t + ",\"r\":{" + readings + "}}";
  File f = LittleFS.open(path(n), "w"); f.print(body); f.close();
  prefs.putUInt("next", n + 1);
  if (n - head >= KEEP) { LittleFS.remove(path(head)); prefs.putUInt("head", head + 1); }
}
// Sends one message and waits for the server's own signature over "ack:<n>" (passed back by the gateway).
static bool sendMessage(const String &body, uint32_t n) {
  uint8_t mac[32], want[32]; hmac(body, mac); hmac("ack:" + String(n), want);
#if SIMULATION
  Serial.printf("LORA %u bytes %s %s\n", body.length() + 32, hex(mac, 32).c_str(), body.c_str());
  return digitalRead(PIN_NSS) == LOW;
#else
  if (body.length() + 32 > 255) { Serial.println("message too long"); return true; }
  LoRa.beginPacket(); LoRa.write((const uint8_t *)body.c_str(), body.length()); LoRa.write(mac, 32); LoRa.endPacket();
  String expect = "A" + String(n) + ":" + hex(want, 8);
  for (uint32_t t0 = millis(); millis() - t0 < 6000;) {
    if (LoRa.parsePacket()) { String got; while (LoRa.available()) got += (char)LoRa.read(); if (got == expect) return true; }
    delay(5);
  }
  return false;
#endif
}
static void sendWaiting() {
  uint32_t head = prefs.getUInt("head", 1), next = prefs.getUInt("next", 1);
#if !SIMULATION
  LoRa.setPins(PIN_NSS, -1, -1);   // reset is tied to EN, the interrupt pin is not used
  if (!LoRa.begin(LORA_HZ)) { Serial.println("radio not found"); return; }
  LoRa.setSpreadingFactor(LORA_SF); LoRa.setTxPower(LORA_DBM); LoRa.enableCrc(); LoRa.setSyncWord(0xA6);
#endif
  for (int k = 0; k < SEND_MAX && head < next; k++) {
    File f = LittleFS.open(path(head), "r");
    String body = f ? f.readString() : ""; if (f) f.close();
    if (body.length() && !sendMessage(body, head)) break;   // no answer: keep it, try at the next wake
    LittleFS.remove(path(head)); prefs.putUInt("head", ++head);
  }
  Serial.printf("WAITING %u\n", next - head);
#if !SIMULATION
  LoRa.sleep();
#endif
}

// Wokwi's ESP32 hangs in deep sleep and restarts from zero (seen 26 Dec 2026 with a five-line sketch), so the simulation
// waits here and starts the next round itself. Deep sleep has to be checked on a real board.
static esp_sleep_wakeup_cause_t simCause = ESP_SLEEP_WAKEUP_UNDEFINED;
static esp_sleep_wakeup_cause_t wakeCause() { return SIMULATION ? simCause : esp_sleep_get_wakeup_cause(); }
static void sleepUntilDue(bool rainWake = true) {
  int64_t left = nextDue - nowS();
  if (left < 1 || left > INTERVAL_S) left = left < 1 ? 1 : INTERVAL_S;
  digitalWrite(PIN_POWER, LOW); detachInterrupt(PIN_RAIN);
  Serial.printf("SLEEP %ld s\n", (long)left);
#if SIMULATION
  uint32_t t0 = millis(); simCause = ESP_SLEEP_WAKEUP_TIMER;
  while (millis() - t0 < left * 1000) { if (rainWake && digitalRead(PIN_RAIN) == LOW) { simCause = ESP_SLEEP_WAKEUP_EXT0; break; } delay(5); }
#else
  if (rainWake) { rtc_gpio_pullup_en(GPIO_NUM_27); rtc_gpio_pulldown_dis(GPIO_NUM_27); esp_sleep_enable_ext0_wakeup(GPIO_NUM_27, 0); }
  esp_sleep_enable_timer_wakeup((uint64_t)left * 1000000ULL);
  Serial.flush();
  esp_deep_sleep_start();
#endif
}

static void round_() {   // one wake: count a bucket tip, or measure, keep and send
  Serial.printf("WAKE cause %d, tips %u, due in %ld s\n", (int)wakeCause(), (unsigned)rainTips, (long)(nextDue - nowS()));
  rtc_gpio_deinit(GPIO_NUM_27);
  pinMode(PIN_RAIN, INPUT_PULLUP);
  if (wakeCause() == ESP_SLEEP_WAKEUP_EXT0) {   // one tip of the bucket: count it and sleep the rest
    rainTips = rainTips + 1;
    uint32_t t0 = millis(); delay(40);
    while (digitalRead(PIN_RAIN) == LOW && millis() - t0 < 2000) delay(5);
    bool stuck = digitalRead(PIN_RAIN) == LOW;                   // a bucket held on the magnet must not drain the battery
    if (nextDue > nowS()) { sleepUntilDue(!stuck); return; }
  }
  attachInterrupt(PIN_RAIN, onRain, FALLING);
  pinMode(PIN_POWER, OUTPUT); digitalWrite(PIN_POWER, HIGH);
  pinMode(PIN_WIND, INPUT_PULLUP); pinMode(PIN_TRIG, OUTPUT); pinMode(PIN_ECHO, INPUT);
  pinMode(PIN_RS_DE, OUTPUT); digitalWrite(PIN_RS_DE, LOW);
#if SIMULATION
  pinMode(PIN_NSS, INPUT_PULLUP);
#endif
  analogReadResolution(12);
  Wire.begin(21, 22);
  Serial2.begin(PROBE_BAUD, SERIAL_8N1, PIN_RS_RX, PIN_RS_TX);
  if (!LittleFS.begin(true)) Serial.println("flash not ready");
  prefs.begin("station", false);

  if (wakeCause() == ESP_SLEEP_WAKEUP_UNDEFINED && !SIMULATION) {   // just switched on: "T<unix time>" sets the clock
    Serial.println("send T<unix seconds> within 5 s to set the clock"); Serial.setTimeout(5000);
    String s = Serial.readStringUntil('\n'); if (s.startsWith("T")) setClock((time_t)s.substring(1).toInt());
  }
  time_t t = readClock();
  if (t) { struct timeval tv = {t, 0}; settimeofday(&tv, nullptr); }
  nextDue = nowS() + INTERVAL_S;
  if (!t) { Serial.println("clock not set: nothing is recorded"); prefs.end(); sleepUntilDue(); return; }

  if (!prefs.isKey("next")) {   // new or erased flash: minutes since 2026 are above any counter used before (8 messages an hour)
    uint32_t first = (t - 1767225600) / 60; prefs.putUInt("next", first); prefs.putUInt("head", first);
  }

  String soil, air;
  auto add = [](String &s, const char *k, float v, int dp) { if (isnan(v)) return; if (s.length()) s += ","; s += "\""; s += k; s += "\":"; s += dp ? String(v, dp) : String(lroundf(v)); };
  float mean, gust; readWind(mean, gust);             // the soil probe warms up meanwhile
  if (WIND_S * 1000 < PROBE_WARM_MS) delay(PROBE_WARM_MS - WIND_S * 1000);
  float vwc, st, ec, ph;
  if (readProbe(vwc, st, ec, ph)) { add(soil, "vwc", vwc, 1); add(soil, "soil_t", st, 1); add(soil, "ec", ec, 2); add(soil, "ph", ph, 1); }
  else Serial.println("soil probe did not answer");
  add(soil, "vwc2_raw", median5(PIN_SOIL2, false), 0);
  { OneWire ow(PIN_DS18B20); DallasTemperature ds(&ow); ds.begin(); ds.requestTemperatures(); float x = ds.getTempCByIndex(0); add(soil, "soil_t2", x == DEVICE_DISCONNECTED_C ? NAN : x, 1); }
  add(soil, "dist_cm", readDistance(), 1);
  add(soil, "bat", median5(PIN_BAT, true) * 2 / 1000, 2);
  float at, rh;
  if (readAir(at, rh)) { add(air, "air_t", at, 1); add(air, "rh", rh, 0); } else Serial.println("air sensor did not answer");
  add(air, "lux", readLux(), 0);
  noInterrupts(); uint32_t tips = rainTips; rainTips = 0; interrupts();
  add(air, "tips", tips, 0);
  add(air, "wind", mean, 1); add(air, "gust", gust, 1);
  if (mean > 0.3) add(air, "wdir", fmod(median5(PIN_VANE, true) * 360 / 3300 - VANE_NORTH_DEG + 720, 360), 0);   // a still vane says nothing
  add(air, "leaf", constrain(100 - median5(PIN_LEAF, false) * 100 / 4095, 0, 100), 0);
  digitalWrite(PIN_POWER, LOW);

  queueMessage(soil, t); queueMessage(air, t);
  sendWaiting();
  prefs.end();
  sleepUntilDue();
}
void setup() { Serial.begin(115200); round_(); }
void loop() { round_(); }   // reached only in the simulation: on a board deep sleep starts setup() again
