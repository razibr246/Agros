// Companion crops (সাথী ফসল) for the season planner: which tested pairs fit a crop, how far from the farmer they were
// tested, the trial's fertiliser scaled to the farmer's own land, and what the land equivalent ratio means on it.
// Pure; the records and their sources are in src/data/support/intercrops.js.
import { INTERCROPS, NONE_FOUND } from '../data/support/intercrops.js';
import { bnDigits } from './dates.js';

export const DECIMAL_HA = 0.004047;

// Nutrient in each fertiliser as sold in Bangladesh (the shares the BARC Fertilizer Recommendation Guide works with):
// urea 46% N, TSP 20% P, MoP 50% K, gypsum 18% S, zinc sulphate (monohydrate) 36% Zn, boric acid 17% B.
export const PRODUCT = {
  N: { id: 'urea', bn: 'ইউরিয়া', en: 'Urea', share: 0.46 },
  P: { id: 'tsp', bn: 'টিএসপি', en: 'TSP', share: 0.2 },
  K: { id: 'mop', bn: 'এমওপি', en: 'MoP', share: 0.5 },
  S: { id: 'gypsum', bn: 'জিপসাম', en: 'Gypsum', share: 0.18 },
  Zn: { id: 'zinc', bn: 'দস্তা (জিংক সালফেট)', en: 'Zinc sulphate', share: 0.36 },
  B: { id: 'boron', bn: 'বোরন (বরিক এসিড)', en: 'Boric acid', share: 0.17 },
};
const BY_ID = Object.fromEntries(Object.values(PRODUCT).map((p) => [p.id, p]));
// P2O5 and K2O to the element (molar masses).
export const OXIDE = { P2O5: { el: 'P', f: 0.4364 }, K2O: { el: 'K', f: 0.8301 } };

const VERDICT_ORDER = { best: 0, good: 1, conditional: 2, unproven: 3, avoid: 4 };
const EVIDENCE_RANK = { bd2: 3, bd1: 2, abroad: 1 };

