// A signed-in farmer's own field, kept with the account so another phone finds it too. What is stored is where the pin
// is, the size, the last crop and the water source; the union and village are worked out here from the pin, never typed.
// Only the seven upazilas with a climate record can have one. It is the farmer's own word: no office has checked it,
// and it says nothing about who owns the land.
import { PLACES, UNIONS } from '../data/demo.js';
import { UPAZILAS } from '../data/upazilas.js';
import { IRRIGATION, RABI_CROPS } from './crops.js';
import { appUpazila } from './upazilaIds.js';
import { normDigits } from './landIds.js';
import { locate, distanceKm } from './world.js';
import { checkBoundary, cleanGeometry, polygonsOf } from './landgeom.js';

export const OWN_ID = /^OWN-[0-9a-f]{12}$/;
export const FAR_KM = 6; // further than this from every village of the upazila: the pin is not in it

// The field upazila (one of the seven) of an account, or null: there is no climate record for it yet.
export function fieldUpazila(accountUpazila) {
  const id = accountUpazila ? appUpazila(accountUpazila) : null;
  return id && UPAZILAS[id] ? id : null;
}

const num = (v) => (v === '' || v === null || v === undefined ? NaN : Number(normDigits(v)));

export function validateOwnField(input, accountUpazila) {
  const f = input && typeof input === 'object' ? input : {};
  const upazila = fieldUpazila(accountUpazila);
  if (!upazila) return { ok: false, errors: { upazila: 'no_record' } };
  const errors = {};
  const lat = Math.round(num(f.lat) * 1e6) / 1e6, lon = Math.round(num(f.lon) * 1e6) / 1e6;
  const near = Number.isFinite(lat) && Number.isFinite(lon) ? locate(lat, lon, PLACES.filter((p) => p.upazila === upazila)) : null;
  if (!near || near.km > FAR_KM) errors.place = 'place';
  const area = Math.round(num(f.area_dec));
  if (!(area >= 1 && area <= 5000)) errors.area = 'area';
  if (!Object.hasOwn(RABI_CROPS, String(f.last_crop))) errors.last_crop = 'last_crop';
  if (!Object.hasOwn(IRRIGATION, String(f.irrigation))) errors.irrigation = 'irrigation';
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, errors, value: { upazila, union: near.union, village: near.village, villageBn: near.villageBn, lat, lon, area_dec: area, last_crop: f.last_crop, irrigation: f.irrigation } };
}

export const MAX_FIELDS = 10; // the main one and nine more
const MAX_CORNERS = 400; // a boundary walked with a phone keeps a point every few metres
const text = (v, n) => String(v ?? '').replace(/[<>\p{C}]/gu, '').trim().slice(0, n) || null;

// A boundary as it may be kept: a real shape near the pin, its source as the farmer gave it, and never "checked".
export function keepBoundary(b, pin) {
  if (!b || typeof b !== 'object' || !['survey', 'gps', 'file', 'drawn'].includes(b.source) || !['Polygon', 'MultiPolygon'].includes(b.type) || !Array.isArray(b.coordinates)) return null;
  let g;
  try { g = cleanGeometry(b); } catch { return null; }
  if (!g || polygonsOf(g).flat().reduce((n, r) => n + r.length, 0) > MAX_CORNERS || !checkBoundary(g, { pin }).ok) return null;
  const round = (x) => (Array.isArray(x) ? x.map(round) : Math.round(x * 1e7) / 1e7);
  const posErr = Number(b.posErr);
  return { type: g.type, coordinates: round(g.coordinates), source: b.source, at: /^\d{4}-\d{2}-\d{2}$/.test(b.at) ? b.at : null, by: text(b.by, 80), posErr: b.posErr != null && posErr > 0 && posErr < 1000 ? posErr : null, note: text(b.note, 200), file: text(b.file, 80), checked: null, aid: b.aid === 'photo-edge' ? 'photo-edge' : null };
}

