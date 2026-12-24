// The land application's case file: one pass over an application by a fixed crew of checkers, each with its own job,
// that leaves a dated record of what it looked at, what it found, the law that bears on it and who acts next. Pure, no
// React; tests in landCase.test.js.
//
// Why "agentic" here means a fixed crew and not a language model: every step is a rule over the application, the map
// and the other applications on file (engine/landApplication.js verifyApplication, the V1–V11 checks), so the same
// application always gets the same case file, and every line can be traced to a check id. The crew only prepares the
// file. It never confirms, refers or rejects: those stay the officer's actions (landApplication.js ACTIONS), and nothing
// here says anything about ownership, which is the land office's (AC Land) business.
//
// The crew:
//   records    — the mouza, JL, dag, khatian as the farmer gave them (V8) and whether anyone else gave the same (V7)
//   surveyor   — the boundary: valid shape (V1), area with its honest ± from how it was captured (measureQuality),
//                declared vs drawn (V2), inside the upazila and near the union (V3, V4), overlap with others (V6)
//   neighbours — the four sides (চৌহদ্দি) and what each named neighbour said about the shared bund (V11)
//   law        — the passages of Bangladesh law (data/knowledge/landLaw.js) that bear on what the others found
//   office     — the next step the rules suggest to the officer (suggestNext) and what the farmer can do meanwhile
import { measure, UNIT_M2, areaUncertaintyM2, SOURCES } from './landgeom.js';
import { verifyApplication, suggestNext, OPEN, STATUS, addAudit } from './landApplication.js';
import { lawFor } from '../data/knowledge/landLaw.js';

// How far each corner of a boundary may be off, by how it was captured (metres, 1 sd). Assumptions, shown with the
// result: a surveyor's total station to half a metre; phone GPS uses the accuracy the phone reported (10 m if none);
// a GeoJSON/KML file from an unknown source 2 m; a trace on the satellite photo 3 m (bunds are ~1 m wide and the photo
// can sit a few metres off). The demo's sample outlines are traces too.
export const POS_ERR_M = { survey: 0.5, gps: 10, file: 2, drawn: 3, sample: 3 };
export const STANDARD_BIGHA_DEC = 33; // a standard (প্রমিত) bigha: 8.25 acres = 25 bigha in Land Development Tax Act s.3(2)
export const TAX_FREE_BIGHA = 25;     // Land Development Tax Act 2023 s.3(2)
export const CEILING_BIGHA = 60;      // Land Reform Act 2023 s.4(1)

const t = (bn, en) => ({ bn, en });
const round = (x, dp = 1) => Math.round(x * 10 ** dp) / 10 ** dp;

/**
 * The field's area with an honest range. `g` GeoJSON boundary; `source` one of POS_ERR_M's keys; `gpsAccM` the phone's
 * reported accuracy when walked; `declaredDec` what the farmer wrote. Returns null without a boundary, else
 * { areaM2, dec, katha, bigha, acre, posErrM, plusMinusDec, lowDec, highDec, relErr, grade, declaredInRange, advice[] }.
 * The range is ±2 sd of the first-order area error (perimeter × corner error), so about 95% of re-measurements of the
 * same field by the same method should fall inside it.
 */
