// Land applications (SmartLand): a farmer files the details of a field they farm, the app checks what it can check,
// and the upazila agriculture office reviews it. Pure functions, no React, used by the browser demo and by api/land.js.
//
// Honest scope, kept in every function below:
// - Nothing here decides who owns land. "Confirmed" means the office confirmed the AGRICULTURAL details (where the
//   field is, its size, what it grows). Ownership is the land authority's (AC Land / land record office) business, so
//   the office can only refer that question to them.
// - The app has no authorised cadastral data (mouza maps, khatian records) and no document reader. Mouza, JL, dag and
//   khatian are recorded as the farmer's own claim; the checks that would need those records say "not available" and
//   are left out of the score, never guessed. The score is over the checks that could run, with their coverage shown.
// - The verifier is a fixed set of rules with evidence for each result, not a language model's opinion.

import { measure, checkBoundary, selfIntersects, polygonsOf, labelPoint, UNIT_M2, distanceM, inverse, openRing } from './landgeom.js';
import { normDigits, SURVEY_TYPES, LAND_ID_RULES } from './landIds.js';

// ---------------------------------------------------------------- text and numbers

export { normDigits, SURVEY_TYPES };

// ---------------------------------------------------------------- accounts

export const ROLES = ['farmer', 'officer'];
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8}$/; // Bangladesh mobile: 01 then operator digit 3–9, 11 digits in all

export function normPhone(v) {
  const d = normDigits(v).replace(/[\s-]/g, '');
  if (!BD_MOBILE.test(d)) return null;
  return `+880${d.slice(-10)}`;
}

const msg = (bn, en) => ({ bn, en });

/** Checks a new account. Returns { ok, errors: { field: {bn,en} }, value } with the cleaned values. */
export function validateAccount(input = {}, { upazilas = null, unions = null } = {}) {
  const errors = {};
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim();
  const email = String(input.email ?? '').trim().toLowerCase();
  const phone = input.phone ? normPhone(input.phone) : null;
  const role = ROLES.includes(input.role) ? input.role : 'farmer';
  if (name.length < 2 || name.length > 80) errors.name = msg('পুরো নাম লিখুন (২–৮০ অক্ষর)।', 'Enter your full name (2–80 characters).');
  if (!EMAIL.test(email)) errors.email = msg('সঠিক ইমেইল লিখুন।', 'Enter a valid email address.');
  if (input.phone && !phone) errors.phone = msg('বাংলাদেশের মোবাইল নম্বর লিখুন (০১৩–০১৯ দিয়ে শুরু, ১১ অঙ্ক)।', 'Enter a Bangladesh mobile number (starts 013–019, 11 digits).');
  if (!input.upazila || (upazilas && !upazilas.includes(input.upazila))) errors.upazila = msg('আপনার উপজেলা বেছে নিন।', 'Choose your upazila.');
  if (role === 'farmer' && unions && input.union && !unions.some((u) => u.id === input.union && u.upazila === input.upazila)) errors.union = msg('এই উপজেলার একটি ইউনিয়ন বেছে নিন।', 'Choose a union in this upazila.');
  if (role === 'farmer' && !input.union) errors.union = msg('আপনার ইউনিয়ন বেছে নিন।', 'Choose your union.');
  if (!input.consent) errors.consent = msg('তথ্য রাখার সম্মতি দিন।', 'Agree to us keeping these details.');
  return { ok: !Object.keys(errors).length, errors, value: { name, email, phone, role, upazila: input.upazila ?? null, union: role === 'farmer' ? input.union ?? null : null } };
}

// ---------------------------------------------------------------- application ids and fields

/** Request id: SL-<year>-<5 digits>-<check letter>. The check letter catches a mistyped id when a farmer tracks it. */
export function applicationId(year, seq) {
  const body = `${year}${String(seq).padStart(5, '0')}`;
  let s = 0;
  for (let i = 0; i < body.length; i++) s = (s * 31 + body.charCodeAt(i)) % 23;
  return `SL-${year}-${String(seq).padStart(5, '0')}-${'ABCDEFGHJKLMNPQRSTUVWXY'[s]}`;
}
export function isApplicationId(id) {
  const m = /^SL-(\d{4})-(\d{5})-([A-Z])$/.exec(String(id ?? '').trim().toUpperCase());
  return !!m && applicationId(+m[1], +m[2]) === `SL-${m[1]}-${m[2]}-${m[3]}`;
}

// Identifier formats are kept loose on purpose (they vary by district and survey); these only catch typing mistakes.
const ID_RULES = LAND_ID_RULES;

