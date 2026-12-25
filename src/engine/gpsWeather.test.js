import test from 'node:test';
import assert from 'node:assert/strict';
import { stormReadings, gpsToday, gpsWords } from './gpsWeather.js';

const now = Date.UTC(2026, 11, 26, 12);
const at = (h, kp) => ({ t: now - h * 3600000, kp });

test('DONKI storms become readings, newest first, and rubbish is left out', () => {
  const r = stormReadings([{ allKpIndex: [{ observedTime: '2026-12-26T03:00Z', kpIndex: 6.33 }, { observedTime: '2026-12-26T06:00Z', kpIndex: 7.67 }, { observedTime: 'x', kpIndex: 8 }, { observedTime: '2026-12-26T06:00Z', kpIndex: 40 }] }, { allKpIndex: null }]);
  assert.deepEqual(r.map((x) => x.kp), [7.67, 6.33]);
  assert.equal(stormReadings({ error: 1 }), null);
});

test('only Kp 7 and above warns, and for longer when the storm is stronger', () => {
  assert.equal(gpsToday([at(2, 6.67)], now).level, 'clear');
  assert.equal(gpsToday([at(11, 7)], now).level, 'storm');
  assert.equal(gpsToday([at(13, 7.67)], now).level, 'clear');
  assert.equal(gpsToday([at(23, 8)], now).level, 'storm');
  assert.equal(gpsToday([at(70, 9)], now).level, 'storm');
  assert.equal(gpsToday([at(1, 7), at(5, 8.33)], now).kp, 8.33);
});

test('no answer is never called clear', () => {
  assert.equal(gpsToday(null, now), null);
  assert.equal(gpsWords(null), null);
  assert.match(gpsWords(gpsToday([], now)).bn, /নেই/);
});
