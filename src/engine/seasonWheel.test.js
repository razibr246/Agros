import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ymd } from './dates.js';
import { wheelPosition, wheelState, angleOf, RICE_SEASONS, seasonPhase } from './seasonWheel.js';

test('1 Poush falls on 16 December and sits at month position 8', () => {
  const w = wheelPosition(ymd(2026, 12, 16));
  assert.equal(w.month, 8);
  assert.equal(w.day, 1);
  assert.equal(w.pos, 8);
  assert.equal(angleOf(w.pos), 150);
});

test('1 Boishakh is at the top of the wheel', () => {
  const w = wheelPosition(ymd(2027, 4, 14));
  assert.equal(w.pos, 0);
  assert.equal(angleOf(0), -90);
});

test('positions stay inside 0–12 for every day of a year', () => {
  for (let d = 0; d < 366; d++) {
    const w = wheelPosition(ymd(2026, 1, 1) + d * 864e5);
    assert.ok(w.pos >= 0 && w.pos < 12, `day ${d}: ${w.pos}`);
  }
});

test('mid-December runs Boro (seedbed) and Aman is over', () => {
  const s = wheelState(ymd(2026, 12, 20));
  const by = Object.fromEntries(s.seasons.map((x) => [x.id, x]));
  assert.equal(by.boro.active, true);
  assert.equal(by.aman.active, false);
  assert.equal(by.aus.active, false);
});

test('Boro wraps past Chaitra: early Boishakh is its harvest month', () => {
  const boro = RICE_SEASONS.find((s) => s.id === 'boro');
  const s = wheelState(ymd(2027, 4, 18));
  assert.equal(s.seasons.find((x) => x.id === 'boro').active, true);
  assert.equal(seasonPhase(boro, 0.2), 'harvest');
  assert.equal(seasonPhase(boro, 7), 'before');
});

test('Chaitra is the month before Aus sowing', () => {
  const aus = RICE_SEASONS.find((s) => s.id === 'aus');
  assert.equal(seasonPhase(aus, 11.5), 'before');
  assert.equal(seasonPhase(aus, 3.5), 'harvest');
});