/** Cleans and checks the farmer's form. Returns { ok, errors, value }. */
export function validateApplication(form = {}) {
  const errors = {};
  const v = {
    upazila: form.upazila ?? null, union: form.union ?? null,
    mouza: String(form.mouza ?? '').replace(/\s+/g, ' ').trim(),
    jl: normDigits(form.jl), sheet: normDigits(form.sheet), dag: normDigits(form.dag).replace(/\s/g, ''), khatian: normDigits(form.khatian),
    survey: SURVEY_TYPES[form.survey] ? form.survey : null,
    declaredDec: Number(normDigits(form.declaredDec)),
    crop: form.crop ?? null, boundary: form.boundary ?? null, boundarySource: form.boundarySource ?? null, gpsAccM: form.gpsAccM ?? null,
    docs: Array.isArray(form.docs) ? form.docs.slice(0, 5).map((d) => ({ name: String(d.name ?? '').slice(0, 120), size: Number(d.size) || 0, sha256: d.sha256 ?? null })) : [],
    chauhaddi: cleanChauhaddi(form.chauhaddi),
    consent: !!form.consent,
  };
  if (!v.upazila) errors.upazila = msg('উপজেলা বেছে নিন।', 'Choose the upazila.');
  if (!v.union) errors.union = msg('ইউনিয়ন বেছে নিন।', 'Choose the union.');
  for (const [k, r] of Object.entries(ID_RULES)) {
    if (!v[k] && r.optional) continue;
    if (!r.re.test(v[k])) errors[k] = msg(`${r.label.bn} ঠিকমতো লিখুন।`, `Check the ${r.label.en.toLowerCase()}.`);
  }
  if (!v.survey) errors.survey = msg('জরিপের ধরন বেছে নিন।', 'Choose the survey type.');
  if (!(v.declaredDec > 0 && v.declaredDec < 100000)) errors.declaredDec = msg('জমির পরিমাণ শতকে লিখুন।', 'Enter the land area in decimals.');
  if (!v.boundary) errors.boundary = msg('মানচিত্রে জমির সীমানা আঁকুন বা জিপিএস দিয়ে হাঁটুন।', 'Draw the field boundary on the map or walk it with GPS.');
  else if (!checkBoundary(v.boundary).ok) errors.boundary = msg('সীমানাটি ঠিক নয়; আবার আঁকুন।', 'The boundary is not valid; draw it again.');
  if (!v.consent) errors.consent = msg('সম্মতি দিন।', 'Give your consent.');
  return { ok: !Object.keys(errors).length, errors, value: v };
}

// ---------------------------------------------------------------- status and actions

// Labels say what the office did, never that anyone owns land.
export const STATUS = {
  submitted: { bn: 'জমা হয়েছে', en: 'Submitted', tone: 'sky' },
  pending_review: { bn: 'অফিসের পর্যালোচনায়', en: 'Under office review', tone: 'amber' },
  info_required: { bn: 'আরও তথ্য লাগবে', en: 'More information needed', tone: 'amber' },
  field_inspection: { bn: 'মাঠ পরিদর্শন নির্ধারিত', en: 'Field visit scheduled', tone: 'violet' },
  confirmed: { bn: 'কৃষি তথ্য নিশ্চিত (মালিকানা নয়)', en: 'Farming details confirmed (not ownership)', tone: 'green' },
  referred: { bn: 'ভূমি অফিসে পাঠানো হয়েছে', en: 'Referred to the land office', tone: 'violet' },
  rejected: { bn: 'গ্রহণ করা হয়নি', en: 'Not accepted', tone: 'red' },
  withdrawn: { bn: 'প্রত্যাহার করা হয়েছে', en: 'Withdrawn', tone: 'gray' },
};
export const OPEN = new Set(['submitted', 'pending_review', 'info_required', 'field_inspection']);

// action -> { who may take it, from which statuses, the status it leads to, whether a reason is required }
export const ACTIONS = {
  start_review: { role: 'officer', from: ['submitted'], to: 'pending_review', label: msg('পর্যালোচনা শুরু', 'Start review') },
  request_info: { role: 'officer', from: ['submitted', 'pending_review', 'field_inspection'], to: 'info_required', reason: true, label: msg('তথ্য চাই', 'Ask for information') },
  schedule_inspection: { role: 'officer', from: ['submitted', 'pending_review', 'info_required'], to: 'field_inspection', reason: true, label: msg('মাঠ পরিদর্শন', 'Schedule field visit') },
  confirm: { role: 'officer', from: ['pending_review', 'field_inspection'], to: 'confirmed', label: msg('কৃষি তথ্য নিশ্চিত', 'Confirm farming details') },
  refer: { role: 'officer', from: ['submitted', 'pending_review', 'field_inspection', 'info_required'], to: 'referred', reason: true, label: msg('ভূমি অফিসে পাঠান', 'Refer to land office') },
  reject: { role: 'officer', from: ['submitted', 'pending_review', 'field_inspection', 'info_required'], to: 'rejected', reason: true, label: msg('গ্রহণ নয়', 'Reject') },
  reply: { role: 'farmer', from: ['info_required'], to: 'pending_review', reason: true, label: msg('উত্তর দিন', 'Reply') },
  withdraw: { role: 'farmer', from: ['submitted', 'pending_review', 'info_required'], to: 'withdrawn', label: msg('প্রত্যাহার', 'Withdraw') },
};

export function allowedActions(app, actor) {
  if (!app || !actor) return [];
  return Object.entries(ACTIONS).filter(([, a]) => a.role === actor.role && a.from.includes(app.status) && canAct(app, actor)).map(([k]) => k);
}

/** Jurisdiction: an officer acts only on their own upazila's applications; a farmer only on their own. */
export function canAct(app, actor) {
  if (actor.role === 'officer') return !!actor.upazila && actor.upazila === app.officeUpazila;
  if (actor.role === 'farmer') return !!actor.id && actor.id === app.applicantId;
  return false;
}
export const canSee = canAct;

