// Officer triage (redesign step 5): every farm in the upazila with a plan, run through the same hazard list as the
// farmer's own field (hazards.js), ranked worst first; groups of farms with the same hazard in a union for the map;
// an SMS draft that fits the phone's part limits; and the river flood outlook for the upazila's river cell. Pure.
//
//   triageFarms({ farms, plans, wxByUnion, river, riverCell, today, soilEc, landform }) → rows, worst first
//     A farm is checked with its union's forecast (Open-Meteo at the union centre), its own crop and planting date,
//     its soil test EC if one is saved, and its field's landform (haor). Its soil water balance is not run here
//     (that needs the field's own soil and irrigation record), so "water" is never claimed clear.
//   filterTriage(rows, { union, hazard }) / triageCounts(rows)
//   hazardClusters(rows, { min }) → farms sharing a hazard in one union, with a centre for the map
//   smsDraft({ hazardId, date, advice, sign, lang }) → { text, parts, unicode, units, fits }: Bangla is sent as
//     Unicode, so a part holds 70 characters (67 when split), not 160; `parts` come from text.js smsSplit
//   floodOutlook({ river, levels, today }) → the forecast days ahead against the cell's own 90th percentile and
//     2-year level (a flow in m³/s, never a water level)
import { fieldHazards } from './hazards.js';
import { RABI_CROPS } from './crops.js';
import { smsParts, smsSplit } from './text.js';
import { parseISO, fmtDate } from './dates.js';
import { HAZARD_NAMES } from './farmerHome.js';

const RANK = { high: 2, medium: 1 };
const worstRank = (r) => (r.hazards[0] ? RANK[r.hazards[0].severity] : 0);

export function triageFarms({ farms = [], plans = [], wxByUnion = {}, river = null, riverCell = null, today, soilEc = {}, landform = {} } = {}) {
  const planOf = new Map(plans.map((p) => [p.plot_id, p]));
  const rows = farms.map((f) => {
    const plan = planOf.get(f.id);
    const crop = plan ? RABI_CROPS[plan.crop] ?? null : null;
    const wx = wxByUnion[f.union] ?? null;
    const ec = soilEc[f.id];
    const hz = crop ? fieldHazards({ crop, plantT: plan.date, today, wx, soil: ec != null ? { ec_dsm: ec } : null, field: landform[f.id] ? { landform: landform[f.id] } : null, river, riverCell }) : null;
    const hazards = hz?.hazards ?? [];
    const lead = hazards.map((h) => h.daysAhead).filter((d) => d != null);
    return {
      id: f.id, name: f.name, union: f.union, lat: f.lat, lon: f.lon, crop: plan?.crop ?? null, plantT: plan?.date ?? null,
      hazards, clear: hz?.clear ?? [], checked: !!hz, worst: hazards[0]?.severity ?? null,
      high: hazards.filter((h) => h.severity === 'high').length, soonest: lead.length ? Math.min(...lead) : null,
      stale: !!wx?.saved, // the union's forecast came from the saved copy
    };
  });
  return rows.sort((a, b) => worstRank(b) - worstRank(a) || b.high - a.high || b.hazards.length - a.hazards.length
    || (a.soonest ?? 99) - (b.soonest ?? 99) || (b.checked - a.checked) || String(a.id).localeCompare(String(b.id)));
}

export const filterTriage = (rows, { union = null, hazard = null } = {}) =>
  rows.filter((r) => (!union || r.union === union) && (!hazard || r.hazards.some((h) => h.id === hazard)));

export function triageCounts(rows) {
  const by = {};
  for (const r of rows) for (const h of r.hazards) {
    by[h.id] ??= { high: 0, medium: 0 };
    by[h.id][h.severity] += 1;
  }
  return { farms: rows.length, checked: rows.filter((r) => r.checked).length, atRisk: rows.filter((r) => r.worst).length, high: rows.filter((r) => r.worst === 'high').length, by };
}

export function hazardClusters(rows, { min = 2 } = {}) {
  const groups = new Map();
  for (const r of rows) for (const h of r.hazards) {
    const k = `${r.union}|${h.id}`;
    const g = groups.get(k) ?? { key: k, union: r.union, hazardId: h.id, severity: 'medium', ids: [], lat: 0, lon: 0, date: null };
    g.ids.push(r.id);
    g.lat += r.lat; g.lon += r.lon;
    if (h.severity === 'high') g.severity = 'high';
    if (h.date && (!g.date || h.date < g.date)) g.date = h.date;
    groups.set(k, g);
  }
  return [...groups.values()].filter((g) => g.ids.length >= min)
    .map((g) => ({ ...g, n: g.ids.length, lat: g.lat / g.ids.length, lon: g.lon / g.ids.length }))
    .sort((a, b) => RANK[b.severity] - RANK[a.severity] || b.n - a.n || a.key.localeCompare(b.key));
}

// The farms of one cluster or hazard get one message: the hazard, its date, the first piece of advice, the office.
export function smsDraft({ hazardId, date = null, advice = null, sign = '', lang = 'bn' } = {}) {
  const name = HAZARD_NAMES[hazardId]?.[lang] ?? hazardId;
  const when = date ? fmtDate(parseISO(date), lang) : null;
  const head = lang === 'bn' ? `সতর্কতা: ${name}${when ? `, ${when}` : ''}।` : `Warning: ${name}${when ? `, ${when}` : ''}.`;
  const body = advice?.[lang] ? ` ${advice[lang]}${lang === 'bn' ? '।' : '.'}` : '';
  const text = `${head}${body}${sign ? ` ${sign}` : ''}`.replace(/[।.]{2,}/g, lang === 'bn' ? '।' : '.');
  return smsInfo(text);
}

export function smsInfo(text) {
  const meta = smsParts(text);
  const parts = smsSplit(text);
  const per = meta.unicode ? (parts.length > 1 ? 67 : 70) : (parts.length > 1 ? 153 : 160);
  return { text, parts, unicode: meta.unicode, units: meta.units, perPart: per, fits: parts.every((p) => (meta.unicode ? p.length : smsParts(p).units) <= per) };
}

export function floodOutlook({ river, levels, today }) {
  if (!river?.days?.length || !levels || today == null) return null;
  const days = river.days.filter((x) => x.q != null && parseISO(x.d) > today)
    .map((x) => ({ d: x.d, q: x.q, qMax: x.qMax ?? null, high: x.q >= levels.p90, flood: x.q >= levels.ret2 }));
  if (!days.length) return null;
  const peak = days.reduce((a, x) => (x.q > a.q ? x : a));
  const first = days.find((x) => x.high) ?? null;
  return { days, peak, first, level: days.some((x) => x.flood) ? 'high' : first ? 'medium' : 'clear', p90: levels.p90, ret2: levels.ret2, p50: levels.p50 };
}
