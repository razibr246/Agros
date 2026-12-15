import { test } from 'node:test';
import assert from 'node:assert/strict';
import upazilasBd from '../data/region/upazilas_bd.json' with { type: 'json' };
import { abbr3, nameShort, memberCode, readMemberCode, nextSerial, placeOf, memberQrText } from './memberCode.js';

test('places and names shorten to letters', () => {
  assert.equal(abbr3('Dhaka'), 'DHK');
  assert.equal(abbr3('Dhamrai'), 'DHM');
  assert.equal(abbr3('Rajshahi'), 'RJS');
  assert.equal(nameShort('Ma Cold Storage'), 'MCS');
  assert.equal(nameShort('Abdul Karim'), 'AK');
  assert.equal(nameShort('Md. Rahim Uddin'), 'RU');
  assert.equal(nameShort('করিম'), 'X');
});

test('the code carries role, district and upazila with their BBS codes, a serial, the name and a check', () => {
  const c = memberCode({ role: 'coldstore', upazila: 'dhaka-dhamrai', name: 'Ma Cold Storage', serial: 7 });
  assert.match(c, /^CS-DHK26-DHM14-0007-MCS-[0-9A-Z]$/);
  const r = readMemberCode(c.toLowerCase());
  assert.equal(r.ok, true);
  assert.equal(r.role, 'coldstore');
  assert.equal(r.serial, 7);
  assert.deepEqual(placeOf('dhaka-dhaka-north-city-corporation').upazila.code, '25');
});

test('a mistyped or edited code fails its check', () => {
  const c = memberCode({ role: 'farmer', upazila: 'dhaka-dhamrai', name: 'Rahim Uddin', serial: 42 });
  assert.equal(readMemberCode(c.replace('0042', '0043')).reason, 'check');
  assert.equal(readMemberCode('FR-DHK-DHM-42').reason, 'format');
  assert.equal(memberCode({ role: 'farmer', upazila: 'nowhere', name: 'A', serial: 1 }), null);
  assert.equal(memberCode({ role: 'officer', upazila: 'dhaka-dhamrai', name: 'A', serial: 1 }), null);
});

test('every one of the 507 upazilas and city corporations gets its own place part', () => {
  const seen = new Set();
  for (const u of upazilasBd.upazilas) seen.add(memberCode({ role: 'farmer', upazila: u.id, name: 'A', serial: 1 }).split('-').slice(1, 3).join('-'));
  assert.equal(seen.size, upazilasBd.upazilas.length);
});

test('serials count up per role and upazila', () => {
  const a = memberCode({ role: 'driver', upazila: 'dhaka-dhamrai', name: 'A', serial: 1 });
  const b = memberCode({ role: 'driver', upazila: 'dhaka-dhamrai', name: 'B', serial: 2 });
  const other = memberCode({ role: 'driver', upazila: 'dhaka-savar', name: 'C', serial: 9 });
  assert.equal(nextSerial([a, b, other, null], 'driver', 'dhaka-dhamrai'), 3);
  assert.equal(nextSerial([a, b], 'farmer', 'dhaka-dhamrai'), 1);
});

test('the QR holds the code and the account id, nothing personal', () => {
  assert.equal(memberQrText('FR-DHK26-DHM14-0001-RU-X', 'AC-1'), 'AGROS-MEMBER:FR-DHK26-DHM14-0001-RU-X:AC-1');
});
