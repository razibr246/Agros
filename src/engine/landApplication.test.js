import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  normDigits, normPhone, validateAccount, validateApplication, applicationId, isApplicationId, buildApplication, applyAction,
  allowedActions, auditIntact, verifyApplication, insideLatLonRing, STATUS, officeStats,
} from './landApplication.js';

const godagari = JSON.parse(readFileSync(new URL('../data/geo/godagari_boundary.json', import.meta.url)));
// A ~30 m square field inside Godagari, near Deopara (24.4162, 88.491), as GeoJSON [lon, lat].
const sq = (lat, lon, d = 0.00027) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] });
const field = sq(24.4162, 88.491);
const form = { upazila: 'godagari', union: 'Deopara', mouza: 'দেওপাড়া', jl: '৪২', dag: '১২৩৪', khatian: '৫৬', survey: 'RS', declaredDec: '22', boundary: field, boundarySource: 'drawn', consent: true };
const farmer = { id: 'acc1', role: 'farmer', name: 'Rahim' };
const officer = { id: 'uao1', role: 'officer', upazila: 'godagari' };
const ctx = (others = []) => ({ upazilaRing: godagari.ring, unionCentre: { lat: 24.4162, lon: 88.491 }, others });

test('Bangla digits and phone numbers are normalised', () => {
  assert.equal(normDigits(' ১২৩৪ '), '1234');
  assert.equal(normPhone('০১৭১১-২২৩৩৪৪'), '+8801711223344');
  assert.equal(normPhone('+8801911223344'), '+8801911223344');
  assert.equal(normPhone('01211223344'), null);
});

test('account validation names each bad field', () => {
  const bad = validateAccount({ name: 'A', email: 'x', phone: '123', upazila: '', consent: false });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['consent', 'email', 'name', 'phone', 'union', 'upazila']);
  const ok = validateAccount({ name: ' Rahim  Uddin ', email: 'R@x.org', upazila: 'godagari', union: 'Deopara', consent: true, role: 'farmer' }, { upazilas: ['godagari'], unions: [{ id: 'Deopara', upazila: 'godagari' }] });
  assert.ok(ok.ok); assert.equal(ok.value.name, 'Rahim Uddin'); assert.equal(ok.value.email, 'r@x.org');
});

test('request ids carry a check letter that catches typing mistakes', () => {
  const id = applicationId(2026, 42);
  assert.match(id, /^SL-2026-00042-[A-Z]$/);
  assert.ok(isApplicationId(id)); assert.ok(isApplicationId(id.toLowerCase()));
  assert.ok(!isApplicationId(id.replace('00042', '00043')));
});

test('a submitted application goes to the chosen upazila office with a chained audit log', () => {
  const v = validateApplication(form);
  assert.ok(v.ok, JSON.stringify(v.errors));
  assert.equal(v.value.dag, '1234');
  const app = buildApplication(farmer, v.value, { id: applicationId(2026, 1), at: '2026-12-03T10:00:00Z' });
  assert.equal(app.officeUpazila, 'godagari'); assert.equal(app.status, 'submitted');
  assert.ok(auditIntact(app.audit));
  assert.ok(Math.abs(app.measuredDec - 22) < 3, `measured ${app.measuredDec}`);
});

test('officers act only in their own upazila, reasons are required, and no status claims ownership', () => {
  const app = buildApplication(farmer, validateApplication(form).value, { id: 'X', at: 't0' });
  assert.deepEqual(allowedActions(app, { ...officer, upazila: 'dhamrai' }), []);
  assert.equal(applyAction(app, { action: 'confirm', actor: { ...officer, upazila: 'dhamrai' }, at: 't1' }).ok, false);
  assert.equal(applyAction(app, { action: 'reject', actor: officer, reason: '', at: 't1' }).ok, false);
  assert.equal(applyAction(app, { action: 'confirm', actor: officer, at: 't1' }).ok, false, 'confirm needs review first');
  const r1 = applyAction(app, { action: 'start_review', actor: officer, at: 't1' });
  const r2 = applyAction(r1.app, { action: 'request_info', actor: officer, reason: 'Please add the khatian copy', at: 't2' });
  assert.equal(r2.app.status, 'info_required');
  assert.equal(applyAction(r2.app, { action: 'reply', actor: { id: 'someone-else', role: 'farmer' }, reason: 'here it is', at: 't3' }).ok, false);
  const r3 = applyAction(r2.app, { action: 'reply', actor: farmer, reason: 'Added the copy', at: 't3' });
  const r4 = applyAction(r3.app, { action: 'confirm', actor: officer, at: 't4' });
  assert.equal(r4.app.status, 'confirmed');
  assert.equal(r4.app.audit.length, 5); assert.ok(auditIntact(r4.app.audit));
  const tampered = r4.app.audit.map((e, i) => (i === 2 ? { ...e, reason: 'edited' } : e));
  assert.ok(!auditIntact(tampered));
  for (const s of Object.values(STATUS)) assert.ok(!/\bowns?\b|\bownership granted|মালিক$/i.test(s.en));
  assert.match(STATUS.confirmed.en, /not ownership/);
});