// Audit entries are chained: each carries a checksum of the one before, so a removed or edited entry shows. In the
// browser demo this is FNV-1a (tamper-evident, not secure); the server stores the same chain with SHA-256.
export function chainSum(prev, entry) {
  const s = `${prev}|${entry.seq}|${entry.at}|${entry.by}|${entry.role}|${entry.action}|${entry.from}|${entry.to}|${entry.reason ?? ''}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
export function auditIntact(audit = []) {
  let prev = '0';
  for (const e of audit) { if (e.sum !== chainSum(prev, e)) return false; prev = e.sum; }
  return true;
}
function addAudit(app, e) {
  const prev = app.audit?.at(-1)?.sum ?? '0';
  const entry = { seq: (app.audit?.length ?? 0) + 1, ...e };
  return [...(app.audit ?? []), { ...entry, sum: chainSum(prev, entry) }];
}

export { addAudit };
/** Builds a submitted application from a checked form. Routing: it goes to the office of the upazila chosen. */
export function buildApplication(account, value, { id, at }) {
  const m = measure(value.boundary);
  const app = {
    id, applicantId: account.id, applicantName: account.name, applicantPhone: account.phone ?? null,
    officeUpazila: value.upazila, union: value.union,
    claim: { mouza: value.mouza, jl: value.jl, sheet: value.sheet || null, dag: value.dag, khatian: value.khatian, survey: value.survey },
    declaredDec: value.declaredDec, crop: value.crop, boundary: value.boundary, boundarySource: value.boundarySource, gpsAccM: value.gpsAccM,
    measuredDec: m ? m.areaM2 / UNIT_M2.decimal : null,
    ...(account.link ? { account: account.link } : {}),
    docs: value.docs, chauhaddi: value.chauhaddi ?? [], witnesses: [], status: 'submitted', createdAt: at, updatedAt: at, messages: [],
  };
  app.audit = addAudit(app, { at, by: account.id, role: 'farmer', action: 'submit', from: null, to: 'submitted' });
  return app;
}

/** Applies an action. Returns { ok: true, app } or { ok: false, error: {bn,en} }. Never mutates. */
export function applyAction(app, { action, actor, reason = '', at }) {
  const a = ACTIONS[action];
  if (!a) return { ok: false, error: msg('অজানা কাজ।', 'Unknown action.') };
  if (a.role !== actor?.role) return { ok: false, error: msg('এই কাজের অনুমতি নেই।', 'Not allowed for this role.') };
  if (!canAct(app, actor)) return { ok: false, error: msg('এই আবেদন আপনার এখতিয়ারে নয়।', 'This application is outside your jurisdiction.') };
  if (!a.from.includes(app.status)) return { ok: false, error: msg('এই অবস্থায় এটা করা যায় না।', 'Not possible in the current status.') };
  const why = String(reason ?? '').trim().slice(0, 500);
  if (a.reason && why.length < 5) return { ok: false, error: msg('কারণ লিখুন (অন্তত ৫ অক্ষর)।', 'Write a reason (at least 5 characters).') };
  const next = { ...app, status: a.to, updatedAt: at };
  if (why) next.messages = [...(app.messages ?? []), { at, by: actor.role, text: why, action }];
  next.audit = addAudit(app, { at, by: actor.id ?? `UAO-${actor.upazila}`, role: actor.role, action, from: app.status, to: a.to, reason: why || null });
  return { ok: true, app: next };
}

// ---------------------------------------------------------------- the verifier

export const AREA_TOLERANCE = 0.15; // declared vs drawn area: same rule as landgeom MISMATCH_SHARE
export const GPS_OK_M = 10, GPS_WARN_M = 25;
export const UNION_NEAR_KM = 8; // the field should be this close to the chosen union's centre (centres, not borders)

// lat/lon ring ([lat, lon] pairs, as in data/geo/*_boundary.json): ray casting on the plane, fine at upazila size.
export function insideLatLonRing(lat, lon, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const corners = (g) => polygonsOf(g).flatMap((p) => p[0] ?? []).map(([lon, lat]) => [lat, lon]);
const boxOf = (r) => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const boxesMeet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
/** Two edges that truly cross; sharing a corner or running along the same bund is not crossing. */
const crosses = (p, q, r, s) => side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0;
/** On the bund itself (within about a centimetre): two fields that share a bund do not overlap. */
const onEdge = ([x, y], r) => r.some(([ax, ay], i) => {
  const [bx, by] = r[(i + 1) % r.length], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) < 1e-7;
});
const latLon = (r) => r.map(([lon, lat]) => [lat, lon]);
/** One part of a field against one part of another: rings[0] is the edge, the rest are holes, which belong to nobody here. */
function partsOverlap(A, B) {
  if (!(A[0]?.length >= 3) || !(B[0]?.length >= 3)) return false;
  const ba = boxOf(A[0]), bb = boxOf(B[0]);
  if (!boxesMeet(ba, bb)) return false;
  const [ra, rb] = [A, B].map((x) => x.map(latLon));
  const within = (c, rings) => insideLatLonRing(c[0], c[1], rings[0]) && !rings.slice(1).some((h) => insideLatLonRing(c[0], c[1], h)) && !rings.some((r) => onEdge(c, r));
  const heart = (part, rings) => { const c = labelPoint({ type: 'Polygon', coordinates: [part[0]] }); return c && within(c, rings) ? [c] : []; }; // not when it falls in the part's own hole
  const points = (r, part, rings) => [...r, ...r.map((c, i) => { const n = r[(i + 1) % r.length]; return [(c[0] + n[0]) / 2, (c[1] + n[1]) / 2]; }), ...heart(part, rings)];
  if (points(ra[0], A, ra).some((c) => within(c, rb)) || points(rb[0], B, rb).some((c) => within(c, ra))) return true;
  const edges = (r, box) => r.map((p, i) => [p, r[(i + 1) % r.length]]).filter((e) => boxesMeet(boxOf(e), box));
  const ea = edges(A[0], bb), eb = edges(B[0], ba);
  return ea.some(([p, q]) => eb.some(([r, s]) => crosses(p, q, r, s)));
}
/** Every part of one field against every part of the other, so a stray first part cannot hide the rest. */
function overlaps(a, b) {
  const pb = polygonsOf(b);
  return polygonsOf(a).some((x) => pb.some((y) => partsOverlap(x, y)));
}

const check = (id, weight, status, bn, en, value = null) => ({ id, weight, status, evidence: { bn, en }, value });
const NOT_AVAILABLE = 'unavailable';

/**
 * Runs every rule on one application. `ctx`: { upazilaRing ([lat,lon][]), unionCentre ({lat,lon}), others (other
 * applications, any office) }. Returns { checks, score (0–100 over checks that ran, or null), coverage (0–1), band }.
 * pass = full weight, warn = half, fail = none; unavailable checks are left out of the score and shown as such.
 */
export function verifyApplication(app, ctx = {}) {
  const out = [];
  const g = app.boundary;
  const m = g ? measure(g) : null;
  const pts = g ? corners(g) : [];
  const centre = pts.length ? pts.reduce((a, [la, lo]) => [a[0] + la / pts.length, a[1] + lo / pts.length], [0, 0]) : null;

  // V1 geometry
  const cb = g ? checkBoundary(g) : { ok: false };
  const crossing = g && polygonsOf(g).some((p) => p.some(selfIntersects));
  out.push(cb.ok && !crossing
    ? check('V1_GEOMETRY', 2, 'pass', `সীমানা ঠিক আছে: ${pts.length}টি কোণ, কোনো দিক একে অপরকে কাটেনি।`, `Boundary is valid: ${pts.length} corners, no sides cross.`)
    : check('V1_GEOMETRY', 2, 'fail', 'সীমানা ঠিক নয় (কম কোণ বা দিক কাটাকাটি)।', 'Boundary is not valid (too few corners or crossing sides).'));

  // V2 area: declared vs measured from the drawn boundary (geodesic)
  if (m && app.declaredDec > 0) {
    const dec = m.areaM2 / UNIT_M2.decimal;
    const share = Math.abs(dec - app.declaredDec) / app.declaredDec;
    const st = share <= AREA_TOLERANCE ? 'pass' : share <= 2 * AREA_TOLERANCE ? 'warn' : 'fail';
    out.push(check('V2_AREA', 2, st, `আঁকা সীমানায় ${dec.toFixed(1)} শতক; লেখা হয়েছে ${app.declaredDec} শতক (পার্থক্য ${(share * 100).toFixed(0)}%, সীমা ${AREA_TOLERANCE * 100}%)।`,
      `Drawn boundary measures ${dec.toFixed(1)} decimals; ${app.declaredDec} declared (${(share * 100).toFixed(0)}% apart, limit ${AREA_TOLERANCE * 100}%).`, share));
  } else out.push(check('V2_AREA', 2, 'fail', 'আয়তন মাপা যায়নি।', 'Area could not be measured.'));

  // V3 inside the chosen upazila (real geoBoundaries ADM3 outline)
  if (ctx.upazilaRing?.length && pts.length) {
    const inside = pts.filter(([la, lo]) => insideLatLonRing(la, lo, ctx.upazilaRing)).length;
    const st = inside === pts.length ? 'pass' : inside > 0 ? 'warn' : 'fail';
    out.push(check('V3_IN_UPAZILA', 3, st, `${pts.length}টির মধ্যে ${inside}টি কোণ বেছে নেওয়া উপজেলার সীমানার ভেতরে (geoBoundaries / BBS ২০২০)।`,
      `${inside} of ${pts.length} corners lie inside the chosen upazila's boundary (geoBoundaries / BBS 2020).`, inside / pts.length));
  } else out.push(check('V3_IN_UPAZILA', 3, NOT_AVAILABLE, 'এই উপজেলার সীমানা মানচিত্র নেই।', 'No boundary map for this upazila.'));

  // V4 near the chosen union's centre (centres only: the app has no union borders)
  if (ctx.unionCentre && centre) {
    const km = distanceM([centre[0], centre[1]], [ctx.unionCentre.lat, ctx.unionCentre.lon]) / 1000;
    const st = km <= UNION_NEAR_KM ? 'pass' : km <= 2 * UNION_NEAR_KM ? 'warn' : 'fail';
    out.push(check('V4_NEAR_UNION', 1, st, `জমি বেছে নেওয়া ইউনিয়নের কেন্দ্র থেকে ${km.toFixed(1)} কিমি দূরে (সীমা ${UNION_NEAR_KM} কিমি; ইউনিয়নের সীমানা নয়, কেন্দ্র)।`,
      `Field is ${km.toFixed(1)} km from the chosen union's centre (limit ${UNION_NEAR_KM} km; centre, not union border).`, km));
  } else out.push(check('V4_NEAR_UNION', 1, NOT_AVAILABLE, 'ইউনিয়নের অবস্থান নেই।', 'No location for this union.'));

  // V5 how the boundary was captured
  if (app.boundarySource === 'gps' && Number.isFinite(app.gpsAccM)) {
    const st = app.gpsAccM <= GPS_OK_M ? 'pass' : app.gpsAccM <= GPS_WARN_M ? 'warn' : 'fail';
    out.push(check('V5_CAPTURE', 1, st, `জিপিএস দিয়ে হেঁটে নেওয়া, গড় নির্ভুলতা ±${Math.round(app.gpsAccM)} মি।`, `Walked with GPS, average accuracy ±${Math.round(app.gpsAccM)} m.`, app.gpsAccM));
  } else if (app.boundarySource) {
    out.push(check('V5_CAPTURE', 1, 'warn', 'উপগ্রহ ছবিতে হাতে আঁকা; মাঠে মাপা নয়।', 'Drawn by hand on the satellite photo; not measured on the ground.'));
  } else out.push(check('V5_CAPTURE', 1, NOT_AVAILABLE, 'সীমানা কীভাবে নেওয়া হয়েছে জানা নেই।', 'How the boundary was captured is not known.'));

  // V6 overlap with another live application's field
  const others = (ctx.others ?? []).filter((o) => o.id !== app.id && o.boundary && !['rejected', 'withdrawn'].includes(o.status));
  const hit = g ? others.filter((o) => overlaps(g, o.boundary)) : [];
  out.push(hit.length
    ? check('V6_OVERLAP', 3, 'fail', `অন্য ${hit.length}টি আবেদনের জমির সাথে মিলে যায়: ${hit.map((o) => o.id).join(', ')}।`, `Overlaps ${hit.length} other application(s): ${hit.map((o) => o.id).join(', ')}.`, hit.map((o) => o.id))
    : check('V6_OVERLAP', 3, 'pass', `অন্য ${others.length}টি আবেদনের কোনোটির সাথে মেলে না।`, `No overlap with the ${others.length} other application(s) on file.`));

  // V7 same mouza + dag claimed by someone else
  const key = (c) => `${c.mouza.toLowerCase()}|${c.jl}|${c.dag}`;
  const dup = others.filter((o) => o.claim && key(o.claim) === key(app.claim) && o.applicantId !== app.applicantId);
  out.push(dup.length
    ? check('V7_DUPLICATE_CLAIM', 3, 'fail', `একই মৌজা, জে.এল. ও দাগ অন্য আবেদনেও আছে: ${dup.map((o) => o.id).join(', ')}।`, `The same mouza, JL and dag appear in another application: ${dup.map((o) => o.id).join(', ')}.`, dup.map((o) => o.id))
    : check('V7_DUPLICATE_CLAIM', 3, 'pass', 'একই মৌজা-দাগের অন্য কোনো আবেদন নেই।', 'No other application claims the same mouza and dag.'));

  // V8 identifier format
  const bad = Object.entries(ID_RULES).filter(([k, r]) => !(r.optional && !app.claim?.[k]) && !r.re.test(app.claim?.[k] ?? ''));
  out.push(bad.length
    ? check('V8_ID_FORMAT', 1, 'fail', `ভুল ধাঁচ: ${bad.map(([, r]) => r.label.bn).join(', ')}।`, `Wrong format: ${bad.map(([, r]) => r.label.en).join(', ')}.`)
    : check('V8_ID_FORMAT', 1, 'pass', 'মৌজা, জে.এল., দাগ ও খতিয়ানের ধাঁচ ঠিক আছে (রেকর্ডের সাথে মেলানো নয়)।', 'Mouza, JL, dag and khatian are well formed (not matched to any record).'));

  // V11 neighbours: the people the farmer named on each side (চৌহদ্দি) say whether the shared bund is right
  out.push(neighbourCheck(app));

  // V12 the plot the same farmer gave when opening the account (engine/accounts.js land), when there is one
  const own = app.account?.land;
  if (own && (own.dag || own.khatian)) {
    const same = normDigits(own.dag) === app.claim?.dag && normDigits(own.khatian) === app.claim?.khatian;
    out.push(same
      ? check('V12_ACCOUNT', 1, 'pass', `কৃষকের অ্যাকাউন্টে দেওয়া দাগ ও খতিয়ানের সাথে মেলে${own.state === 'seen' ? '; অফিস সেই কাগজ দেখেছে' : ''}।`, `Same dag and khatian as on the farmer's account${own.state === 'seen' ? '; the office has seen those papers' : ''}.`)
      : check('V12_ACCOUNT', 1, 'warn', `অ্যাকাউন্টে দাগ ${own.dag ?? '—'}, খতিয়ান ${own.khatian ?? '—'}; এখানে আলাদা। অন্য জমি হলে ঠিক আছে।`, `The account has dag ${own.dag ?? '—'}, khatian ${own.khatian ?? '—'}; this one differs. Fine if it is another field.`));
  }

  // V9, V10: need data the app is not authorised to use
  out.push(check('V9_CADASTRAL', 3, NOT_AVAILABLE, 'খতিয়ান/মৌজা নকশার সাথে মেলানো যায়নি: অনুমোদিত সরকারি ডেটা সংযুক্ত নেই।', 'Not matched to khatian or mouza map: no authorised government dataset is connected.'));
  out.push(check('V10_DOCUMENTS', 2, NOT_AVAILABLE, app.docs?.length ? `${app.docs.length}টি নথি সংযুক্ত; পড়ে যাচাই করার ব্যবস্থা নেই, কর্মকর্তা নিজে দেখবেন।` : 'কোনো নথি সংযুক্ত নেই।',
    app.docs?.length ? `${app.docs.length} document(s) attached; nothing reads them automatically, the officer checks them.` : 'No documents attached.'));

  const ran = out.filter((c) => c.status !== NOT_AVAILABLE);
  const total = out.reduce((a, c) => a + c.weight, 0);
  const got = ran.reduce((a, c) => a + c.weight * (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0), 0);
  const ranW = ran.reduce((a, c) => a + c.weight, 0);
  const score = ranW ? Math.round((100 * got) / ranW) : null;
  const hardFail = out.some((c) => c.status === 'fail' && ['V1_GEOMETRY', 'V6_OVERLAP', 'V7_DUPLICATE_CLAIM'].includes(c.id));
  // One failed check is enough: a high score from the others never turns it into "everything matches".
  const anyFail = out.some((c) => c.status === 'fail');
  const band = score == null ? 'none' : hardFail ? 'conflict' : score >= 85 && !anyFail ? 'consistent' : score >= 60 ? 'check' : 'weak';
  return { checks: out, score, coverage: total ? ranW / total : 0, band };
}

