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

test('fetchForecast shares 0.05° bucket cache, deduplicates in-flight calls, and cools down on HTTP 429', async () => {
  const { fetchForecast, resetForecastCache } = await import('./forecast.js');
  resetForecastCache();
  const realFetch = globalThis.fetch;
  let calls = 0;
  const payload = {
    current: { time: '2026-12-27T12:00', temperature_2m: 25, relative_humidity_2m: 60, precipitation: 0, weather_code: 0, wind_speed_10m: 6, wind_direction_10m: 90, is_day: 1 },
    hourly: { time: ['2026-12-27T12:00'], temperature_2m: [25], precipitation_probability: [10], relative_humidity_2m: [60], vapour_pressure_deficit: [1.1], wind_speed_10m: [6], wind_direction_10m: [90], weather_code: [0], is_day: [1] },
    daily: { time: ['2026-12-27'], weather_code: [0], temperature_2m_max: [27], temperature_2m_min: [15], precipitation_probability_max: [10], precipitation_sum: [0], wind_speed_10m_max: [10] },
  };
  globalThis.fetch = async (url) => {
    calls++;
    assert.match(String(url), /latitude=24\.40&longitude=88\.50/);
    await new Promise((r) => setTimeout(r, 15));
    return { ok: true, status: 200, json: async () => payload };
  };
  try {
    const [a, b] = await Promise.all([
      fetchForecast(24.41405, 88.49923),
      fetchForecast(24.41, 88.504),
    ]);
    assert.equal(calls, 1);
    assert.equal(a.current.temp, 25);
    assert.equal(b.days[0].max, 27);
    const c = await fetchForecast(24.405, 88.495);
    assert.equal(calls, 1);
    assert.equal(c.current.pop, 10);

    // 429 cooldown check on a separate bucket
    resetForecastCache();
    calls = 0;
    globalThis.fetch = async () => { calls++; return { ok: false, status: 429, headers: { get: () => '30' } }; };
    await assert.rejects(() => fetchForecast(23.9, 90.2), /429/);
    await assert.rejects(() => fetchForecast(24.1, 89.8), /429 cooldown/);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = realFetch;
    resetForecastCache();
  }
});
