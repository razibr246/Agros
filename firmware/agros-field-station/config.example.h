// Copy to config.h (git-ignored) and fill in. Never commit config.h: it holds this station's secret key.
#pragma once
#define SIMULATION     0        // 1 only in the Wokwi simulator (sim/): the radio is replaced by the serial line
#define DEVICE_ID      "AGR-0001"
// 32 random bytes as 64 hex characters (openssl rand -hex 32); the same value goes in the server's SENSOR_DEVICE_KEYS.
#define DEVICE_KEY_HEX "0000000000000000000000000000000000000000000000000000000000000000"
#define INTERVAL_S     900      // measure every 15 minutes
#define WIND_S         10       // seconds of wind counted at each measurement
// Radio. RA-02 modules are 433 MHz. Ask BTRC which band and power may be used before transmitting outdoors.
#define LORA_HZ        433E6
#define LORA_DBM       14
#define LORA_SF        9
// RS485 soil probe (moisture, temperature, EC, pH). Baud, address and registers differ by maker: check its sheet.
#define PROBE_BAUD     4800
#define PROBE_ADDR     1
#define PROBE_WARM_MS  1500
// Wind cups: distance from the axle to a cup's centre, pulses a turn, and the cup factor. 2.7 is a textbook-range guess,
// not a calibration: compare with a reference anemometer and replace it.
#define CUP_RADIUS_M   0.062
#define CUP_PULSES     1
#define CUP_FACTOR     2.7
#define VANE_NORTH_DEG 0        // what the vane reads when it points north