export const BAND = {
  consistent: msg('যা মেলানো গেছে সব মিলেছে', 'Everything checked is consistent'),
  check: msg('কিছু জিনিস দেখে নিন', 'Some things to check'),
  weak: msg('অনেক অমিল', 'Many mismatches'),
  conflict: msg('অন্য আবেদনের সাথে সংঘাত', 'Conflicts with another application'),
  none: msg('যাচাই করা যায়নি', 'Could not be checked'),
};

/** Queue stats for one office. */
export function officeStats(apps) {
  const by = (st) => apps.filter((a) => a.status === st).length;
  return { total: apps.length, open: apps.filter((a) => OPEN.has(a.status)).length, submitted: by('submitted'), info: by('info_required'), inspection: by('field_inspection'), confirmed: by('confirmed'), referred: by('referred'), rejected: by('rejected') };
}

// ---------------------------------------------------------------- helping the officer decide

export const WAIT_TARGET_DAYS = 7; // office target for a first look (an assumption, shown as such on the page)
const DAYMS = 864e5;
/** Days since the application was submitted (whole days). */
export const ageDays = (app, now = Date.now()) => Math.max(0, Math.floor((now - Date.parse(app.createdAt)) / DAYMS));
/** Open and past the office target. */
export const overdue = (app, now = Date.now()) => OPEN.has(app.status) && ageDays(app, now) > WAIT_TARGET_DAYS;