export function measureQuality(g, { source = 'drawn', gpsAccM = null, declaredDec = null } = {}) {
  const m = g ? measure(g) : null;
  if (!m || !(m.areaM2 > 0)) return null;
  const posErrM = source === 'gps' && Number.isFinite(gpsAccM) && gpsAccM > 0 ? gpsAccM : (POS_ERR_M[source] ?? POS_ERR_M.drawn);
  const sdM2 = areaUncertaintyM2(m.perimeterM, posErrM) ?? 0;
  const dec = m.areaM2 / UNIT_M2.decimal;
  const plusMinusDec = (2 * sdM2) / UNIT_M2.decimal;
  const relErr = plusMinusDec / dec;
  const grade = relErr <= 0.05 ? 'good' : relErr <= 0.15 ? 'fair' : 'rough';
  const lowDec = Math.max(0, dec - plusMinusDec), highDec = dec + plusMinusDec;
  const declared = Number(declaredDec);
  const declaredInRange = declared > 0 ? declared >= lowDec && declared <= highDec : null;
  const advice = [];
  if (grade === 'rough') advice.push(t('মাপের ভুলের সীমা বড়: আইল ধরে ফোনের জিপিএস নিয়ে হাঁটুন, কোণে কয়েক সেকেন্ড দাঁড়ান।', 'The measuring error is large: walk the bunds with phone GPS and stand still a few seconds at each corner.'));
  if (source === 'drawn' || source === 'sample') advice.push(t('ছবিতে আঁকা সীমানা আনুমানিক; সার্ভেয়ার বা জিপিএসে মাপলে সীমা ছোট হয়।', 'A boundary traced on the photo is approximate; a surveyor or a GPS walk narrows the range.'));
  if (m.perimeterM / Math.sqrt(m.areaM2) > 8) advice.push(t('জমিটা খুব সরু: কিনারার সামান্য ভুলেই আয়তন অনেক বদলায়।', 'The field is very narrow: a small error along its edge changes the area a lot.'));
  if (declaredInRange === false) advice.push(declared > highDec
    ? t('আপনার লেখা পরিমাণ মাপের সীমার চেয়ে বেশি: কাগজের হিসাব বা সীমানা আবার দেখুন।', 'The area you wrote is above the measured range: check your papers or the boundary.')
    : t('আপনার লেখা পরিমাণ মাপের সীমার চেয়ে কম: সীমানায় পাশের জমি ঢুকে গেছে কি না দেখুন।', 'The area you wrote is below the measured range: check the boundary does not take in a neighbour’s land.'));
  return {
    areaM2: m.areaM2, perimeterM: m.perimeterM, dec, katha: m.areaM2 / UNIT_M2.katha, bigha: m.areaM2 / UNIT_M2.bigha, acre: m.areaM2 / UNIT_M2.acre,
    source, posErrM, plusMinusDec, lowDec, highDec, relErr, grade, declaredInRange, advice,
  };
}

/**
 * All of one farmer's fields in the app, added up. `apps` the farmer's own applications. Withdrawn and rejected ones
 * are left out. Compares the total with two lines in the law (tax waiver up to 25 bigha, ceiling 60 bigha); it counts
 * only the fields entered here, so it says so, and it never decides tax or a ceiling case.
 */
export function landSummary(apps = []) {
  const live = apps.filter((a) => a.boundary && !['withdrawn', 'rejected'].includes(a.status));
  const fields = live.map((a) => ({ id: a.id, status: a.status, mouza: a.claim?.mouza, dag: a.claim?.dag, dec: measure(a.boundary)?.areaM2 / UNIT_M2.decimal || 0, declaredDec: a.declaredDec ?? null }));
  const drawnDec = fields.reduce((s, f) => s + f.dec, 0);
  const declaredDec = fields.reduce((s, f) => s + (Number(f.declaredDec) || 0), 0);
  const bigha = Math.max(drawnDec, declaredDec) / STANDARD_BIGHA_DEC;
  const mouzas = new Set(fields.map((f) => (f.mouza ?? '').trim().toLowerCase()).filter(Boolean));
  const byStatus = fields.reduce((o, f) => ({ ...o, [f.status]: (o[f.status] ?? 0) + 1 }), {});
  return {
    count: fields.length, fields, drawnDec, declaredDec, bigha, byStatus, mouzaCount: mouzas.size,
    taxWaived: bigha <= TAX_FREE_BIGHA, overCeiling: bigha > CEILING_BIGHA,
    note: t('শুধু এই অ্যাপে দেওয়া জমি গোনা হয়েছে; কর বা সীমা ঠিক করে ভূমি অফিস।', 'Counts only the fields entered in this app; the land office decides tax and ceiling cases.'),
  };
}

/**
 * The land agent: runs the case file the moment an application arrives or changes, keeps what it found on the
 * application and writes it into the chained log. Fixed rules, no AI; it never changes the status, which only an officer may.
 */
