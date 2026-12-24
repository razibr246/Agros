// One id for an upazila, whichever list it came from: the app's seven ("dhamrai", data/upazilas.js) or the national
// 495 + city corporations ("dhaka-dhamrai", data/region/upazilas_bd.json). Accounts, approvals and disputes store the
// national id, so an officer of the seven and a sign-up from the national picker meet on the same key.
import upazilasBd from '../data/region/upazilas_bd.json' with { type: 'json' };
import { UPAZILAS } from '../data/upazilas.js';

const NATIONAL = new Map(upazilasBd.upazilas.map((u) => [u.id, u]));
const SHORT = new Map(Object.values(UPAZILAS).map((u) => {
  const hit = upazilasBd.upazilas.find((x) => x.en.toLowerCase() === u.name.en.toLowerCase() && x.district.en.toLowerCase() === u.district.en.toLowerCase());
  return [u.id, hit?.id ?? null];
}));

export function canonicalUpazila(id) {
  const k = String(id ?? '').trim().toLowerCase();
  if (NATIONAL.has(k)) return k;
  return SHORT.get(k) ?? null;
}
// The id the maps, unions and land applications use: the short one for the app's seven, the national one elsewhere.
const APP = new Map([...SHORT].filter(([, n]) => n).map(([k, n]) => [n, k]));
export const appUpazila = (id) => { const c = canonicalUpazila(id); return c ? APP.get(c) ?? c : null; };
export function upazilaPlace(id) {
  const u = NATIONAL.get(canonicalUpazila(id));
  return u ? { id: appUpazila(id), name: { bn: u.bn ?? u.en, en: u.en }, district: u.district, center: u.hq } : null;
}
export const knownUpazila = (id) => canonicalUpazila(id) !== null;
export function upazilaName(id, lang = 'en') {
  const u = NATIONAL.get(canonicalUpazila(id));
  return u ? `${u[lang] ?? u.en}, ${u.district[lang] ?? u.district.en}` : String(id ?? '');
}
