// Saved Sentinel-2 readings are loaded only by the field, radar and science routes that display them.
import watch from './fields/field_watch.json';
import around from './fields/field_around.json';
import { PARCELS } from './parcels.js';
import { distanceKm } from '../engine/world.js';

export const WATCH = watch;
export const WATCH_PROV = watch.provenance;
export const AROUND_PROV = around.provenance;

const pics = import.meta.glob('../assets/fields/*.{jpg,png}', { eager: true, query: '?url', import: 'default' });
const picOf = (id, kind) => pics[`../assets/fields/${id}-${kind}`];

// What lies around a registered field (scripts/build/build_field_around.py), only while its pin is where it was read.
export function savedAround(p) {
  const base = PARCELS.find((x) => x.id === p.id);
  return base && distanceKm(base, p) <= 0.015 ? around.parcels[p.id] ?? null : null;
}

// The saved reading for a parcel, only while the parcel is still where (and as big as) it was when it was read.
// The saved readings cover the demo's sample outline, so a field with its own boundary is read again over that boundary.
export function savedWatch(p) {
  const base = PARCELS.find((x) => x.id === p.id);
  const w = watch.parcels[p.id];
  if (!base || !w || (p.boundary && p.boundary.source !== 'sample') || base.area_dec !== p.area_dec || distanceKm(base, p) > 0.015) return null;
  return { ...w, pictures: { tc: picOf(p.id, 'tc.jpg'), ndvi: picOf(p.id, 'ndvi.png'), date: w.latest } };
}