export const LAND_AGENT = 'agros-land-agent';
export function withAgentCheck(app, ctx, at) {
  const c = landCase(app, ctx), v = c.verify, next = c.next.officer?.action ?? null;
  const clashes = [...new Set(v.checks.filter((x) => ['V6_OVERLAP', 'V7_DUPLICATE_CLAIM'].includes(x.id) && Array.isArray(x.value)).flatMap((x) => x.value))];
  const agent = { at, band: v.band, score: v.score, look: v.checks.filter((x) => x.status === 'fail' || x.status === 'warn').map((x) => x.id), clashes, next };
  return { ...app, updatedAt: at, agent, audit: addAudit(app, { at, by: LAND_AGENT, role: 'agent', action: 'agent_check', from: app.status, to: app.status, reason: `${v.band} ${v.score ?? '-'}/100${next ? `; ${next}` : ''}` }) };
}

/**
 * What the applicant may see of their own application: that the agent checked it and what they can put right themselves.
 * Not that it clashes with someone else's (whose, how badly, or what the office was advised to do): that would tell a person
 * filing guesses where other people's applications lie. The log's checksums go too: a short one lets the hidden words be guessed. The office sees everything and talks to both sides.
 */
const OTHERS = new Set(['V6_OVERLAP', 'V7_DUPLICATE_CLAIM']);
export function farmerView(app) {
  return {
    ...app,
    ...(app.agent ? { agent: { at: app.agent.at, look: (app.agent.look ?? []).filter((id) => !OTHERS.has(id)) } } : {}),
    audit: (app.audit ?? []).map(({ sum: _, ...e }) => (e.action === 'agent_check' ? { ...e, reason: null } : e)),
  };
}

const STATE = { pass: 'done', warn: 'attention', fail: 'attention', unavailable: 'not_available' };
const worst = (list) => (list.includes('attention') ? 'attention' : list.includes('waiting') ? 'waiting' : list.every((s) => s === 'not_available') ? 'not_available' : 'done');

/**
 * The case file for one application. `ctx` as verifyApplication's ({ upazilaRing, unionCentre, others }) plus
 * `now` (ms, for the age). Returns { id, status, verify, quality, steps[], next: { officer, farmer[] }, laws[], summary }.
 * Each step: { agent, title, state: done | attention | waiting | not_available, findings: [{ id, status, text }], cites }.
 */