/**
 * A suggested next step from the verifier's results, with the reason. Only a suggestion: the page says the officer
 * decides. Never suggests confirming a field that clashes with another application or is outside the upazila.
 */
export function suggestNext(app, v) {
  if (!OPEN.has(app.status)) return null;
  const st = Object.fromEntries(v.checks.map((c) => [c.id, c.status]));
  const s = (action, bn, en) => ({ action, why: { bn, en } });
  if (st.V6_OVERLAP === 'fail' || st.V7_DUPLICATE_CLAIM === 'fail')
    return s('refer', 'অন্য আবেদনের সাথে একই জমি বা দাগ: এটি মালিকানার প্রশ্ন হতে পারে, ভূমি অফিস দেখবে।', 'Same land or dag as another application: this may be an ownership question for the land office.');
  if (st.V1_GEOMETRY === 'fail' || st.V3_IN_UPAZILA === 'fail')
    return s('request_info', 'সীমানা ঠিক নয় বা উপজেলার বাইরে: কৃষককে আবার আঁকতে বলুন।', 'The boundary is invalid or outside the upazila: ask the farmer to draw it again.');
  if (st.V2_AREA === 'fail' || st.V8_ID_FORMAT === 'fail')
    return s('request_info', 'লেখা আয়তন আর আঁকা জমি মেলেনি, বা নম্বরের ধাঁচ ভুল: কৃষকের কাছে জানতে চান।', 'The declared area and the drawn field disagree, or a number is malformed: ask the farmer.');
  if (st.V11_NEIGHBOURS === 'fail') {
    const d = disputedSides(app)[0];
    return s('schedule_inspection', `প্রতিবেশী ${d?.name ?? ''} ${d ? SIDES[d.side].bn : ''} দিকের আইল মানছেন না: দুজনকে নিয়ে মাঠে আইল হেঁটে দেখুন।`,
      `Neighbour ${d?.name ?? ''} disputes the ${d ? SIDES[d.side].en : ''} bund: walk it on site with both of them.`);
  }
  if (st.V3_IN_UPAZILA === 'warn' || st.V2_AREA === 'warn' || st.V4_NEAR_UNION === 'fail')
    return s('schedule_inspection', 'কিছু অমিল আছে যা মাঠে গিয়েই দেখা ভালো।', 'Some mismatches are best checked on the ground.');
  if (app.status === 'submitted') return s('start_review', 'যা মেলানো গেছে সব মিলেছে: পর্যালোচনা শুরু করুন।', 'Everything checked is consistent: start the review.');
  return s('confirm', 'যা মেলানো গেছে সব মিলেছে; কাগজ দেখে চাষের তথ্য নিশ্চিত করা যায়।', 'Everything checked is consistent; after seeing the papers you can confirm the farming details.');
}

