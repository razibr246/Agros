import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyRegistry, registryReduce, registryIntact, normalisePhone, inviteCode, officersOf, coverage, maskPhone } from './officerRegistry.js';

const at = Date.UTC(2026, 11, 11);
const known = new Set(['BD50100031', 'BD30260018', 'BD60910050']);
const opts = { knownUpazila: (c) => known.has(c) };
const base = () => emptyRegistry([{ id: 'MOA-1', name: 'Registry desk', office: 'MoA', addedAt: at }]);
const run = (s, a) => registryReduce(s, { at, ...a }, opts);
const appointGodagari = { type: 'appoint', by: 'MOA-1', name: 'A. Officer', phone: '01711000000', upazila: 'BD50100031', designation: 'UAO', orderNo: '12.01.0000.001.11.2026' };

test('only a ministry or DAE head-office account appoints; an appointed officer activates with the one-time code', () => {
  assert.equal(run(base(), { ...appointGodagari, by: 'someone' }).error.code, 'E_NOT_ADMIN');
  const r = run(base(), appointGodagari);
  assert.equal(r.error, undefined);
  assert.match(r.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(r.state.officers[r.id].status, 'appointed');
  assert.equal(r.state.officers[r.id].inviteHash.length, 64); // only the hash is kept, never the code
  assert.equal(run(r.state, { type: 'activate', officerId: r.id, code: 'AAAA-BBBB' }).error.code, 'E_CODE');
  const a = run(r.state, { type: 'activate', officerId: r.id, code: r.code.toLowerCase() });
  assert.equal(a.error, undefined);
  assert.equal(a.state.officers[r.id].status, 'active');
  assert.equal(officersOf(a.state, 'BD50100031').uao.id, r.id);
  assert.equal(run(a.state, { type: 'activate', officerId: r.id, code: r.code }).error.code, 'E_STATE'); // used once
});

test('a person who asks to be recorded has no officer powers until the ministry verifies the order', () => {
  const r = run(base(), { type: 'request', name: 'B. Officer', phone: '+8801811000000', upazila: 'BD30260018', designation: 'UAO', orderNo: 'DAE/2026/77' });
  assert.equal(r.state.officers[r.id].status, 'requested');
  assert.equal(officersOf(r.state, 'BD30260018').uao, null);
  assert.equal(run(r.state, { type: 'verify', by: 'nobody', officerId: r.id }).error.code, 'E_NOT_ADMIN');
  assert.equal(run(r.state, { type: 'reject', by: 'MOA-1', officerId: r.id, note: ' ' }).error.code, 'E_REASON');
  const v = run(r.state, { type: 'verify', by: 'MOA-1', officerId: r.id });
  assert.equal(v.state.officers[r.id].status, 'active');
  assert.equal(officersOf(v.state, 'BD30260018').uao.id, r.id);
});

test('one active upazila agriculture officer per upazila; transfer moves the seat and keeps the history', () => {
  let s = run(base(), appointGodagari); const first = s.id; s = run(s.state, { type: 'activate', officerId: first, code: s.code }).state;
  assert.equal(run(s, { ...appointGodagari, phone: '01911000000' }).error.code, 'E_SEAT');
  assert.equal(run(s, { ...appointGodagari, phone: '01711000000', upazila: 'BD30260018' }).error.code, 'E_DUPLICATE');
  // an extension officer (AEO) can share the upazila
  assert.equal(run(s, { ...appointGodagari, phone: '01911000000', designation: 'AEO' }).error, undefined);
  const t = run(s, { type: 'transfer', by: 'MOA-1', officerId: first, upazila: 'BD60910050', orderNo: 'T-2027-01' });
  assert.equal(t.error, undefined);
  assert.equal(officersOf(t.state, 'BD50100031').uao, null);
  assert.equal(officersOf(t.state, 'BD60910050').uao.id, first);
  assert.deepEqual(t.state.officers[first].history.map((h) => h.upazila), ['BD50100031', 'BD60910050']);
  // the freed seat can now be filled
  assert.equal(run(t.state, { ...appointGodagari, phone: '01511000000' }).error, undefined);
});

test('the form refuses unknown upazilas, bad mobile numbers and a missing order number', () => {
  assert.equal(run(base(), { ...appointGodagari, upazila: 'BD99999999' }).error.code, 'E_FORM');
  assert.equal(run(base(), { ...appointGodagari, phone: '0171100' }).error.code, 'E_FORM');
  assert.equal(run(base(), { ...appointGodagari, orderNo: '' }).error.code, 'E_FORM');
  assert.equal(normalisePhone('+88 017-1100-0000'), '01711000000');
  assert.equal(normalisePhone('01211000000'), null);
  assert.equal(maskPhone('01711000000'), '017•••••000');
});

test('suspend needs a reason; relieve frees the seat; the audit log is SHA-256 chained and shows an edit', () => {
  let r = run(base(), appointGodagari); const id = r.id;
  let s = run(r.state, { type: 'activate', officerId: id, code: r.code }).state;
  assert.equal(run(s, { type: 'suspend', by: 'MOA-1', officerId: id, note: '' }).error.code, 'E_REASON');
  s = run(s, { type: 'suspend', by: 'MOA-1', officerId: id, note: 'inquiry' }).state;
  s = run(s, { type: 'reinstate', by: 'MOA-1', officerId: id }).state;
  s = run(s, { type: 'relieve', by: 'MOA-1', officerId: id, orderNo: 'R-1' }).state;
  assert.equal(officersOf(s, 'BD50100031').uao, null);
  assert.deepEqual(s.log.map((e) => e.action), ['appoint', 'activate', 'suspend', 'reinstate', 'relieve']);
  assert.equal(registryIntact(s.log), true);
  const tampered = s.log.map((e, i) => (i === 2 ? { ...e, note: 'nothing' } : e));
  assert.equal(registryIntact(tampered), false);
  assert.equal(registryIntact(s.log.slice(1)), false);
});

test('coverage counts upazilas with an active officer per division; codes are stable and differ', () => {
  let r = run(base(), appointGodagari);
  const s = run(r.state, { type: 'activate', officerId: r.id, code: r.code }).state;
  const ups = [
    { code: 'BD50100031', kind: 'upazila', division: { en: 'Rajshahi' } },
    { code: 'BD30260018', kind: 'upazila', division: { en: 'Dhaka' } },
    { code: 'BD3026X', kind: 'city_corporation', division: { en: 'Dhaka' } },
  ];
  const c = coverage(s, ups);
  assert.equal(c.filled, 1); assert.equal(c.total, 2);
  assert.deepEqual(c.byDivision.map((d) => [d.division.en, d.filled, d.total]), [['Rajshahi', 1, 1], ['Dhaka', 0, 1]]);
  assert.equal(inviteCode('x'), inviteCode('x'));
  assert.notEqual(inviteCode('x'), inviteCode('y'));
});