test('the verifier scores only the checks it can run and shows the rest as not available', () => {
  const app = buildApplication(farmer, validateApplication(form).value, { id: 'A1', at: 't0' });
  const v = verifyApplication(app, ctx());
  const by = Object.fromEntries(v.checks.map((c) => [c.id, c.status]));
  assert.equal(by.V1_GEOMETRY, 'pass'); assert.equal(by.V3_IN_UPAZILA, 'pass'); assert.equal(by.V9_CADASTRAL, 'unavailable'); assert.equal(by.V10_DOCUMENTS, 'unavailable');
  assert.ok(v.coverage < 1 && v.coverage > 0.5);
  assert.ok(v.score >= 85, `score ${v.score}`); assert.equal(v.band, 'consistent');
  for (const c of v.checks) assert.ok(c.evidence.bn && c.evidence.en);
});

test('wrong upazila, wrong size, overlap and duplicate dag are caught', () => {
  const far = buildApplication(farmer, validateApplication({ ...form, boundary: sq(23.81, 90.41), declaredDec: '80' }).value, { id: 'F', at: 't' });
  const vf = verifyApplication(far, ctx());
  assert.equal(vf.checks.find((c) => c.id === 'V3_IN_UPAZILA').status, 'fail');
  assert.equal(vf.checks.find((c) => c.id === 'V2_AREA').status, 'fail');
  const a = buildApplication(farmer, validateApplication(form).value, { id: 'A', at: 't' });
  const b = buildApplication({ id: 'acc2', name: 'B', role: 'farmer' }, validateApplication({ ...form, boundary: sq(24.41625, 88.49105) }).value, { id: 'B', at: 't' });
  const vb = verifyApplication(b, ctx([a]));
  assert.equal(vb.checks.find((c) => c.id === 'V6_OVERLAP').status, 'fail');
  assert.equal(vb.checks.find((c) => c.id === 'V7_DUPLICATE_CLAIM').status, 'fail');
  assert.equal(vb.band, 'conflict');
  assert.equal(verifyApplication(b, ctx([{ ...a, status: 'rejected' }])).band === 'conflict', false);
});

test('point in ring and office stats', () => {
  assert.ok(insideLatLonRing(0.5, 0.5, [[0, 0], [0, 1], [1, 1], [1, 0]]));
  assert.ok(!insideLatLonRing(2, 0.5, [[0, 0], [0, 1], [1, 1], [1, 0]]));
  assert.equal(officeStats([{ status: 'submitted' }, { status: 'confirmed' }]).open, 1);
});

test('officer helpers: waiting days, overdue, a suggested next step and a referral note', async () => {
  const { ageDays, overdue, suggestNext, referralNote, WAIT_TARGET_DAYS } = await import('./landApplication.js');
  const app = buildApplication(farmer, validateApplication(form).value, { id: 'A', at: '2026-12-01T00:00:00Z' });
  const now = Date.parse('2026-12-11T00:00:00Z');
  assert.equal(ageDays(app, now), 10); assert.equal(overdue(app, now), 10 > WAIT_TARGET_DAYS);
  assert.equal(suggestNext(app, verifyApplication(app, ctx())).action, 'start_review');
  const b = buildApplication({ id: 'acc2', name: 'B', role: 'farmer' }, validateApplication({ ...form, boundary: sq(24.41625, 88.49105) }).value, { id: 'B', at: 't' });
  const vb = verifyApplication(b, ctx([app]));
  assert.equal(suggestNext(b, vb).action, 'refer', 'a clash is never suggested for confirming');
  const far = buildApplication(farmer, validateApplication({ ...form, boundary: sq(23.81, 90.41) }).value, { id: 'F', at: 't' });
  assert.equal(suggestNext(far, verifyApplication(far, ctx())).action, 'request_info');
  const note = referralNote(b, vb, { office: 'Godagari' });
  assert.match(note, /does not decide ownership/); assert.match(note, /V6_OVERLAP/);
  assert.equal(suggestNext({ ...app, status: 'confirmed' }, verifyApplication(app, ctx())), null);
});

