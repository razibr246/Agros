import test from 'node:test';
import assert from 'node:assert/strict';
import { SEEK, usable, nextJob, trainNext, mayApply, EVERY_H, TRAIN } from './plan.js';
import { CROP_CLASS_NAMES } from '../../src/engine/cropModels.js';

const H = 3600e3, seek = SEEK.find((s) => s.crop === 'rice' && s.cls === 'blast');
const obs = (id, user, more = {}) => ({ id, user: { id: user }, quality_grade: 'research', description: 'on rice', photos: [{ id: id * 10, license_code: 'cc-by', url: 'https://x/square.jpg' }], ...more });

test('the loop looks only for classes the doctor knows', () => {
  for (const s of SEEK) assert.ok(CROP_CLASS_NAMES[s.crop]?.[s.cls], `${s.crop} ${s.cls}`);
});

test('a photo is taken only with an open licence, on the right plant, from no test photographer, once', () => {
  const list = [obs(1, 7), obs(2, 8), obs(3, 9, { description: 'On Leersia hexandra grass' }), obs(4, 9, { photos: [{ id: 40, license_code: null, url: 'a.jpg' }] }),
    obs(5, 9, { description: 'rice, colony on PDA' }), obs(6, 9), obs(6, 9), obs(7, 9, { quality_grade: 'needs_id' })];
  assert.deepEqual(usable(list, seek, { banned: new Set([7]), known: new Set([20]) }).map((r) => r[1]), [6]);
});

test('one person cannot fill the list, even over many turns', () => {
  const waiting = Array.from({ length: 5 }, (_, i) => [i, i, 9, 'rice', 'blast', 'cc-by', 'jpg']);
  assert.deepEqual(usable([obs(11, 9), obs(12, 10)], seek, { banned: new Set(), known: new Set(), waiting }).map((r) => r[1]), [12]);
});

test('one job a turn, the most overdue first, and heavy work waits while the computer is busy', () => {
  const now = 1e12, all = Object.fromEntries(Object.keys(EVERY_H).map((k) => [k, now]));
  assert.equal(nextJob(all, now), null);
  assert.equal(nextJob({ ...all, photos: now - 0.5 * H }, now), 'photos');
  assert.equal(nextJob({ ...all, photos: now - 0.5 * H, measure: now - 9 * H }, now), 'measure');
  assert.equal(nextJob({ ...all, photos: now - 0.5 * H, measure: now - 9 * H }, now, { busy: true }), 'photos');
});

test('training starts only with new photos, free GPU hours and nothing running; the weakest crop goes first', () => {
  const base = { fresh: { rice: TRAIN.photos, wheat: TRAIN.photos + 5, maize: 3 }, scores: { rice: 0.45, wheat: 0.49 }, running: 0, quotaH: 10, now: 1e12 };
  assert.equal(trainNext(base).crop, 'rice');
  assert.equal(trainNext({ ...base, trainedAt: { rice: 1e12 - H } }).crop, 'wheat');
  for (const no of [{ running: 1 }, { quotaH: 1 }, { quotaH: null }, { fresh: { maize: 3 } }]) assert.equal(trainNext({ ...base, ...no }).crop, null);
});

test('a model goes live by itself only when the gate passes it and it is better on both halves of the web photos', () => {
  const s = (tune, held) => ({ right: tune + held, n: 40, halves: { tune, held } }), gate = '| rice | promote | 97% |', ok = { gate, old: s(10, 9), fresh: s(12, 10), sameShipped: true };
  assert.equal(mayApply(ok).ok, true);
  for (const no of [{ gate: '| rice | keep shipped | 97% |' }, { gate: '| x | promote (new crop) | |' }, { fresh: s(20, 9) }, { fresh: null }, { sameShipped: false }]) assert.equal(mayApply({ ...ok, ...no }).ok, false);
});
