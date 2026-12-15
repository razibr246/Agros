import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultDocsConfig,
  isDocsAccessible,
  reorderSections,
  exportDocsMarkdown,
  PITCH_SECTION_IDS,
} from './liveDocs.js';

test('default docs config contains all 12 YC pitch sections and team members', () => {
  const cfg = createDefaultDocsConfig();
  assert.equal(cfg.pitchSections.length, PITCH_SECTION_IDS.length);
  assert.ok(cfg.teamMembers.length >= 4);
  assert.equal(cfg.access.startAt, '2026-06-10T00:00');
  assert.equal(cfg.access.endAt, '2026-06-14T23:59');
});

test('isDocsAccessible enforces ON, OFF, and scheduled date/time windows', () => {
  assert.equal(isDocsAccessible({ mode: 'on' }).allowed, true);
  assert.equal(isDocsAccessible({ mode: 'off' }).allowed, false);

  const sched = { mode: 'scheduled', startAt: '2026-06-10T00:00', endAt: '2026-06-14T23:59' };
  assert.equal(isDocsAccessible(sched, new Date('2026-06-09T23:59')).allowed, false);
  assert.equal(isDocsAccessible(sched, new Date('2026-06-12T12:00')).allowed, true);
  assert.equal(isDocsAccessible(sched, new Date('2026-06-15T00:00')).allowed, false);
});

test('reorderSections and exportDocsMarkdown work deterministically', () => {
  const cfg = createDefaultDocsConfig();
  const moved = reorderSections(cfg.pitchSections, 1, 'up');
  assert.equal(moved[0].id, 'solution');
  assert.equal(moved[1].id, 'problem');

  const md = exportDocsMarkdown(cfg, { upazila: 'Godagari', lotsCount: 8, ordersCount: 2 });
  assert.match(md, /Agros — Live Technical Documentation/);
  assert.match(md, /Active Upazila: Godagari/);
  assert.match(md, /Harvest Lots: 8/);
});