// One change to an account's fields, the same on the server and in the browser demo. `cur` is what the account has:
// the main field, with the others in `more`. body: { field } saves the main one, { add: true, field } adds one,
// { id, field } changes one, { id, boundary } sets or clears its boundary, { id, remove: true } takes it away.
export function changeOwnField(cur, body, accountUpazila, { newId, at }) {
  const no = (errors) => ({ ok: false, errors });
  const b = body && typeof body === 'object' ? body : {};
  const all = cur ? [cur, ...(cur.more ?? [])] : [];
  const pack = ([main, ...more]) => ({ ok: true, errors: {}, field: main ? { ...main, at, more: more.map(({ more: _m, ...f }) => f) } : null });
  const i = b.id ? all.findIndex((f) => f.id === b.id) : 0;
  if (b.id && i < 0) return no({ id: 'unknown' });
  if (b.remove === true) {
    if (!all.length) return no({ id: 'unknown' });
    if (i === 0 && all.length > 1) return no({ id: 'main' }); // plans and records hang on the main field's id
    return pack(all.filter((_, k) => k !== i));
  }
  if ('boundary' in b) {
    if (!all.length) return no({ id: 'unknown' });
    const { boundary: _old, ...f } = all[i];
    const kept = b.boundary === null ? null : keepBoundary(b.boundary, f);
    if (b.boundary !== null && !kept) return no({ boundary: 'boundary' });
    return pack(all.map((x, k) => (k === i ? { ...f, ...(kept ? { boundary: kept } : {}) } : x)));
  }
  const v = validateOwnField(b.field, accountUpazila);
  if (!v.ok) return no(v.errors);
  if (b.add === true && all.length) return all.length >= MAX_FIELDS ? no({ count: 'count' }) : pack([...all, { ...v.value, id: newId }]);
  if (!all.length) return pack([{ ...v.value, id: newId }]);
  // The boundary goes with the old spot when the pin moves away from it.
  const old = all[i], stays = old.boundary && distanceKm(old, v.value) <= 0.005;
  return pack(all.map((x, k) => (k === i ? { ...v.value, id: old.id, ...(stays ? { boundary: old.boundary } : {}), ...(k === 0 ? { more: old.more } : {}) } : x)));
}

// The farmer the field pages work with. The name is a plain word on purpose: this record reaches the AI and shared
// boards, and the person's real name must not (accounts/useSignedInFarmer.js puts it on the screen).
export const ownFarmer = (f) => ({ id: f.id, own: true, name: { bn: 'কৃষক', en: 'Farmer' }, union: f.union, village: f.village, villageBn: f.villageBn, lat: f.lat, lon: f.lon, area_dec: f.area_dec, last_crop: f.last_crop, irrigation: f.irrigation });
const bnNo = (n) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d]);
const ownParcel = (f, owner, n) => ({ id: f.id, owner, own: true, added: true, main: n === 0, pending: false, source: 'farmer', boundary: f.boundary ?? null,
  name: n === 0 ? { bn: 'আমার জমি', en: 'My field' } : { bn: `আমার জমি ${bnNo(n + 1)}`, en: `My field ${n + 1}` },
  upazila: f.upazila, union: f.union, village: f.village, villageBn: f.villageBn, lat: f.lat, lon: f.lon, area_dec: f.area_dec, last_crop: f.last_crop, irrigation: f.irrigation });

const ownPlace = (f) => ({ lat: f.lat, lon: f.lon, union: f.union, village: f.village, villageBn: f.villageBn, area_dec: f.area_dec, last_crop: f.last_crop, irrigation: f.irrigation });
const drop = (o, k) => { const { [k]: _gone, ...rest } = o ?? {}; return rest; };
const choose = (s, id) => (s.farmerId === id ? s : { ...s, farmerId: id, step: 0, pick: null, priorities: [], fieldCheck: null, daysAfter: null, seenAdvisories: 0, remoteMsgs: [] });

// The store's state with this account's fields in it. The same save again changes nothing; a newer one (made here or on
// another phone) replaces what this phone had. The season stays on the field being planned while that field exists.
export function withOwnField(s, field) {
  if (!field || !UNIONS.some((u) => u.id === field.union)) return s;
  if (s.own?.id === field.id && s.own.at === field.at) return choose(s, field.id);
  const all = [field, ...(field.more ?? [])];
  const active = all.find((f) => f.id === s.activeParcel?.[field.id]) ?? field;
  const others = Object.fromEntries(Object.entries(s.parcelEdits ?? {}).filter(([, p]) => !(p.own && p.owner === field.id)));
  return choose({
    ...s, own: field, parcelEdits: { ...others, ...Object.fromEntries(all.map((f, n) => [f.id, ownParcel(f, field.id, n)])) },
    fields: active === field ? drop(s.fields, field.id) : { ...s.fields, [field.id]: { ...ownPlace(active), confirmed: true } },
    activeParcel: { ...s.activeParcel, [field.id]: active.id }, pick: null,
    confirmed: (s.confirmed ?? []).map((p) => (p.plot_id === field.id ? { ...p, union: active.union, area_dec: active.area_dec } : p)),
  }, field.id);
}
// Signed out: the pages go back to a sample field. What was drawn stays under the field's random id, shown to nobody.
export const withoutOwnField = (s, sampleId) => (s.own ? choose({ ...s, own: null }, sampleId) : s);
