// The RS485 soil probe with its MAX3485, seen from the ESP32: answers Modbus function 3, registers 0..3.
#include "wokwi-api.h"
#include <stdio.h>
#include <stdlib.h>
typedef struct { uart_dev_t uart; pin_t de; uint8_t q[8]; int n; uint8_t a[13]; uint32_t vwc, temp, ec, ph; timer_t t; } chip_t;
static uint16_t crc16(const uint8_t *d, int n) { uint16_t c = 0xFFFF; while (n--) { c ^= *d++; for (int i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xA001 : c >> 1; } return c; }
static void put(chip_t *c, int i, float v) { int x = (int)(v + 0.5f); c->a[3 + 2 * i] = x >> 8; c->a[4 + 2 * i] = x & 255; }
static void reply(void *u) {
  chip_t *c = u; c->a[0] = 1; c->a[1] = 3; c->a[2] = 8;
  put(c, 0, attr_read_float(c->vwc) * 10); put(c, 1, attr_read_float(c->temp) * 10); put(c, 2, attr_read_float(c->ec)); put(c, 3, attr_read_float(c->ph) * 10);
  uint16_t k = crc16(c->a, 11); c->a[11] = k & 255; c->a[12] = k >> 8;
  uart_write(c->uart, c->a, 13);
}
static void on_rx(void *u, uint8_t b) {
  chip_t *c = u; if (c->n == 0 && b != 1) return;
  c->q[c->n++] = b;
  if (c->n == 8) { c->n = 0; if (crc16(c->q, 6) == (c->q[6] | (c->q[7] << 8)) && c->q[1] == 3) timer_start(c->t, 20000, false); }
}
void chip_init(void) {
  chip_t *c = calloc(1, sizeof(chip_t));
  c->vwc = attr_init_float("vwc", 31); c->temp = attr_init_float("temp", 23); c->ec = attr_init_float("ec", 850); c->ph = attr_init_float("ph", 6.2);
  c->de = pin_init("DE", INPUT);
  const uart_config_t cfg = {.user_data = c, .rx = pin_init("RXD", INPUT), .tx = pin_init("TXD", INPUT_PULLUP), .baud_rate = 4800, .rx_data = on_rx};
  c->uart = uart_init(&cfg);
  const timer_config_t tc = {.callback = reply, .user_data = c}; c->t = timer_init(&tc);
}
