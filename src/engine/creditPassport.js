// Credit passport (ঋণ পাসপোর্ট): a small farmer with no land deed to pledge shows a bank what they DO have — kept
// records, delivered trade, repaid loans, mobile-money months — as an explainable score the farmer sees first,
// seals and chooses to share. Answers "lack of loans for small farmers" with simple data, not collateral.
//
// Rules (tested in creditPassport.test.js):
// - Every point comes from a named factor with its evidence and source tag; nothing is a black box.
// - It never reads gender, religion, name, NID, phone number or family details, and it says so in the passport.
// - Weather risk never lowers the score: it moves the repayment date (longer grace), because bad weather is not
//   the farmer's fault.
// - No past loan is not a minus. A thin record is "needs a field visit", never a refusal: a bank may decline a thin
//   passport only after offering a visit, and must always say why.
// - Repayment falls after the season's harvest month (Bangla calendar), not on a fixed monthly schedule.
// - The farmer consents per bank; the passport is SHA-256 sealed and lapses after 30 days.
// The points are this app's own rule of thumb (RULE), not a trained or validated credit model; the bank decides.
import { sha256Hex } from './ledgers.js';
import { RICE_SEASONS } from './seasonWheel.js';
import { banglaMonthStart, addDays, iso, DAY } from './dates.js';

export const EXCLUDED = ['gender', 'religion', 'name', 'NID', 'phone', 'family'];
export const VALID_DAYS = 30;