export function km(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// The tested pairs that involve this crop, best first: what the trial advises, then how strong the evidence, then
// how near it was tested. `role` says whether the farmer's crop was the main crop, the added one, or the relay crop.
export function companionsFor(cropId, where = null) {
  const out = [];
  for (const rec of INTERCROPS) {
    const role = rec.main === cropId ? 'main' : rec.partner === cropId ? 'partner' : null;
    if (!role || (rec.appliesTo && !rec.appliesTo.includes(cropId))) continue;
    const dist = where?.lat != null && rec.place?.lat != null ? km(where, rec.place) : null;
    out.push({ rec, role, km: dist == null ? null : Math.round(dist / 10) * 10 });
  }
  out.sort((a, b) => VERDICT_ORDER[a.rec.verdict] - VERDICT_ORDER[b.rec.verdict]
    || EVIDENCE_RANK[b.rec.evidence] - EVIDENCE_RANK[a.rec.evidence]
    || (a.km ?? 1e9) - (b.km ?? 1e9));
  return out;
}

export const noneFound = (cropId) => NONE_FOUND[cropId] ?? null;
export const recordById = (id) => INTERCROPS.find((r) => r.id === id) ?? null;

const round = (x, dp = 1) => { const k = 10 ** dp; return Math.round(x * k) / k; };

// The trial's fertiliser, per hectare, scaled to the farmer's land. Each line: the nutrient (kg), the fertiliser to
// buy (kg) and the same in grams when it is under a kilo. `asWritten` doses are scaled but not converted.
export function fertFor(rec, areaDec) {
  const f = rec?.fert;
  if (!f || !(areaDec > 0)) return null;
  const ha = areaDec * DECIMAL_HA;
  const lines = [];
  if (f.basis === 'product') {
    for (const [id, kgHa] of Object.entries(f.perHa)) {
      const p = BY_ID[id];
      lines.push({ nutrient: null, product: p, perHa: kgHa, kg: round(kgHa * ha, 2) });
    }
  } else if (f.basis === 'nutrient') {
    for (const [k, v] of Object.entries(f.perHa)) {
      const ox = OXIDE[k];
      const el = ox ? ox.el : k;
      const elHa = ox ? v * ox.f : v;
      const p = PRODUCT[el];
      lines.push({ nutrient: el, written: k, perHa: v, nutrientKg: round(elHa * ha, 2), product: p, kg: p ? round((elHa / p.share) * ha, 2) : null });
    }
  } else {
    for (const [k, v] of Object.entries(f.perHa)) lines.push({ nutrient: k, written: k, perHa: v, asWritten: round(v * ha, 2), product: null, kg: null });
  }
  return { ha: round(ha, 4), basis: f.basis, lines, extra: f.extra ?? null };
}

// grams under a kilo, otherwise kilos with one decimal
export function weightWord(kg, lang = 'en') {
  if (kg == null) return null;
  if (kg < 1) return lang === 'bn' ? `${bnDigits(Math.round(kg * 1000))} গ্রাম` : `${Math.round(kg * 1000)} g`;
  return lang === 'bn' ? `${bnDigits(round(kg, 1))} কেজি` : `${round(kg, 1)} kg`;
}

// LER on the farmer's land: separate plots giving the same harvest would need area × LER.
export function landEquivalent(rec, areaDec) {
  const ler = rec?.findings?.ler;
  if (!ler || !(areaDec > 0)) return null;
  const soleDec = Math.round(areaDec * ler);
  return { ler, areaDec, soleDec, extraDec: soleDec - areaDec };
}

// Main and added crop on one day axis (day 0 = main crop sown or transplanted; relay: day 0 = the Aman harvest).
export function timeline(rec) {
  const bars = [];
  if (rec.mainDays) bars.push({ who: 'main', ...rec.mainDays });
  if (rec.partnerDays) bars.push({ who: 'partner', ...rec.partnerDays });
  if (!bars.length) return null;
  const marks = [...new Set((rec.steps ?? []).filter((s) => s.day != null).map((s) => s.day))].sort((a, b) => a - b);
  const from = Math.min(...bars.map((b) => b.from), ...marks), to = Math.max(...bars.map((b) => b.to), ...marks);
  return { from, to, bars, marks };
}

// One repeating unit of rows, left to right, for the field drawing: 'M' main, 'P' added crop.
export function rowUnit(rec) {
  const p = rec?.pattern;
  if (!p) return null;
  if (p.broadcast) return { broadcast: true, unit: ['M'] };
  // added rows go between main rows: M P P P | M  or  M M M P | M M M P
  return { broadcast: false, unit: [...Array(p.main).fill('M'), ...Array(p.partner).fill('P')] };
}

// Every record must carry its source, place, findings in both languages, and a known kind, verdict and evidence.
export function checkRecords(list = INTERCROPS) {
  const bad = [];
  const ids = new Set();
  for (const r of list) {
    if (ids.has(r.id)) bad.push(`${r.id}: duplicate id`);
    ids.add(r.id);
    if (!/^https:\/\//.test(r.source?.url ?? '')) bad.push(`${r.id}: no https source`);
    if (!r.source?.title || !r.source?.year) bad.push(`${r.id}: source needs title and year`);
    if (!r.findings?.bn || !r.findings?.en) bad.push(`${r.id}: findings need bn and en`);
    if (!r.place?.bn || !r.place?.en) bad.push(`${r.id}: place needs bn and en`);
    if (!(r.verdict in VERDICT_ORDER)) bad.push(`${r.id}: unknown verdict`);
    if (!(r.evidence in EVIDENCE_RANK)) bad.push(`${r.id}: unknown evidence`);
    if (!['intercrop', 'relay', 'mixed'].includes(r.kind)) bad.push(`${r.id}: unknown kind`);
    for (const s of r.steps ?? []) if (!s.bn || !s.en) bad.push(`${r.id}: a step needs bn and en`);
    for (const c of r.cautions ?? []) if (!c.bn || !c.en) bad.push(`${r.id}: a caution needs bn and en`);
    if (r.fert?.basis === 'asWritten' && !r.fertNote) bad.push(`${r.id}: an ambiguous dose needs fertNote`);
  }
  return bad;
}
