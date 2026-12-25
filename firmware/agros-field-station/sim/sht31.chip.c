// SHT31 air temperature and humidity, I2C 0x44, single measurement 0x2400, with its checksums.
#include "wokwi-api.h"
#include <stdio.h>
#include <stdlib.h>
typedef struct { uint8_t b[6]; int i; uint32_t t, rh; } chip_t;
static uint8_t crc8(const uint8_t *d, int n) { uint8_t c = 0xFF; while (n--) { c ^= *d++; for (int i = 0; i < 8; i++) c = c & 0x80 ? (c << 1) ^ 0x31 : c << 1; } return c; }
static bool on_connect(void *u, uint32_t a, bool read) {
  chip_t *c = u; c->i = 0;
  uint16_t t = (attr_read_float(c->t) + 45) / 175 * 65535, h = attr_read_float(c->rh) / 100 * 65535;
  c->b[0] = t >> 8; c->b[1] = t; c->b[2] = crc8(c->b, 2); c->b[3] = h >> 8; c->b[4] = h; c->b[5] = crc8(c->b + 3, 2);
  return true;
}
static uint8_t on_read(void *u) { chip_t *c = u; return c->i < 6 ? c->b[c->i++] : 0xFF; }
static bool on_write(void *u, uint8_t d) { return true; }
void chip_init(void) {
  chip_t *c = calloc(1, sizeof(chip_t)); c->t = attr_init_float("temp", 24); c->rh = attr_init_float("rh", 78);
  const i2c_config_t cfg = {.user_data = c, .address = 0x44, .scl = pin_init("SCL", INPUT_PULLUP), .sda = pin_init("SDA", INPUT_PULLUP), .connect = on_connect, .read = on_read, .write = on_write};
  i2c_init(&cfg);
}
