// BH1750 light sensor, I2C 0x23: keeps the measuring time it is told, so its raw number scales as the real one's does.
#include "wokwi-api.h"
#include <stdio.h>
#include <stdlib.h>
typedef struct { uint32_t lux; uint8_t mt; uint16_t raw; int i; } chip_t;
static bool on_connect(void *u, uint32_t a, bool read) { ((chip_t *)u)->i = 0; return true; }
static uint8_t on_read(void *u) { chip_t *c = u; return c->i++ ? c->raw & 255 : c->raw >> 8; }
static bool on_write(void *u, uint8_t d) {
  chip_t *c = u;
  if ((d & 0xF8) == 0x40) c->mt = (c->mt & 0x1F) | ((d & 7) << 5);
  else if ((d & 0xE0) == 0x60) c->mt = (c->mt & 0xE0) | (d & 0x1F);
  else if (d == 0x10 || d == 0x20) { float r = attr_read_float(c->lux) * 1.2f * c->mt / 69; c->raw = r > 65535 ? 65535 : r; }
  return true;
}
void chip_init(void) {
  chip_t *c = calloc(1, sizeof(chip_t)); c->mt = 69; c->lux = attr_init_float("lux", 62000);
  const i2c_config_t cfg = {.user_data = c, .address = 0x23, .scl = pin_init("SCL", INPUT_PULLUP), .sda = pin_init("SDA", INPUT_PULLUP), .connect = on_connect, .read = on_read, .write = on_write};
  i2c_init(&cfg);
}