/** Plain-text note to send with a referral to the land office (AC Land): what was claimed, what the app found. */
export function referralNote(app, v, { office = '', officer = '' } = {}) {
  const lines = [
    `Referral to the land office — ${app.id}`,
    `From: ${office} upazila agriculture office${officer ? ` (${officer})` : ''}`,
    `Applicant: ${app.applicantName ?? app.applicantId}${app.applicantPhone ? `, ${app.applicantPhone}` : ''}`,
    `Claimed: mouza ${app.claim.mouza}, JL ${app.claim.jl}, ${app.claim.survey} survey, dag ${app.claim.dag}, khatian ${app.claim.khatian}${app.claim.sheet ? `, sheet ${app.claim.sheet}` : ''}`,
    `Area: declared ${app.declaredDec} decimals; drawn boundary ${app.measuredDec?.toFixed(1) ?? '?'} decimals`,
    '',
    `Checks run by the app (rules, not a record search; ${Math.round(v.coverage * 100)}% of checks could run):`,
    ...v.checks.map((c) => `- [${c.status}] ${c.id}: ${c.evidence.en}`),
    '',
    ...(app.chauhaddi?.length ? ['', 'Four boundaries (chauhaddi) as named by the applicant, with what each neighbour said:',
      ...app.chauhaddi.map((c) => { const w = latestWitness(app, c.side); return `- ${SIDES[c.side].en}: ${KINDS[c.kind]?.en ?? c.kind}${c.name ? ` "${c.name}"` : ''}${c.lengthM ? `, about ${Math.round(c.lengthM)} m` : ''}${w ? ` — ${w.says === 'agree' ? 'agreed' : 'DISPUTED'} (${w.name}, ${VIA[w.via]?.en ?? w.via}${w.note ? `: ${w.note}` : ''})` : c.kind === 'neighbour' ? ' — not yet answered' : ''}`; })] : []),
    '',
    'The agriculture office does not decide ownership. Please check the record of rights.',
    `Boundary (GeoJSON): ${JSON.stringify(app.boundary)}`,
  ];
  return lines.join('\n');
}

