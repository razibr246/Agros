import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchLiveWeather, resetWeatherCache, weatherBucketKey, PAST_DAYS } from './water.js';

function fakeDaily() {
  const n = PAST_DAYS + 16;
  return {
    latitude: 24.0,
    longitude: 90.15,
    daily: {
      time: Array.from({ length: n }, (_, i) => `2026-12-${String((i % 28) + 1).padStart(2, '0')}`),
      precipitation_sum: Array.from({ length: n }, () => 2),
      et0_fao_evapotranspiration: Array.from({ length: n }, () => 3.5),
      temperature_2m_max: Array.from({ length: n }, () => 29),
      temperature_2m_min: Array.from({ length: n }, () => 18),
    },
  };
}

test('fetchLiveWeather buckets nearby coordinates, deduplicates in-flight calls, and caches results', async () => {
  resetWeatherCache();
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 15));
    return { ok: true, status: 200, json: async () => fakeDaily() };
  };
  try {
    assert.equal(weatherBucketKey(24.0041, 90.111), weatherBucketKey(24.0048, 90.12));
    // Two nearby officer/parcel calls at the same moment share one Open-Meteo request
    const [a, b] = await Promise.all([
      fetchLiveWeather(24.0041, 90.111),
      fetchLiveWeather(24.0048, 90.12),
    ]);
    assert.equal(calls, 1);
    assert.equal(a.rain7, 14);
    assert.equal(b.tmax, 29);

    // Subsequent call within TTL reuses cache without hitting the network
    const c = await fetchLiveWeather(24.005, 90.115);
    assert.equal(calls, 1);
    assert.equal(c.rainNext3, 6);
  } finally {
    globalThis.fetch = realFetch;
    resetWeatherCache();
  }
});

test('fetchLiveWeather backs off after HTTP 429 instead of hammering Open-Meteo', async () => {
  resetWeatherCache();
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return { ok: false, status: 429, headers: { get: () => '30' } };
  };
  try {
    const first = await fetchLiveWeather(23.9, 90.2);
    const second = await fetchLiveWeather(24.3, 88.3);
    assert.equal(first, null);
    assert.equal(second, null);
    assert.equal(calls, 1); // cooldown stops immediate retries across other coords
  } finally {
    globalThis.fetch = realFetch;
    resetWeatherCache();
  }
});
