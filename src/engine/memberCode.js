// A member code for every account, readable like a token and printed with a QR: who (role), where (district and
// upazila, by name and by their BBS geocode), which one (a serial within that upazila and role), whose (a short form
// of the person's or organisation's English name) and a check character that catches a mistyped code.
//
//   CS-DHK26-DHM14-0007-MCS-Q
//   │  │     │     │    │   └ check character (SHA-256 of the rest, base 36)
//   │  │     │     │    └ short form of the name: "Ma Cold Storage" → MCS
//   │  │     │     └ serial within this upazila and role, 0001 upward
//   │  │     └ upazila: three letters of its English name + its BBS upazila code (Dhamrai, 14)
//   │  └ district: three letters + its BBS district code (Dhaka, 26)
//   └ role: FR farmer, CS cold storage, BY buyer, SL seller, TD truck driver, BK bank
//
// Pure and tested (memberCode.test.js). The code is an identifier, never a proof: anyone can read it off a QR, and
// only the upazila office's approval (engine/accounts.js) says the details behind it were checked.
import upazilasBd from '../data/region/upazilas_bd.json' with { type: 'json' };
import { sha256Hex } from './ledgers.js';

export const ROLE_PREFIX = { farmer: 'FR', coldstore: 'CS', buyer: 'BY', seller: 'SL', driver: 'TD', bank: 'BK', coop: 'CP' };
const PREFIX_ROLE = Object.fromEntries(Object.entries(ROLE_PREFIX).map(([k, v]) => [v, k]));
const UNITS = new Map((upazilasBd?.upazilas ?? []).map((u) => [u.id, u]));

// Three letters for a place: the first letter, then the next consonants (Dhaka → DHK, Dhamrai → DHM, Rajshahi → RJS).
export function abbr3(en) {
  const s = String(en ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (!s) return 'XXX';
  let out = s[0];
  for (const c of s.slice(1)) { if (out.length === 3) break; if (!'AEIOU'.includes(c)) out += c; }
  for (const c of s.slice(1)) { if (out.length === 3) break; if ('AEIOU'.includes(c)) out += c; }
  return out.padEnd(3, 'X');
}

// Initials of the English name, up to three ("Ma Cold Storage" → MCS, "Abdul Karim" → AK); words like "Ltd" are skipped.
const SKIP = new Set(['LTD', 'LIMITED', 'PLC', 'MD', 'MST', 'MOST', 'AND', 'OF', 'THE', 'CO']);
export function nameShort(name) {
  const words = String(name ?? '').toUpperCase().replace(/[^A-Z ]/g, ' ').split(/\s+/).filter((w) => w && !SKIP.has(w));
  if (!words.length) return 'X';
  if (words.length === 1) return words[0].slice(0, 3);
  return words.slice(0, 3).map((w) => w[0]).join('');
}

const two = (code, tail) => { const d = String(code ?? '').replace(/\D/g, ''); return d ? d.slice(tail).padStart(2, '0').slice(-2) : '00'; };
// BBS upazila geocode BD + division(2) + district(2) + 4 digits: an upazila's own number is the last two (BD30260014 → 14);
// a city corporation's ends in 00 and its number is the two before (BD30262500 → 25).
const upzCode = (code) => { const d = String(code ?? '').replace(/\D/g, ''); const last = d.slice(-2); return last === '00' && d.length >= 4 ? d.slice(-4, -2) : two(d, -2); };

// Where an upazila sits, from the national list (495 upazilas + 12 city corporations, BBS geocodes).
export function placeOf(upazilaId) {
  const u = UNITS.get(upazilaId);
  if (!u) return null;
  return {
    district: { en: u.district?.en ?? '', bn: u.district?.bn ?? '', code: two(u.district?.code, -2) },
    upazila: { en: u.en, bn: u.bn ?? u.en, code: upzCode(u.code) },
  };
}

const check = (body) => (parseInt(sha256Hex(`agros-member|${body}`).slice(0, 8), 16) % 36).toString(36).toUpperCase();

export function memberCode({ role, upazila, name, serial }) {
  const p = placeOf(upazila);
  const prefix = ROLE_PREFIX[role];
  const n = Math.trunc(Number(serial));
  if (!p || !prefix || !(n >= 1 && n <= 9999)) return null;
  const body = `${prefix}-${abbr3(p.district.en)}${p.district.code}-${abbr3(p.upazila.en)}${p.upazila.code}-${String(n).padStart(4, '0')}-${nameShort(name)}`;
  return `${body}-${check(body)}`;
}

const PATTERN = /^(FR|CS|BY|SL|TD|BK|CP)-([A-Z]{3})(\d{2})-([A-Z]{3})(\d{2})-(\d{4})-([A-Z]{1,3})-([0-9A-Z])$/;
// Read a code back: its parts, and whether the check character fits (a typo or an edited code fails).
export function readMemberCode(code) {
  const c = String(code ?? '').trim().toUpperCase();
  const m = PATTERN.exec(c);
  if (!m) return { ok: false, reason: 'format' };
  const body = c.slice(0, c.lastIndexOf('-'));
  if (check(body) !== m[8]) return { ok: false, reason: 'check' };
  return { ok: true, code: c, role: PREFIX_ROLE[m[1]], district: m[2], districtCode: m[3], upazila: m[4], upazilaCode: m[5], serial: Number(m[6]), name: m[7] };
}

// The next serial for a role in an upazila: one more than the highest already given there.
export function nextSerial(codes = [], role, upazila) {
  const head = memberCode({ role, upazila, name: 'X', serial: 1 });
  if (!head) return 1;
  const prefix = head.split('-').slice(0, 3).join('-');
  let max = 0;
  for (const c of codes) { const r = readMemberCode(c); if (r.ok && c.startsWith(prefix)) max = Math.max(max, r.serial); }
  return max + 1;
}

// What the QR on the member card holds: the code and the account id, nothing personal (no phone, NID or birth date).
export const memberQrText = (code, accountId) => `AGROS-MEMBER:${code}:${accountId}`;