// ---------------------------------------------------------------- চৌহদ্দি: the four boundaries
// A Bangladeshi deed describes land by what lies on each of its four sides (উত্তরে…, দক্ষিণে…). Here the sides come
// from the farmer's own drawn boundary, the farmer names who or what is on each side, and each named neighbour can say
// whether the shared bund (আইল) is where it is drawn. Agreement is evidence about the BOUNDARY between two farmers,
// nothing about ownership. A disputed bund is the case worth a field visit; agreeing neighbours can spare one.

export const SIDES = {
  north: { bn: 'উত্তর', en: 'north' }, east: { bn: 'পূর্ব', en: 'east' },
  south: { bn: 'দক্ষিণ', en: 'south' }, west: { bn: 'পশ্চিম', en: 'west' },
};
const SIDE_ORDER = ['north', 'east', 'south', 'west'];
export const KINDS = {
  neighbour: { bn: 'প্রতিবেশীর জমি', en: 'Neighbour\'s field' },
  road: { bn: 'রাস্তা', en: 'Road' },
  canal: { bn: 'খাল / নালা', en: 'Canal or drain' },
  river: { bn: 'নদী', en: 'River' },
  pond: { bn: 'পুকুর', en: 'Pond' },
  homestead: { bn: 'বসতবাড়ি', en: 'Homestead' },
  khas: { bn: 'খাস / সরকারি জমি', en: 'Khas (government) land' },
  other: { bn: 'অন্য কিছু', en: 'Something else' },
};
export const VIA = {
  account: { bn: 'প্রতিবেশী নিজের অ্যাকাউন্ট থেকে', en: 'from the neighbour\'s own account' },
  officer_call: { bn: 'কর্মকর্তা ফোনে শুনে লিখেছেন', en: 'officer recorded it by phone' },
  in_person: { bn: 'কর্মকর্তা সামনাসামনি শুনে লিখেছেন', en: 'officer recorded it in person' },
};

/**
 * The field's four sides from its drawn outer boundary: each edge is put on the side its outward face points to
 * (north, east, south or west), with lengths in metres (geodesic). Uses the first part's outer ring.
 */
export function edgeSides(g) {
  const ring = openRing(polygonsOf(g)[0]?.[0] ?? []);
  if (ring.length < 3) return [];
  let twice = 0; // shoelace on lon/lat: > 0 means counter-clockwise
  ring.forEach(([x1, y1], i) => { const [x2, y2] = ring[(i + 1) % ring.length]; twice += x1 * y2 - x2 * y1; });
  const turn = twice > 0 ? 90 : -90;
  return ring.map(([lon, lat], i) => {
    const [lon2, lat2] = ring[(i + 1) % ring.length];
    const { m, bearing } = inverse([lat, lon], [lat2, lon2]);
    const out = (((bearing + turn) % 360) + 360) % 360;
    return { side: SIDE_ORDER[Math.round(out / 90) % 4], lengthM: m, from: [lon, lat], to: [lon2, lat2] };
  }).filter((e) => e.lengthM > 0);
}
export function fieldSides(g) {
  const len = Object.fromEntries(SIDE_ORDER.map((k) => [k, 0]));
  for (const e of edgeSides(g)) len[e.side] += e.lengthM;
  return SIDE_ORDER.filter((k) => len[k] > 0.5).map((side) => ({ side, ...SIDES[side], lengthM: len[side] }));
}

