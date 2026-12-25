// The cups' reed switch: one short closing to ground each turn, for 6 cm cups with factor 2.7 (as in config.h).
#include "wokwi-api.h"
#include <stdio.h>
#include <stdlib.h>
typedef struct { pin_t out; uint32_t wind; timer_t t; bool low; } chip_t;
static void step(void *u) {
  chip_t *c = u; float v = attr_read_float(c->wind), turn = v > 0.2f ? 1e6f * 2 * 3.14159f * 0.06f * 2.7f / v : 0;
  if (!turn) { pin_mode(c->out, INPUT); c->low = false; timer_start(c->t, 200000, false); return; }
  c->low = !c->low; pin_mode(c->out, c->low ? OUTPUT_LOW : INPUT);
  timer_start(c->t, c->low ? turn * 0.25f : turn * 0.75f, false);
}
void chip_init(void) {
  chip_t *c = calloc(1, sizeof(chip_t)); c->out = pin_init("OUT", INPUT); c->wind = attr_init_float("wind", 3);
  const timer_config_t tc = {.callback = step, .user_data = c}; c->t = timer_init(&tc); timer_start(c->t, 100000, false);
}
