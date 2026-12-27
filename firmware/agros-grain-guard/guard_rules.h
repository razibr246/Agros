// The grain guard's rules, plain C++ so they can be tested without a board. The same rules, tested, are guardLight() in
// src/engine/fieldDevices.js; the table is src/data/harvest/rice_emc.js (University of Arkansas FSA-1074, Table D, US
// long-grain rough rice: an estimate for Bangladeshi varieties). Change both together.
#pragma once
#include <math.h>

struct Probe { bool read; float tempC, rh; };
enum Light { DRY, DAMP, WET, HOT, FAULT };

static const float EMC_T[14] = {35.0f, 40.0f, 45.0f, 50.0f, 55.0f, 60.0f, 65.0f, 70.0f, 75.0f, 80.0f, 85.0f, 90.0f, 95.0f, 100.0f};
static const float EMC_RH[14] = {25.0f, 30.0f, 35.0f, 40.0f, 45.0f, 50.0f, 55.0f, 60.0f, 65.0f, 70.0f, 75.0f, 80.0f, 85.0f, 90.0f};
static const float EMC[14][14] = {
  {9.2f, 10.1f, 10.9f, 11.7f, 12.5f, 13.3f, 14.1f, 14.9f, 15.7f, 16.6f, 17.6f, 18.6f, 19.8f, 21.3f},
  {9.0f, 9.9f, 10.7f, 11.5f, 12.3f, 13.0f, 13.8f, 14.6f, 15.4f, 16.3f, 17.2f, 18.2f, 19.4f, 20.9f},
  {8.8f, 9.7f, 10.5f, 11.2f, 12.0f, 12.8f, 13.5f, 14.3f, 15.1f, 15.9f, 16.9f, 17.9f, 19.0f, 20.5f},
  {8.6f, 9.5f, 10.3f, 11.0f, 11.8f, 12.5f, 13.3f, 14.0f, 14.8f, 15.7f, 16.5f, 17.5f, 18.7f, 20.1f},
  {8.5f, 9.3f, 10.1f, 10.8f, 11.5f, 12.3f, 13.0f, 13.8f, 14.5f, 15.4f, 16.3f, 17.2f, 18.4f, 19.8f},
  {8.3f, 9.1f, 9.9f, 10.6f, 11.3f, 12.1f, 12.8f, 13.5f, 14.3f, 15.1f, 16.0f, 16.9f, 18.1f, 19.5f},
  {8.2f, 8.9f, 9.7f, 10.4f, 11.1f, 11.9f, 12.6f, 13.3f, 14.1f, 14.9f, 15.7f, 16.7f, 17.8f, 19.2f},
  {8.0f, 8.8f, 9.5f, 10.3f, 11.0f, 11.7f, 12.4f, 13.1f, 13.8f, 14.6f, 15.5f, 16.4f, 17.5f, 18.9f},
  {7.9f, 8.7f, 9.4f, 10.1f, 10.8f, 11.5f, 12.2f, 12.9f, 13.6f, 14.4f, 15.2f, 16.2f, 17.2f, 18.6f},
  {7.8f, 8.5f, 9.2f, 9.9f, 10.6f, 11.3f, 12.0f, 12.7f, 13.4f, 14.2f, 15.0f, 15.9f, 17.0f, 18.3f},
  {7.6f, 8.4f, 9.1f, 9.8f, 10.5f, 11.1f, 11.8f, 12.5f, 13.2f, 14.0f, 14.8f, 15.7f, 16.8f, 18.1f},
  {7.5f, 8.3f, 9.0f, 9.6f, 10.3f, 11.0f, 11.6f, 12.3f, 13.0f, 13.8f, 14.6f, 15.5f, 16.5f, 17.8f},
  {7.4f, 8.1f, 8.8f, 9.5f, 10.2f, 10.8f, 11.5f, 12.2f, 12.9f, 13.6f, 14.4f, 15.3f, 16.3f, 17.6f},
  {7.3f, 8.0f, 8.7f, 9.4f, 10.0f, 10.7f, 11.3f, 12.0f, 12.7f, 13.4f, 14.2f, 15.1f, 16.1f, 17.4f},
};
static const float MC_LONG = 12.0f, MC_SHORT_COOL = 14.0f; // safe moisture, FSA-1074 Table 1
static const float TABLE_MAX_C = (100.0f - 32.0f) * 5.0f / 9.0f; // where the table ends, not a limit for heating grain

static void between(const float *a, float v, int &i, int &j, float &f) {
  if (v <= a[0]) { i = j = 0; f = 0; return; }
  if (v >= a[13]) { i = j = 13; f = 0; return; }
  i = 0; while (a[i + 1] < v) i++;
  j = i + 1; f = (v - a[i]) / (a[j] - a[i]);
}

/** Moisture (% wet basis) the grain settles at in this air; 99 above 90 % humidity, which is beyond the table. */
static float riceEmc(float tempC, float rh) {
  if (rh > 90) return 99;
  int t0, t1, r0, r1; float ft, fr;
  between(EMC_T, tempC * 9 / 5 + 32, t0, t1, ft); between(EMC_RH, rh, r0, r1, fr);
  float a = EMC[t0][r0] + (EMC[t0][r1] - EMC[t0][r0]) * fr, b = EMC[t1][r0] + (EMC[t1][r1] - EMC[t1][r0]) * fr;
  return roundf((a + (b - a) * ft) * 10) / 10;
}

static bool believable(const Probe &p) { return p.read && p.tempC > -10 && p.tempC < 85 && p.rh > 1 && p.rh <= 100; }

/** hotC: the officer's own limit; 0 means none, and then the end of the table counts as hot. worst: the depth to report. */
static Light guardLight(const Probe p[3], float hotC, int &worst) {
  float hot = hotC > 0 && hotC < TABLE_MAX_C ? hotC : TABLE_MAX_C, most = -1;
  int good = 0; worst = -1;
  for (int i = 0; i < 3; i++) if (believable(p[i])) {
    good++;
    if (p[i].tempC > hot && (worst < 0 || p[i].tempC > p[worst].tempC)) worst = i;
  }
  if (worst >= 0) return HOT;
  if (good != 3) return FAULT;
  for (int i = 0; i < 3; i++) { float m = riceEmc(p[i].tempC, p[i].rh); if (m > most) { most = m; worst = i; } }
  return most > MC_SHORT_COOL ? WET : most > MC_LONG ? DAMP : DRY;
}
