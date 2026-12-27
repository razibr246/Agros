// Agros gateway: an ESP32 with a LoRa radio on the wall of an office or house. It hears the field stations
// (firmware/agros-field-station), passes each message on to /api/sensors exactly as it was signed, and radios the
// server's signed receipt back. It holds no station's key, so it can neither change a message nor make up a receipt.
// Without internet it stays silent: the stations keep their own messages (up to a week) and send them again.
//
// Radio frame up:   <the message's JSON text><32 bytes HMAC-SHA256>
// Radio frame down: "A<n>:<16 hex characters>", the `ack` of the server's answer
// Compiles in Wokwi (26 Dec 2026); not tested on hardware.
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <SPI.h>
#include <LoRa.h>
#include <time.h>
#include "config.h"
#if HAS_SCREEN
#include <U8g2lib.h>
U8G2_SSD1309_128X64_NONAME0_F_HW_I2C screen(U8G2_R0, U8X8_PIN_NONE);   // SDA 21, SCL 22
#endif

#define PIN_NSS 5       // radio: SCK 18, MISO 19, MOSI 23
#define PIN_RADIO_RST 14
#define PIN_LIGHT 4     // WS2812 ring
#if HAS_BATTERY
#define PIN_ADAPTER 34  // the 5 V adapter through a 100k/100k divider: low while running on the backup cell
#endif

WiFiClientSecure tls;
HTTPClient http;
uint32_t passed = 0, refused = 0, lastHeard = 0;
int lastRssi = 0;
String lastStation = "-";
bool online = false;

static bool onAdapter() {
#if HAS_BATTERY
  return analogReadMilliVolts(PIN_ADAPTER) > 1500;
#else
  return true; // no-cell build: powered by an external certified 5 V adapter / mini-UPS
#endif
}
static void light(uint8_t r, uint8_t g, uint8_t b) { neopixelWrite(PIN_LIGHT, r, g, b); }   // the ring's first lamp; the rest follow it
static void showState() {   // green: working; amber: on the backup cell; red: no internet
  if (!online) light(40, 0, 0); else if (!onAdapter()) light(40, 20, 0); else light(0, 30, 0);
#if HAS_SCREEN
  char line[32];
  screen.clearBuffer();
  screen.setFont(u8g2_font_helvB12_tr); screen.drawStr(0, 14, "Agros");
  screen.setFont(u8g2_font_helvR08_tr);
  screen.drawStr(64, 14, online ? (onAdapter() ? "online" : "on battery") : "no internet");
  snprintf(line, sizeof line, "passed on: %u", (unsigned)passed); screen.drawStr(0, 32, line);
  snprintf(line, sizeof line, "last: %s", lastStation.c_str()); screen.drawStr(0, 46, line);
  if (lastHeard) snprintf(line, sizeof line, "%lu min ago, %d dBm", (millis() - lastHeard) / 60000UL, lastRssi); else snprintf(line, sizeof line, "nothing heard yet");
  screen.drawStr(0, 60, line);
  screen.sendBuffer();
#endif
}

static void keepOnline() {   // reconnects without blocking, and waits for the clock: TLS needs the date
  static uint32_t lastTry = 0;
  bool up = WiFi.status() == WL_CONNECTED;
  if (!up && (!lastTry || millis() - lastTry > 20000)) { lastTry = millis(); WiFi.disconnect(); WiFi.begin(WIFI_SSID, WIFI_PASS); configTime(0, 0, "pool.ntp.org", "time.google.com"); }
  online = up && time(nullptr) > 1767225600;
}

/** The value of a top-level "key":... in the message or the answer: a string without its quotes, or a number. */
static String field(const String &json, const char *key) {
  int a = json.indexOf(String("\"") + key + "\":"); if (a < 0) return "";
  a += strlen(key) + 3; while (json[a] == ' ') a++;
  bool quoted = json[a] == '"'; if (quoted) a++;
  int b = a; while (b < (int)json.length() && (quoted ? json[b] != '"' : isDigit(json[b]))) b++;
  return json.substring(a, b);
}

static void passOn(const String &body, const char *sig, const String &device, const String &n) {
  http.setReuse(true); http.setConnectTimeout(4000); http.setTimeout(4000);
  if (!http.begin(tls, API_URL)) return;
  http.addHeader("Content-Type", "text/plain");
  http.addHeader("X-Agros-Device", device);
  http.addHeader("X-Agros-Sig", sig);
  int code = http.POST(body);
  String ack = code > 0 ? field(http.getString(), "ack") : "";
  http.end();
  Serial.printf("%s n=%s -> %d %s\n", device.c_str(), n.c_str(), code, ack.length() ? "receipt" : "no receipt");
  if (ack.length() != 16) { refused++; return; }     // no receipt: the station keeps the message and tries again
  passed++;
  LoRa.beginPacket(); LoRa.print("A" + n + ":" + ack); LoRa.endPacket();
}

static void hear() {
  int size = LoRa.parsePacket();
  if (size <= 34) { while (LoRa.available()) LoRa.read(); return; }
  uint8_t b[256]; int len = 0;
  while (LoRa.available() && len < 255) b[len++] = LoRa.read();
  String body; body.reserve(len);
  for (int i = 0; i < len - 32; i++) body += (char)b[i];
  if (!body.startsWith("{\"d\":\"") || !body.endsWith("}")) return;     // another radio's packet
  char sig[65]; for (int i = 0; i < 32; i++) sprintf(sig + 2 * i, "%02x", b[len - 32 + i]);
  String device = field(body, "d"), n = field(body, "n");
  if (device.length() < 3 || device.length() > 32 || !n.length()) return;
  for (char c : device) if (!isalnum(c) && c != '-' && c != '_') return;  // it goes into a header
  lastStation = device; lastHeard = millis(); lastRssi = LoRa.packetRssi();
  if (online) passOn(body, sig, device, n);
  showState();
}

void setup() {
  Serial.begin(115200);
#if HAS_SCREEN
  screen.begin();
#endif
  tls.setCACert(ROOT_CA);
  WiFi.mode(WIFI_STA); WiFi.setAutoReconnect(true);
  LoRa.setPins(PIN_NSS, PIN_RADIO_RST, -1);
  while (!LoRa.begin(LORA_HZ)) { Serial.println("radio not found"); light(40, 0, 40); delay(5000); }
  LoRa.setSpreadingFactor(LORA_SF); LoRa.setTxPower(LORA_DBM); LoRa.enableCrc(); LoRa.setSyncWord(0xA6);
}

void loop() {
  static uint32_t last = 0;
  hear();
  if (millis() - last > 2000) { last = millis(); keepOnline(); showState(); }
}
