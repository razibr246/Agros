import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { TEAM, LETTER, CIRCLES } from './team.js';

const root = new URL('../../public/', import.meta.url);
const text = JSON.stringify({ TEAM, LETTER, CIRCLES });

test('team page carries no phone number, email or web link', () => {
  assert.doesNotMatch(text, /@|01\d{9}|\+?880|https?:/);
});

test('every photo exists in public/team', () => {
  const photos = [...TEAM.map((p) => p.photo), ...CIRCLES.filter((c) => c.photo).map((c) => c.photo.src), ...CIRCLES.filter((c) => c.stamp).map((c) => c.stamp.src), ...CIRCLES.flatMap((c) => (c.photos || []).map((x) => x.src))];
  for (const p of photos) assert.ok(existsSync(new URL(p, root)), p);
});

test('letter signatories are team members', () => {
  for (const id of LETTER.signedBy) assert.ok(TEAM.some((p) => p.id === id), id);
});

test('farmers and supply owners stay open slots until real people join', () => {
  for (const id of ['farmers', 'supply']) {
    const c = CIRCLES.find((x) => x.id === id);
    assert.equal(c.people.length, 0);
    assert.ok(c.open > 0);
  }
});
