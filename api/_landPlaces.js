// Where an application's upazila and union are, for the land agent on the server. The outlines are the same files the
// maps draw (geoBoundaries ADM3 / BBS); an upazila without one leaves that check "not available", never guessed.
import godagari from '../src/data/geo/godagari_boundary.json' with { type: 'json' };
import dhamrai from '../src/data/geo/dhamrai_boundary.json' with { type: 'json' };
import sitakunda from '../src/data/geo/sitakunda_boundary.json' with { type: 'json' };
import dacope from '../src/data/geo/dacope_boundary.json' with { type: 'json' };
import bakerganj from '../src/data/geo/bakerganj_boundary.json' with { type: 'json' };
import gangachara from '../src/data/geo/gangachara_boundary.json' with { type: 'json' };
import gowainghat from '../src/data/geo/gowainghat_boundary.json' with { type: 'json' };
import { UNIONS } from '../src/data/demo.js';

const RING = { godagari, dhamrai, sitakunda, dacope, bakerganj, gangachara, gowainghat };
export function landPlace(app, others = []) {
  const u = UNIONS.find((x) => x.id === app.union && x.upazila === app.officeUpazila);
  return { upazilaRing: RING[app.officeUpazila]?.ring ?? null, unionCentre: u ? { lat: u.lat, lon: u.lon } : null, others };
}
