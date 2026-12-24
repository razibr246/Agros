// What the land agent needs to know about a place, in the browser (the server has api/_landPlaces.js).
import { GEO } from '../data/geo';
import { UNIONS } from '../data/demo';
import { UPAZILAS } from '../data/upazilas';
import { upazilaPlace } from '../engine/upazilaIds';

export const landCtx = (app, others = []) => {
  const u = UNIONS.find((x) => x.id === app.union);
  return { upazilaRing: GEO[app.officeUpazila]?.boundary?.ring, unionCentre: u ? { lat: u.lat, lon: u.lon } : null, others };
};
/** Name, district and centre of any upazila: the app's seven, or one from the national list. */
export const placeOf = (id) => (UPAZILAS[id] ? { name: UPAZILAS[id].name, district: UPAZILAS[id].district, center: UPAZILAS[id].center } : upazilaPlace(id));
export const unionName = (id) => UNIONS.find((u) => u.id === id) ?? { bn: id, en: id };