test('four boundaries (চৌহদ্দি): sides from the drawn field, neighbours agree or dispute, office acts on a dispute', async () => {
  const { fieldSides, addWitness, neighbourSummary, suggestNext: next, referralNote: note } = await import('./landApplication.js');
  // A right triangle with its long leg along the south: no north side, the hypotenuse faces north-west.
  const tri = { type: 'Polygon', coordinates: [[[88.491, 24.4162], [88.4915, 24.4162], [88.491, 24.4165], [88.491, 24.4162]]] };
  const sides = Object.fromEntries(fieldSides(tri).map((s) => [s.side, s.lengthM]));
  assert.ok(sides.south > 45 && sides.south < 55, `south ${sides.south}`);
  assert.ok(sides.west > 30 && sides.west < 36, `west ${sides.west}`);
  assert.equal(sides.east, undefined, 'the hypotenuse faces north-east, not east');
  const chauhaddi = [{ side: 'north', kind: 'neighbour', name: 'Karim Sheikh' }, { side: 'east', kind: 'road', name: 'Union road' }, { side: 'south', kind: 'neighbour', name: 'Selina Begum' }, { side: 'west', kind: 'nonsense' }];
  const v = validateApplication({ ...form, chauhaddi });
  assert.equal(v.value.chauhaddi.length, 3, 'unknown kinds are dropped');
  let app = buildApplication(farmer, v.value, { id: 'N1', at: 't0' });
  assert.equal(verifyApplication(app, ctx()).checks.find((c) => c.id === 'V11_NEIGHBOURS').status, 'warn');
  // the applicant cannot witness; a road cannot be witnessed; a dispute needs a reason; an outside officer cannot record
  assert.equal(addWitness(app, { side: 'north', says: 'agree', via: 'account', name: 'Rahim', actor: farmer, at: 't1' }).ok, false);
  assert.equal(addWitness(app, { side: 'east', says: 'agree', via: 'officer_call', name: 'X Y', actor: officer, at: 't1' }).ok, false);
  assert.equal(addWitness(app, { side: 'south', says: 'disagree', via: 'officer_call', name: 'Selina Begum', note: '', actor: officer, at: 't1' }).ok, false);
  assert.equal(addWitness(app, { side: 'north', says: 'agree', via: 'in_person', name: 'Karim', actor: { ...officer, upazila: 'dhamrai' }, at: 't1' }).ok, false);
  app = addWitness(app, { side: 'north', says: 'agree', via: 'account', name: 'Karim Sheikh', actor: { id: 'acc9', role: 'farmer' }, at: 't1' }).app;
  app = addWitness(app, { side: 'south', says: 'disagree', via: 'officer_call', name: 'Selina Begum', note: 'Bund moved 2 m into my field last Boro', actor: officer, at: 't2' }).app;
  assert.ok(auditIntact(app.audit));
  assert.deepEqual([neighbourSummary(app).agreed, neighbourSummary(app).disputed], [1, 1]);
  const ver = verifyApplication(app, ctx());
  assert.equal(ver.checks.find((c) => c.id === 'V11_NEIGHBOURS').status, 'fail');
  assert.notEqual(ver.band, 'conflict', 'a disputed bund is a field question, not a clash with another application');
  assert.equal(next(app, ver).action, 'schedule_inspection');
  assert.match(note(app, ver, { office: 'Godagari' }), /DISPUTED \(Selina Begum/);
  // a later answer on the same side replaces the earlier one
  app = addWitness(app, { side: 'south', says: 'agree', via: 'in_person', name: 'Selina Begum', note: 'Walked it together', actor: officer, at: 't3' }).app;
  assert.equal(verifyApplication(app, ctx()).checks.find((c) => c.id === 'V11_NEIGHBOURS').status, 'pass');
});

test('a failed check never ends as "everything is consistent", however high the score', () => {
  const v = validateApplication({ ...form, declaredDec: '1' }).value;
  const app = buildApplication(farmer, v, { id: applicationId(2026, 77), at: '2026-12-24T00:00:00Z' });
  const r = verifyApplication(app, ctx());
  assert.equal(r.checks.find((c) => c.id === 'V2_AREA').status, 'fail');
  assert.notEqual(r.band, 'consistent');
});

test('V6: every part of a field is compared, crossing fields count, neighbours and islands do not', () => {
  const box = (x, y, w = 1, h = 1) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]].map(([a, b]) => [88.49 + a / 1000, 24.41 + b / 1000]);
  const poly = (...rings) => ({ type: 'Polygon', coordinates: rings }), multi = (...p) => ({ type: 'MultiPolygon', coordinates: p.map((r) => [r]) });
  const app = (id, boundary, dag) => buildApplication(farmer, validateApplication({ ...form, dag, boundary }).value, { id, at: '2026-12-25T00:00:00Z' });
  const clash = (a, b) => verifyApplication(app('A', a, '1'), { others: [app('B', b, '2')] }).checks.find((c) => c.id === 'V6_OVERLAP').status === 'fail';
  const field = poly(box(0, 0));
  assert.ok(clash(multi(box(50, 50, 0.01, 0.01), box(0.2, 0.2)), field), 'a decoy first part hides nothing');
  assert.ok(clash(field, multi(box(50, 50, 0.01, 0.01), box(0.2, 0.2))), 'nor in the other application');
  assert.ok(clash(poly(box(-1, 0.4, 3, 0.2)), field), 'a strip across it, with no corner inside');
  assert.ok(clash(poly(box(0, 0)), field), 'the same field twice');
  assert.ok(clash(poly(box(0.5, 0)), field), 'half over the next one, along the same bund');
  assert.ok(!clash(poly(box(1, 0)), field) && !clash(poly(box(0, 1)), field), 'fields that share a bund do not clash');
  assert.ok(!clash(poly(box(5, 5)), field));
  assert.ok(!clash(poly(box(-2, -2, 5, 5), box(-1, -1, 3, 3)), field), 'a field inside the hole of another');
});
