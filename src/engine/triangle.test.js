import test from 'node:test';
import assert from 'node:assert/strict';
import { BLOCKER_CATALOG, upsertFeedback, clearFeedback, summarizeUnionTriangle, computeTriangleState } from './triangle.js';

test('upsertFeedback validates known blocker keys and updates idempotently', () => {
  let list = upsertFeedback([], { farmerId: 'RAHIM', union: 'Deopara', blocker: 'tiller', adopted: 'blocked', note: 'Need power tiller' });
  assert.equal(list.length, 1);
  assert.equal(list[0].blocker, 'tiller');

  // Same farmer + blocker replaces rather than duplicating
  list = upsertFeedback(list, { farmerId: 'RAHIM', union: 'Deopara', blocker: 'tiller', adopted: 'yes', note: 'Found one' });
  assert.equal(list.length, 1);
  assert.equal(list[0].adopted, 'yes');

  // Unknown blocker is nullified rather than invented
  list = upsertFeedback(list, { farmerId: 'KARIM', union: 'Deopara', blocker: 'unicorn', adopted: 'partial' });
  assert.equal(list[0].blocker, null);

  list = clearFeedback(list, list[0].id);
  assert.equal(list.length, 1);
  assert.ok(BLOCKER_CATALOG.pump);
});

test('summarizeUnionTriangle & computeTriangleState surface farmer blockers to officer triage', () => {
  const fb = upsertFeedback([], { farmerId: 'RAHIM', union: 'Deopara', blocker: 'pump', adopted: 'blocked' });
  const union = { id: 'Deopara', farmers: [{ id: 'RAHIM', union: 'Deopara' }, { id: 'KARIM', union: 'Deopara' }] };
  const requests = [
    { id: 'R1', farmerId: 'RAHIM', union: 'Deopara', status: 'open', priority: 'High' },
    { id: 'R2', farmerId: 'KARIM', union: 'Deopara', status: 'resolved', priority: 'Low' },
  ];
  const advisories = [{ id: 'A1', to: ['RAHIM'], text: 'Check field' }];

  const summary = summarizeUnionTriangle({ union, upazilaFarmers: union.farmers, requests, advisories, feedbackLog: fb, clusters: [{ id: 'C1' }] });
  assert.equal(summary.openRequests, 1);
  assert.equal(summary.urgentRequests, 1);
  assert.equal(summary.blockedCount, 1);
  assert.equal(summary.blockerSummary[0].id, 'pump');
  assert.equal(summary.advisoriesSent, 1);

  const tri = computeTriangleState({
    farmer: { id: 'RAHIM', union: 'Deopara' },
    union,
    hazards: { hazards: [{ id: 'water', severity: 'high' }] },
    thermal: { shiftDays: 4, pct: 0.4 },
    landConfirmed: true,
    confirmedPlan: { plot_id: 'RAHIM' },
    unreadAdvisories: 1,
    feedbackLog: fb,
    requests,
    advisories,
    hotspots: [{ id: 'H1', members: [{ union: 'Deopara' }] }],
    liveWeather: true,
  });

  assert.equal(tri.space.highHazards, 1);
  assert.equal(tri.space.thermalShiftDays, 4);
  assert.equal(tri.farmerLoop.blockers.length, 1);
  assert.equal(tri.nextForFarmer.to, '/farmer/help');
  assert.equal(tri.nextForOfficer.to, '/officer/requests');
});
