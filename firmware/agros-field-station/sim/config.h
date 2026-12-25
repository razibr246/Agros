// The simulator's settings: a public test key, a short interval. Never use this key on a real station.
#pragma once
#define SIMULATION     1
#define DEVICE_ID      "AGR-SIM1"
#define DEVICE_KEY_HEX "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
#define INTERVAL_S     25
#define WIND_S         6
#define LORA_HZ        433E6
#define LORA_DBM       14
#define LORA_SF        9
#define PROBE_BAUD     4800
#define PROBE_ADDR     1
#define PROBE_WARM_MS  1500
#define CUP_RADIUS_M   0.060
#define CUP_PULSES     1
#define CUP_FACTOR     2.7
#define VANE_NORTH_DEG 0