export function landCase(app, ctx = {}) {
  const verify = verifyApplication(app, ctx);
  const by = Object.fromEntries(verify.checks.map((c) => [c.id, c]));
  const quality = measureQuality(app.boundary, { source: app.boundarySource ?? 'drawn', gpsAccM: app.gpsAccM, declaredDec: app.declaredDec });
  const f = (id) => (by[id] ? { id, status: by[id].status, text: by[id].evidence } : null);
  const cites = (ids) => [...new Set(ids.flatMap((id) => (by[id] && by[id].status !== 'pass' ? lawFor(id).map((p) => p.id) : [])))];

  const steps = [];
  const recF = [f('V8_ID_FORMAT'), f('V7_DUPLICATE_CLAIM'), f('V12_ACCOUNT'), f('V9_CADASTRAL'), f('V10_DOCUMENTS')].filter(Boolean);
  steps.push({ agent: 'records', title: t('রেকর্ডের তথ্য', 'Record details'), state: worst(recF.map((x) => STATE[x.status])), findings: recF,
    cites: [...cites(['V7_DUPLICATE_CLAIM', 'V9_CADASTRAL']), ...(by.V9_CADASTRAL ? ['sat-144a'] : [])].filter((v, i, a) => a.indexOf(v) === i) });

  const mapF = [f('V1_GEOMETRY'), f('V2_AREA'), f('V3_IN_UPAZILA'), f('V4_NEAR_UNION'), f('V5_CAPTURE'), f('V6_OVERLAP')].filter(Boolean);
  if (quality) mapF.push({ id: 'Q_RANGE', status: quality.grade === 'rough' ? 'warn' : 'pass', text: t(
    `মাপ ${round(quality.dec)} ± ${round(quality.plusMinusDec)} শতক (${SOURCES[quality.source]?.bn ?? quality.source}, প্রতি কোণে ±${round(quality.posErrM)} মি ধরে)।`,
    `Measured ${round(quality.dec)} ± ${round(quality.plusMinusDec)} decimals (${SOURCES[quality.source]?.en ?? quality.source}, assuming ±${round(quality.posErrM)} m at each corner).`) });
  steps.push({ agent: 'surveyor', title: t('মানচিত্রে জমি', 'The field on the map'), state: worst(mapF.map((x) => STATE[x.status])), findings: mapF, cites: cites(['V6_OVERLAP']) });

  const nb = f('V11_NEIGHBOURS');
  const nbState = !nb ? 'not_available' : nb.status === 'warn' ? 'waiting' : STATE[nb.status];
  steps.push({ agent: 'neighbours', title: t('চৌহদ্দি ও প্রতিবেশী', 'Four sides and neighbours'), state: nbState, findings: nb ? [nb] : [], cites: cites(['V11_NEIGHBOURS']) });

  const lawIds = [...new Set(steps.flatMap((s) => s.cites))];
  const suggestion = suggestNext(app, verify);
  if (suggestion?.action === 'refer') lawIds.push(...lawFor('refer').map((p) => p.id).filter((id) => !lawIds.includes(id)));
  steps.push({ agent: 'law', title: t('প্রযোজ্য আইন', 'Law that bears on it'), state: lawIds.length ? 'done' : 'not_available',
    findings: lawIds.length ? [] : [{ id: 'L_NONE', status: 'pass', text: t('কোনো অমিল নেই, তাই আলাদা আইনের ধারা দেখানোর দরকার হয়নি।', 'Nothing disagreed, so no particular section needed pointing to.') }], cites: lawIds });

  const farmer = [];
  if (by.V2_AREA?.status !== 'pass' || quality?.declaredInRange === false) farmer.push(t('খতিয়ানে লেখা পরিমাণ আর আঁকা সীমানা মিলিয়ে দেখুন।', 'Compare the area on your khatian with the boundary you drew.'));
  if (quality?.grade === 'rough' || app.boundarySource !== 'gps') farmer.push(t('পারলে আইল ধরে জিপিএসে হেঁটে সীমানা আবার নিন।', 'If you can, walk the bunds with GPS to take the boundary again.'));
  if (by.V11_NEIGHBOURS?.status !== 'pass') farmer.push(t('যাঁদের নাম দিয়েছেন, সেই প্রতিবেশীদের জানিয়ে রাখুন অফিস ফোন করতে পারে।', 'Let the neighbours you named know the office may call.'));
  if (!(app.docs ?? []).length) farmer.push(t('খতিয়ান বা খাজনার দাখিলার ছবি থাকলে যোগ করুন।', 'Add a photo of the khatian or the land-tax receipt (dakhila) if you have one.'));
  const open = OPEN.has(app.status);
  steps.push({ agent: 'office', title: t('অফিসের পরের কাজ', 'The office’s next step'), state: open ? 'waiting' : 'done',
    findings: [{ id: 'O_STATUS', status: open ? 'warn' : 'pass', text: STATUS[app.status] ?? t(app.status, app.status) }], cites: [] });

  const attention = steps.filter((s) => s.state === 'attention').length;
  return {
    id: app.id, status: app.status, verify, quality, steps, laws: lawIds,
    next: { officer: suggestion, farmer: open ? farmer : [] },
    summary: attention
      ? t(`${attention}টি ধাপে দেখার মতো বিষয় আছে; সিদ্ধান্ত কর্মকর্তার।`, `${attention} step(s) need a look; the officer decides.`)
      : t('যা মেলানো গেছে সব মিলেছে; সিদ্ধান্ত কর্মকর্তার।', 'Everything that could be checked agrees; the officer decides.'),
    decidedBy: 'officer',
  };
}
