// Agros field node: an ESP32 that measures one point of a field (soil moisture and temperature, air temperature and
// humidity, rain, standing water, salinity, battery), signs each message with HMAC-SHA256 under its own key, posts it
// to /api/sensors, and sleeps. The message format and every check the server and the app apply are in
// src/engine/sensors.js. Arduino core for ESP32; libraries: OneWire, DallasTemperature, Adafruit BME280.
//
// Not yet tested on hardware by this project: build it, run it next to a reference (a hand moisture meter, the
// nearest BMD station) for a week, and calibrate the soil probe in the field's own soil before trusting it.
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <Wire.h>
#include <time.h>
#include <sys/time.h>
#include "driver/rtc_io.h"
#include "mbedtls/md.h"
#include "config.h"
#if HAS_DS18B20
#include <OneWire.h>
#include <DallasTemperature.h>
#endif
#if HAS_BME280
#include <Adafruit_BME280.h>
#endif

#define PIN_SOIL 34
#define PIN_DS18B20 4
#define PIN_RAIN 27
#define PIN_TRIG 13
#define PIN_ECHO 14
#define PIN_EC 32
#define PIN_BAT 35   // battery through a 100k/100k divider

RTC_DATA_ATTR uint32_t rainTips = 0;   // survives deep sleep; cleared after a message is accepted
Preferences prefs;

static int hexval(char c) { return c <= '9' ? c - '0' : (c | 0x20) - 'a' + 10; }

static void hmacHex(const String &body, char out[65]) {
  uint8_t key[32];
  for (int i = 0; i < 32; i++) key[i] = (hexval(DEVICE_KEY_HEX[2 * i]) << 4) | hexval(DEVICE_KEY_HEX[2 * i + 1]);
  uint8_t mac[32];
  // HMAC-SHA256 written over the plain hash: newer ESP32 cores no longer carry mbedtls_md_hmac_*
  uint8_t pad[64], inner[32];
  const mbedtls_md_info_t *sha = mbedtls_md_info_from_type(MBEDTLS_MD_SHA256);
  for (int round = 0; round < 2; round++) {
    for (int i = 0; i < 64; i++) pad[i] = (i < 32 ? key[i] : 0) ^ (round ? 0x5c : 0x36);
    mbedtls_md_context_t ctx;
    mbedtls_md_init(&ctx); mbedtls_md_setup(&ctx, sha, 0); mbedtls_md_starts(&ctx); mbedtls_md_update(&ctx, pad, 64);
    if (round) mbedtls_md_update(&ctx, inner, 32); else mbedtls_md_update(&ctx, (const uint8_t *)body.c_str(), body.length());
    mbedtls_md_finish(&ctx, round ? mac : inner); mbedtls_md_free(&ctx);
  }
  memset(pad, 0, sizeof pad);
  memset(key, 0, sizeof key);
  for (int i = 0; i < 32; i++) sprintf(out + 2 * i, "%02x", mac[i]);
  out[64] = 0;
}

static int median5Analog(int pin) {   // five readings, the middle one: one noisy ADC sample does not decide
  int v[5];
  for (int i = 0; i < 5; i++) { v[i] = analogRead(pin); delay(10); }
  for (int i = 0; i < 4; i++) for (int j = i + 1; j < 5; j++) if (v[j] < v[i]) { int t = v[i]; v[i] = v[j]; v[j] = t; }
  return v[2];
}

#if HAS_ULTRASONIC
static float distanceCm() {   // JSN-SR04T; the median of five pings
  float d[5];
  for (int i = 0; i < 5; i++) {
    digitalWrite(PIN_TRIG, LOW); delayMicroseconds(4);
    digitalWrite(PIN_TRIG, HIGH); delayMicroseconds(20); digitalWrite(PIN_TRIG, LOW);
    unsigned long us = pulseIn(PIN_ECHO, HIGH, 30000);
    d[i] = us ? us / 58.0f : NAN; delay(60);
  }
  for (int i = 0; i < 4; i++) for (int j = i + 1; j < 5; j++) if (d[j] < d[i]) { float t = d[i]; d[i] = d[j]; d[j] = t; }
  return d[2];
}
#endif

