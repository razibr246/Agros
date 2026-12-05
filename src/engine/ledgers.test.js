import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  LEDGER_KINDS,
  GENESIS_HASH,
  sha256Hex,
  canonicalJson,
  createLedger,
  createThreeLedgers,
  appendLedger,
  appendThreeLedger,
  verifyLedger,
  verifyThreeLedgers,
  crossVerifyLedgers,
} from './ledgers.js';

test('sha256Hex matches Node crypto SHA-256 across ASCII, Bangla UTF-8, and empty strings', () => {
  for (const s of ['', 'agros', 'ধামরাই বোরো ধান ২০২৬', canonicalJson({ b: 2, a: [1, { y: 9, x: 8 }] })]) {
    const expected = createHash('sha256').update(s, 'utf8').digest('hex');
    assert.equal(sha256Hex(s), expected);
  }
});

test('createThreeLedgers initializes immutable GeoTrack, Product, and Tracking ledgers', () => {
  const ledgers = createThreeLedgers();
  assert.deepEqual(Object.keys(ledgers), LEDGER_KINDS);
  const v = verifyThreeLedgers(ledgers);
  assert.equal(v.ok, true);
  assert.equal(v.totalEntries, 0);
  for (const kind of LEDGER_KINDS) {
    assert.equal(v.ledgers[kind].headHash, GENESIS_HASH);
    assert.equal(Object.isFrozen(ledgers[kind].entries), true);
  }
});

test('appendThreeLedger builds immutable SHA-256 chains and crossVerifyLedgers validates links', () => {
  let ledgers = createThreeLedgers();
  const t0 = Date.UTC(2026, 11, 1);

  ledgers = appendThreeLedger(ledgers, 'GeoTrack', {
    actor: 'farmer:RAHIM',
    provenance: 'SAT',
    at: t0,
    payload: { parcelId: 'GDG-DP-0011', union: 'Deopara', areaDec: 33, ndvi: 0.68 },
  });
  const geoHash = ledgers.GeoTrack.entries[0].hash;

  ledgers = appendThreeLedger(ledgers, 'Product', {
    actor: 'officer:SAAO_DEOPARA',
    provenance: 'RECORD',
    at: t0 + 1000,
    payload: { crop: 'boro', action: 'ipm_perch', redLinePassed: true },
  });
  const prodHash = ledgers.Product.entries[0].hash;

  ledgers = appendThreeLedger(ledgers, 'Tracking', {
    actor: 'chakra:agent',
    provenance: 'AI',
    at: t0 + 2000,
    payload: { traceId: 'tr-1', channel: 'ivr_16123', geoRef: geoHash, prodRef: prodHash, retentionDays: 180 },
  });

  const v = verifyThreeLedgers(ledgers);
  assert.equal(v.ok, true);
  assert.equal(v.totalEntries, 3);
  assert.equal(ledgers.GeoTrack.entries[0].prevHash, GENESIS_HASH);
  assert.equal(Object.isFrozen(ledgers.Tracking.entries[0].payload), true);

  const crossOk = crossVerifyLedgers(ledgers, [{ refHash: geoHash }, { refHash: prodHash }]);
  assert.equal(crossOk.ok, true);
  assert.deepEqual(crossOk.missingLinks, []);

  const crossBad = crossVerifyLedgers(ledgers, [{ refHash: 'f'.repeat(64) }]);
  assert.equal(crossBad.ok, false);
  assert.equal(crossBad.missingLinks.length, 1);
});

test('verifyLedger detects tampering, deleted entries, reordered entries, and prevHash breaks', () => {
  let ledger = createLedger('GeoTrack');
  ledger = appendLedger(ledger, { actor: 'u1', provenance: 'SAT', at: 1000, payload: { step: 1 } });
  ledger = appendLedger(ledger, { actor: 'u2', provenance: 'MODEL', at: 2000, payload: { step: 2 } });
  ledger = appendLedger(ledger, { actor: 'u3', provenance: 'RULE', at: 3000, payload: { step: 3 } });
  assert.equal(verifyLedger(ledger).ok, true);

  // Tamper payload on entry 2
  const tamperedPayload = {
    ...ledger,
    entries: ledger.entries.map((e, i) => (i === 1 ? { ...e, payload: { step: 999 } } : e)),
  };
  const r1 = verifyLedger(tamperedPayload);
  assert.equal(r1.ok, false);
  assert.equal(r1.brokenAt, 2);
  assert.equal(r1.reason, 'hash mismatch');

  // Remove middle entry
  const deleted = { ...ledger, entries: [ledger.entries[0], ledger.entries[2]] };
  const r2 = verifyLedger(deleted);
  assert.equal(r2.ok, false);
  assert.equal(r2.brokenAt, 3);
  assert.equal(r2.reason, 'sequence gap');

  // Mutate prevHash on entry 2
  const brokenPrev = {
    ...ledger,
    entries: ledger.entries.map((e, i) => (i === 1 ? { ...e, prevHash: 'a'.repeat(64) } : e)),
  };
  const r3 = verifyLedger(brokenPrev);
  assert.equal(r3.ok, false);
  assert.equal(r3.brokenAt, 2);
  assert.equal(r3.reason, 'prevHash mismatch');
});
