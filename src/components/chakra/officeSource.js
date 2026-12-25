// Brings the officer's Chakra the same data as the officer's pages (engine/officeBook.js words it): the farms, the district's prices,
// the markets, and the live forecast at each union, kept for this visit. Loaded only when an officer asks something.
import { fetchLiveWeather } from '../../engine/water';
import { withSavedCopy, rebaseWeather } from '../../engine/savedCopy';
import { triageFarms } from '../../engine/triage';
import { farmPrices, hatBazarsOf } from '../../engine/hatBazar';
import { officeFacts, officeSay, farmersNamed } from '../../engine/officeBook';
import { symptomOf, upazilaOfUnion } from '../../data/demo';
import { askedYears } from '../../engine/fieldHistory';
import { iso, todayDhaka } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';

const store = () => { try { return window.localStorage; } catch { return null; } };
const kept = new Map(); // union id -> { at, wx }: one forecast an hour
async function forecast(u) {
  const { lat, lon } = u.meta ?? {}, old = kept.get(u.id);
  if (!Number.isFinite(lat)) return null;
  if (old && Date.now() - old.at < 3_600_000) return old.wx;
  const wx = await withSavedCopy(() => fetchLiveWeather(lat, lon), store(), `${STORAGE_PREFIX}.wx.${lat.toFixed(2)},${lon.toFixed(2)}`, { rebase: (w) => rebaseWeather(w, iso(todayDhaka())) }).catch(() => null);
  if (wx) kept.set(u.id, { at: Date.now(), wx });
  return wx || null;
}
/** The forecasts start to load when the officer opens Chakra, so the first question does not wait for them. */
export const warmOffice = (c) => { Object.values(c.unionsAll).forEach((u) => forecast(u)); };

export async function officeData(text, c, lang) {
  const unions = Object.values(c.unionsAll), wait = new Promise((r) => { setTimeout(r, 2500); });
  const wxByUnion = {};
  await Promise.race([Promise.all(unions.map(async (u) => { const w = await forecast(u); if (w) wxByUnion[u.id] = w; })), wait]);
  const soilEc = {}, parcels = c.parcels ?? [];
  for (const [k, t] of Object.entries(c.s.soilTests ?? {})) if (t?.ec != null) soilEc[parcels.find((p) => p.id === k)?.owner ?? k] = t.ec;
  const landform = Object.fromEntries(parcels.filter((p) => p.landform && p.main).map((p) => [p.owner, p.landform]));
  const plans = unions.flatMap((u) => u.plans), wx = wxByUnion[c.s.officerUnion] ?? Object.values(wxByUnion)[0];
  const rows = Object.keys(wxByUnion).length ? triageFarms({ farms: c.upazilaFarmers, plans, wxByUnion, today: c.today, soilEc, landform }) : [];
  const from = wx?.today ?? 0; // `days` starts 92 days back
  const days = (wx?.days ?? []).slice(from, from + 7).map((d) => ({ date: d.d, high_c: d.tmax, low_c: d.tmin, rain_mm: d.rain }));
  const past = await import('./fieldBook').then((m) => m.officeHistory(text, farmersNamed(text, c.upazilaFarmers).farmers, c)).catch((e) => { console.warn('Chakra upazila history', e); return {}; });
  const named = farmersNamed(text, c.upazilaFarmers), abroad = named.farmers.length ? null : farmersNamed(text, c.farmers);
  const elsewhere = abroad?.how === 'name' || abroad?.how === 'several' ? [...new Set(abroad.farmers.map((f) => upazilaOfUnion(f.union)?.name?.[lang]))].filter(Boolean) : null;
  return officeFacts(text, { elsewhere, parcels, problemOf: symptomOf, ...past, farmers: c.upazilaFarmers, plans, requests: c.s.requests, unionName: (id) => c.unionsAll[id]?.meta, rows, prices: farmPrices(c.officerUpazila.id), hats: hatBazarsOf(c.officerUpazila.id), days, today: c.today }, lang);
}

/** The officer's question answered from the same data without any AI; null when it is about something else. `facts`: officeData() when it is already there. */
export async function officeAnswer(text, c, lang, facts = null) {
  return officeSay(text, facts ?? (await officeData(text, c, lang)), { lang, years: askedYears(text, +iso(c.today).slice(0, 4)) });
}