RTC_DATA_ATTR int64_t nextDue = 0;   // when the next message is due, on the clock that runs on in deep sleep
static int64_t nowS() { struct timeval tv; gettimeofday(&tv, nullptr); return tv.tv_sec; }
static void sleepNow(bool rainWake = true) {
  int64_t left = nextDue - nowS();
  if (left < 1 || left > INTERVAL_S) left = left < 1 ? 1 : INTERVAL_S;
#if HAS_RAIN_GAUGE
  if (rainWake) {                      // a bucket tip wakes the node to count it; the pull-up has to stay on in sleep
    rtc_gpio_pullup_en((gpio_num_t)PIN_RAIN); rtc_gpio_pulldown_dis((gpio_num_t)PIN_RAIN);
    esp_sleep_enable_ext0_wakeup((gpio_num_t)PIN_RAIN, 0);
  }
#endif
  esp_sleep_enable_timer_wakeup((uint64_t)left * 1000000ULL);
  esp_deep_sleep_start();
}

void setup() {
#if HAS_RAIN_GAUGE
  rtc_gpio_deinit((gpio_num_t)PIN_RAIN);
  pinMode(PIN_RAIN, INPUT_PULLUP);
  if (esp_sleep_get_wakeup_cause() == ESP_SLEEP_WAKEUP_EXT0) {
    rainTips++;
    delay(150);                      // let the reed switch settle, then sleep the rest of the interval
    for (int i = 0; i < 200 && digitalRead(PIN_RAIN) == LOW; i++) delay(10);
    if (nextDue > nowS()) sleepNow(digitalRead(PIN_RAIN) == HIGH);   // a bucket held on the magnet must not drain the battery
  }
#endif
  nextDue = nowS() + INTERVAL_S;   // a tip must not move this: in steady rain the node would never send
  analogReadResolution(12);
  prefs.begin("agros", false);
  uint32_t n = prefs.getUInt("n", 0) + 1;   // message counter, kept across power loss: the server refuses one that does not rise

  String r = "{";
  auto add = [&](const char *k, float v, int dp) { if (isnan(v)) return; if (r.length() > 1) r += ","; r += "\""; r += k; r += "\":"; r += String(v, dp); };
#if HAS_SOIL_PROBE
  add("vwc_raw", median5Analog(PIN_SOIL), 0);
#endif
#if HAS_DS18B20
  { OneWire ow(PIN_DS18B20); DallasTemperature ds(&ow); ds.begin(); ds.requestTemperatures(); float t = ds.getTempCByIndex(0);
    add("soil_t", t == DEVICE_DISCONNECTED_C ? NAN : t, 1); }
#endif
#if HAS_BME280
  { Adafruit_BME280 bme; if (bme.begin(0x76) || bme.begin(0x77)) { add("air_t", bme.readTemperature(), 1); add("rh", bme.readHumidity(), 0); } }
#endif
#if HAS_RAIN_GAUGE
  add("tips", rainTips, 0);
#endif
#if HAS_ULTRASONIC
  pinMode(PIN_TRIG, OUTPUT); pinMode(PIN_ECHO, INPUT);
  add("dist_cm", distanceCm(), 1);
#endif
#if HAS_EC_PROBE
  add("ec", median5Analog(PIN_EC) * 0.0, 2);   // replace 0.0 with this probe's calibration factor (README)
#endif
  add("bat", median5Analog(PIN_BAT) * 2.0f * 3.3f / 4095.0f, 2);
  r += "}";

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  for (int i = 0; i < 40 && WiFi.status() != WL_CONNECTED; i++) delay(250);
  if (WiFi.status() != WL_CONNECTED) sleepNow();   // try again next interval; tips keep counting

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  time_t now = 0;
  for (int i = 0; i < 40 && (now = time(nullptr)) < 1600000000; i++) delay(250);
  if (now < 1600000000) sleepNow();
  nextDue = now + INTERVAL_S;        // the clock may just have been set

  String body = String("{\"d\":\"") + DEVICE_ID + "\",\"n\":" + n + ",\"t\":" + (uint32_t)now + ",\"r\":" + r + "}";
  char sig[65];
  hmacHex(body, sig);

  WiFiClientSecure tls;
  tls.setCACert(ROOT_CA);
  HTTPClient http;
  http.begin(tls, API_URL);
  http.addHeader("Content-Type", "text/plain");
  http.addHeader("X-Agros-Device", DEVICE_ID);
  http.addHeader("X-Agros-Sig", sig);
  int code = http.POST(body);
  http.end();
  WiFi.disconnect(true);

  if (code == 200) { prefs.putUInt("n", n); rainTips = 0; }
  else if (code == 409) prefs.putUInt("n", n);       // the server has seen this counter: move past it
  prefs.end();
  sleepNow();
}

void loop() {}