export const FACTORS = [
  { id: 'records', bn: 'কাজের খাতা', en: 'Kept records', max: 20, tag: 'OWN' },
  { id: 'plan', bn: 'মৌসুমের পরিকল্পনা', en: 'Season plan', max: 10, tag: 'RULE' },
  { id: 'trade', bn: 'পৌঁছানো বিক্রি', en: 'Delivered trade', max: 20, tag: 'RECORD' },
  { id: 'loans', bn: 'আগের ঋণ শোধ', en: 'Past loans repaid', max: 25, tag: 'RECORD' },
  { id: 'mobile', bn: 'মোবাইল টাকা', en: 'Mobile-money months', max: 15, tag: 'OWN' },
  { id: 'soil', bn: 'মাটির পরীক্ষা', en: 'Own soil test', max: 10, tag: 'OWN' },
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { actions: [{at}], plan: {crop, seasonId, areaDec}|null, trades: [{state}], loans: [{state, late}],
//          mobileMonths, soilTested, hazards90 } — every field optional.
export function scorePassport(input = {}, now = Date.now()) {
  const since = now - 180 * DAY;
  const actions = (input.actions ?? []).filter((a) => Date.parse(a.at ?? 0) >= since || Number(a.at) >= since);
  const done = (input.trades ?? []).filter((t) => ['delivered', 'done', 'out', 'paid'].includes(t.state));
  const repaid = (input.loans ?? []).filter((l) => l.state === 'repaid' && !l.late);
  const late = (input.loans ?? []).filter((l) => l.late || l.state === 'overdue');
  const months = clamp(Math.floor(Number(input.mobileMonths) || 0), 0, 12);
  const pts = {
    records: clamp(actions.length * 2, 0, 20),
    plan: input.plan?.crop && input.plan?.seasonId ? 10 : 0,
    trade: clamp(done.length * 5, 0, 20),
    loans: clamp(repaid.length * 5 - late.length * 10, 0, 25),
    mobile: Math.round((months / 12) * 15),
    soil: input.soilTested ? 10 : 0,
  };
  const evidence = {
    records: `${actions.length} jobs logged in 180 days`,
    plan: input.plan?.crop ? `${input.plan.crop}, ${input.plan.seasonId}` : 'no season plan yet',
    trade: `${done.length} delivered trips or store lots`,
    loans: (input.loans ?? []).length ? `${repaid.length} repaid on time, ${late.length} late` : 'no past loan (not counted against)',
    mobile: months ? `${months} of 12 months active (farmer's own entry)` : 'not shared',
    soil: input.soilTested ? 'soil test on file' : 'no soil test',
  };
  const factors = FACTORS.map((f) => ({ ...f, points: pts[f.id], evidence: evidence[f.id] }));
  const score = factors.reduce((s, f) => s + f.points, 0);
  const withEvidence = factors.filter((f) => f.points > 0).length;
  const band = withEvidence < 2 || score < 35 ? 'thin' : score >= 60 ? 'strong' : 'fair';
  return { score, band, factors, weatherRisk: (Number(input.hazards90) || 0) >= 3 };
}

export const BAND_SHARE = { strong: 1, fair: 0.6, thin: 0 };
export const BAND_TEXT = {
  strong: { bn: 'ভালো রেকর্ড', en: 'Strong record' },
  fair: { bn: 'চলনসই রেকর্ড', en: 'Fair record' },
  thin: { bn: 'রেকর্ড কম — মাঠ পরিদর্শন দরকার', en: 'Thin record — needs a field visit' },
};

// Repayment after the season's harvest month ends, plus 30 days' grace (60 when weather risk is high).
export function repaymentDue(seasonId, gYear, weatherRisk = false) {
  const s = RICE_SEASONS.find((x) => x.id === seasonId);
  if (!s) return null;
  const endMonth = Math.ceil(s.end) % 12;
  const yearShift = s.end > 12 ? 1 : 0;
  const end = banglaMonthStart(gYear + yearShift, endMonth);
  return iso(addDays(end, weatherRisk ? 60 : 30));
}

const canon = (p) => JSON.stringify(Object.keys(p).filter((k) => k !== 'hash').sort().reduce((o, k) => ((o[k] = p[k]), o), {}));

// budgetBdt: the farmer's own season input budget. The suggested ceiling is a share of it by band; the bank
// may set a lower cap of its own.
export function issuePassport({ farmerId, upazila, input, budgetBdt, bank, gYear, now = Date.now(), consent }) {
  if (!consent) throw new Error('the farmer has not agreed to share');
  if (!bank) throw new Error('say which bank it is shared with');
  if (!farmerId) throw new Error('no farmer');
  const sc = scorePassport(input, now);
  const budget = Math.max(0, Math.round(Number(budgetBdt) || 0));
  const p = {
    v: 1, id: `CP-${sha256Hex(`${farmerId}|${bank}|${now}`).slice(0, 8).toUpperCase()}`, farmerId, upazila: upazila ?? null,
    bank, issuedAt: new Date(now).toISOString(), expiresAt: new Date(now + VALID_DAYS * DAY).toISOString(),
    score: sc.score, band: sc.band, factors: sc.factors.map(({ id, points, max, evidence, tag }) => ({ id, points, max, evidence, tag })),
    budgetBdt: budget, ceilingBdt: Math.round(budget * BAND_SHARE[sc.band]),
    seasonId: input?.plan?.seasonId ?? null, repayBy: input?.plan?.seasonId ? repaymentDue(input.plan.seasonId, gYear, sc.weatherRisk) : null,
    weatherRisk: sc.weatherRisk, excluded: EXCLUDED, consent: { given: true, at: new Date(now).toISOString(), to: bank },
  };
  return { ...p, hash: sha256Hex(canon(p)) };
}

export function checkPassport(p, now = Date.now()) {
  if (!p || !p.hash) return { ok: false, why: 'no passport' };
  if (sha256Hex(canon(p)) !== p.hash) return { ok: false, why: 'the passport was changed after it was sealed' };
  if (Date.parse(p.expiresAt) < now) return { ok: false, why: 'the passport has lapsed; ask the farmer for a new one' };
  if (!p.consent?.given) return { ok: false, why: 'no consent' };
  return { ok: true };
}

// ---- the bank's side: asked -> approved | declined | visit; visit -> approved | declined ----
export function askLoan(passport, amountBdt, now = Date.now()) {
  const c = checkPassport(passport, now);
  if (!c.ok) throw new Error(c.why);
  const a = Math.round(Number(amountBdt));
  if (!(a > 0)) throw new Error('the amount must be positive');
  return { id: `SL-${passport.id.slice(3)}`, passport, amountBdt: a, state: 'asked', history: [{ at: new Date(now).toISOString(), to: 'asked' }] };
}

export function decideLoan(req, action, { by, note = '', amountBdt, now = Date.now() } = {}) {
  if (!by) throw new Error('say who decided');
  if (!['asked', 'visit'].includes(req.state)) throw new Error(`the request is already ${req.state}`);
  const at = new Date(now).toISOString();
  const why = String(note).trim();
  if (action === 'visit') {
    if (req.state !== 'asked') throw new Error('a visit is already set');
    return { ...req, state: 'visit', history: [...req.history, { at, to: 'visit', by, note: why }] };
  }
  if (action === 'decline') {
    if (why.length < 5) throw new Error('say why, in words the farmer can read');
    if (req.passport.band === 'thin' && req.state !== 'visit') throw new Error('a thin record needs a field visit before a refusal');
    return { ...req, state: 'declined', history: [...req.history, { at, to: 'declined', by, note: why }] };
  }
  if (action === 'approve') {
    const c = checkPassport(req.passport, now);
    if (!c.ok && req.state !== 'visit') throw new Error(c.why);
    const amt = Math.round(Number(amountBdt ?? req.amountBdt));
    const cap = req.state === 'visit' ? req.passport.budgetBdt : req.passport.ceilingBdt;
    if (!(amt > 0)) throw new Error('the amount must be positive');
    if (amt > cap) throw new Error(`more than the ${req.state === 'visit' ? 'season budget' : 'suggested ceiling'} (৳${cap})`);
    return { ...req, state: 'approved', approvedBdt: amt, history: [...req.history, { at, to: 'approved', by, note: why }] };
  }
  throw new Error('unknown action');
}

// The officer's view: counts only, by band and state; no farmer ids.
export function passportSummary(reqs = []) {
  const out = { total: reqs.length, byBand: { strong: 0, fair: 0, thin: 0 }, byState: {}, approvedBdt: 0 };
  for (const r of reqs) {
    out.byBand[r.passport.band] += 1;
    out.byState[r.state] = (out.byState[r.state] ?? 0) + 1;
    if (r.state === 'approved') out.approvedBdt += r.approvedBdt;
  }
  return out;
}
