import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaper, submitPaper, reviewPaper, paperStatus, canOperate, paperQueue, docsFor, DOCS } from './verification.js';
import { SOURCES, CHECKED } from '../data/support/verification_docs.js';

const NOW = '2026-12-14T06:00:00Z';
const H = 'a'.repeat(64);

test('every paper that claims a law names a source that exists, with a URL', () => {
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  for (const [role, list] of Object.entries(DOCS)) {
    for (const d of list) {
      assert.ok(['law', 'rule'].includes(d.basis), `${role}.${d.id} basis`);
      if (d.basis === 'law') assert.ok(SOURCES[d.source]?.url?.startsWith('https://'), `${role}.${d.id} needs a source`);
      if (d.also) assert.ok(SOURCES[d.also], `${role}.${d.id} also`);
    }
  }
});

test('paper input is checked: NID digits, number format, expiry not past', () => {
  assert.equal(validatePaper('driver', 'nid', { number: '1234567890' }).ok, true);
  assert.equal(validatePaper('driver', 'nid', { number: '12345' }).errors.number, 'nid');
  assert.equal(validatePaper('driver', 'fitness', { number: 'FT-2026/0091', expiresOn: '2027-03-01' }, NOW).ok, true);
  assert.equal(validatePaper('driver', 'fitness', { number: 'FT-2026/0091', expiresOn: '2026-01-01' }, NOW).errors.expiresOn, 'past');
  assert.equal(validatePaper('driver', 'fitness', { number: 'FT-2026/0091', expiresOn: '1/3/27' }, NOW).errors.expiresOn, 'date');
  assert.equal(validatePaper('driver', 'selfie', {}).errors.photo, 'missing');
  assert.equal(validatePaper('driver', 'selfie', { photoHash: H }).ok, true);
  assert.equal(validatePaper('driver', 'nope', {}).ok, false);
});

function allVerified(role, expiresOn = '2027-06-30') {
  let p = {};
  for (const d of docsFor(role)) {
    p = submitPaper(p, role, d.id, { number: d.nid ? '1990123456789' : 'AB-12345', expiresOn, photoHash: H }, NOW);
    p = reviewPaper(p, d.id, 'verify', { by: 'UAO-godagari', at: NOW });
  }
  return p;
}

test('a driver may take trips only when every paper is verified and in date', () => {
  assert.equal(canOperate('driver', {}, NOW).ok, false);
  const p = allVerified('driver');
  const ok = canOperate('driver', p, NOW);
  assert.equal(ok.ok, true);
  assert.equal(ok.done, docsFor('driver').length);
  // the fitness certificate lapses: no more trips
  const later = '2027-07-02T00:00:00Z';
  const c = canOperate('driver', p, later);
  assert.equal(c.ok, false);
  assert.ok(c.expired.includes('fitness'));
  // close to the end: still allowed, but flagged
  assert.ok(canOperate('driver', p, '2027-06-15T00:00:00Z').expiring.includes('fitness'));
});

test('a rejected paper needs a reason and blocks the account until replaced', () => {
  let p = submitPaper({}, 'coldstore', 'damLicence', { number: 'DAM/RAJ/2026/114', expiresOn: '2027-06-30', photoHash: H }, NOW);
  assert.throws(() => reviewPaper(p, 'damLicence', 'reject', { by: 'UAO', at: NOW, note: 'no' }), /say why/);
  p = reviewPaper(p, 'damLicence', 'reject', { by: 'UAO', at: NOW, note: 'Licence photo is unreadable' });
  assert.equal(paperStatus(p.damLicence, NOW), 'rejected');
  assert.throws(() => reviewPaper(p, 'damLicence', 'verify', { by: 'UAO', at: NOW }), /not waiting/);
  p = submitPaper(p, 'coldstore', 'damLicence', { number: 'DAM/RAJ/2026/114', expiresOn: '2027-06-30', photoHash: H }, NOW);
  assert.equal(paperStatus(p.damLicence, NOW), 'submitted');
});

test('the office queue lists waiting papers oldest first', () => {
  const a = submitPaper({}, 'driver', 'nid', { number: '1234567890' }, '2026-12-10T00:00:00Z');
  const b = submitPaper({}, 'coldstore', 'ownerNid', { number: '1234567890123' }, '2026-12-09T00:00:00Z');
  const q = paperQueue({ D1: { role: 'driver', papers: a }, S1: { role: 'coldstore', papers: b } });
  assert.deepEqual(q.map((x) => x.accountId), ['S1', 'D1']);
});