/** Cleans the farmer's four-boundary list: known sides and kinds only, one entry per side, names trimmed. */
export function cleanChauhaddi(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((c) => c && SIDES[c.side] && KINDS[c.kind] && !seen.has(c.side) && seen.add(c.side)).map((c) => ({
    side: c.side, kind: c.kind, name: String(c.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
    lengthM: Number.isFinite(Number(c.lengthM)) ? Number(c.lengthM) : null,
  }));
}

/** The latest word from a neighbour on one side (a later answer replaces an earlier one). */
export function latestWitness(app, side) {
  return [...(app.witnesses ?? [])].reverse().find((w) => w.side === side) ?? null;
}
const neighbourSides = (app) => (app.chauhaddi ?? []).filter((c) => c.kind === 'neighbour');
export function disputedSides(app) {
  return neighbourSides(app).map((c) => ({ ...c, w: latestWitness(app, c.side) })).filter((c) => c.w?.says === 'disagree').map((c) => ({ side: c.side, name: c.w.name, note: c.w.note }));
}

/** Where every neighbour side stands: agreed, disputed, or waiting for an answer. */
export function neighbourSummary(app) {
  const rows = neighbourSides(app).map((c) => ({ ...c, witness: latestWitness(app, c.side) }));
  return {
    rows, total: rows.length,
    agreed: rows.filter((r) => r.witness?.says === 'agree').length,
    disputed: rows.filter((r) => r.witness?.says === 'disagree').length,
    waiting: rows.filter((r) => !r.witness).length,
  };
}

function neighbourCheck(app) {
  const n = neighbourSummary(app);
  if (!n.total) return check('V11_NEIGHBOURS', 2, NOT_AVAILABLE, 'কোনো দিকে প্রতিবেশীর নাম দেওয়া হয়নি।', 'No neighbour named on any side.');
  const v = { agreed: n.agreed, disputed: n.disputed, waiting: n.waiting, total: n.total };
  if (n.disputed) {
    const d = disputedSides(app);
    return check('V11_NEIGHBOURS', 2, 'fail', `${d.map((x) => `${SIDES[x.side].bn} দিকে ${x.name}`).join(', ')} আইল মানছেন না।`, `Disputed bund: ${d.map((x) => `${x.name} on the ${SIDES[x.side].en}`).join(', ')}.`, v);
  }
  if (n.agreed === n.total) return check('V11_NEIGHBOURS', 2, 'pass', `${n.total} জন প্রতিবেশীর সবাই নিজের দিকের আইল মেনেছেন।`, `All ${n.total} neighbour(s) agreed their shared bund.`, v);
  return check('V11_NEIGHBOURS', 2, 'warn', `${n.total} জনের মধ্যে ${n.agreed} জন মেনেছেন, ${n.waiting} জনের উত্তর বাকি।`, `${n.agreed} of ${n.total} neighbour(s) agreed; ${n.waiting} not yet answered.`, v);
}

/**
 * Records a neighbour's word on one side. Either the neighbour from their own account (a farmer who is not the
 * applicant), or the office recording what the neighbour said by phone or in person (an officer of that upazila).
 * Disagreeing needs a reason. Goes into the chained audit log. Returns { ok, app } or { ok: false, error }.
 */
export function addWitness(app, { side, says, via, name, note = '', actor, at }) {
  const c = (app.chauhaddi ?? []).find((x) => x.side === side);
  if (!c || c.kind !== 'neighbour') return { ok: false, error: msg('এই দিকে কোনো প্রতিবেশীর নাম নেই।', 'No neighbour is named on this side.') };
  if (!OPEN.has(app.status)) return { ok: false, error: msg('আবেদনটি আর খোলা নেই।', 'The application is no longer open.') };
  if (!['agree', 'disagree'].includes(says)) return { ok: false, error: msg('মানেন কি না বেছে নিন।', 'Choose agree or disagree.') };
  if (!VIA[via]) return { ok: false, error: msg('কীভাবে জানা গেল বেছে নিন।', 'Choose how this was given.') };
  if (via === 'account') {
    if (actor?.role !== 'farmer' || !actor.id) return { ok: false, error: msg('প্রতিবেশীকে নিজের অ্যাকাউন্টে ঢুকতে হবে।', 'The neighbour must sign in to their own account.') };
    if (actor.id === app.applicantId) return { ok: false, error: msg('আবেদনকারী নিজে সাক্ষী হতে পারেন না।', 'The applicant cannot witness their own field.') };
  } else if (actor?.role !== 'officer' || !canAct(app, actor)) {
    return { ok: false, error: msg('শুধু এই উপজেলার কর্মকর্তা লিখতে পারেন।', 'Only an officer of this upazila can record this.') };
  }
  const who = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  if (who.length < 2) return { ok: false, error: msg('প্রতিবেশীর নাম লিখুন।', 'Write the neighbour\'s name.') };
  const why = String(note ?? '').trim().slice(0, 300);
  if (says === 'disagree' && why.length < 5) return { ok: false, error: msg('কোথায় অমিল তা লিখুন (অন্তত ৫ অক্ষর)।', 'Say where the bund is wrong (at least 5 characters).') };
  const w = { side, says, via, name: who, note: why || null, by: actor.id ?? `UAO-${actor.upazila}`, at };
  const next = { ...app, witnesses: [...(app.witnesses ?? []), w], updatedAt: at };
  next.audit = addAudit(app, { at, by: w.by, role: actor.role, action: 'witness', from: app.status, to: app.status, reason: `${side} ${says}${why ? `: ${why}` : ''}` });
  return { ok: true, app: next };
}
