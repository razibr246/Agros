// The road map a trip is drawn on, loaded once: the OSM main-road graph and the fine line of every road.
import { buildGraph, haversineKm } from '../engine/exchange';
import { roadTrip, joinTrip } from '../engine/tripRoute';
import { readTile, network, localRoute, tilesFor } from '../engine/localRoads';
import { readNames, alongWay, tilesAlong, AHEAD_KM } from '../engine/onTheWay';
import { fineShapes } from '../engine/roadTrack';

let ready = null;
export const loadRoads = () => (ready ??= (async () => {
  const [m, buf] = await Promise.all([import('../data/region/roads_bd.json'), fetch(`${import.meta.env.BASE_URL}geo/roads_fine.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)]);
  const roads = m.default; let shapeOf = null; try { shapeOf = buf && fineShapes(buf, roads); } catch { /* not our file: the coarser lines do */ }
  return { roads, graph: buildGraph(roads), shapeOf };
})().catch((e) => { ready = null; throw e; }));
export const loadRoadGraph = () => loadRoads().then((r) => r.graph);

// Village roads, from the same map tiles the 3D map draws (OpenFreeMap). Only the tiles about the two places are asked for.
const OMT = 'https://tiles.openfreemap.org/planet', tiles = new Map(); let where = null;
const raw = ([z, x, y]) => { const k = `${z}/${x}/${y}`; if (!tiles.has(k)) { if (tiles.size > 120) tiles.clear(); tiles.set(k, (async () => { where ??= fetch(OMT).then((r) => r.json()).then((j) => j.tiles[0]); const r = await fetch((await where).replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: AbortSignal.timeout(9000) }); return r.ok ? await r.arrayBuffer() : null; })().catch(() => { tiles.delete(k); where = null; return null; })); } return tiles.get(k); };
const tile = async (t) => { const b = await raw(t); return b ? readTile(b, ...t) : []; }, names = async (t) => { const b = await raw(t); return b ? readNames(b, ...t) : { towns: [], stops: [], rivers: [] }; };
async function village(a, b, reach) { const list = tilesFor(a, b); if (!list) return null; const lines = (await Promise.all(list.map(tile))).flat(); return lines.length ? localRoute(network(lines), a, b, reach) : null; }

/** The whole way between two places, village roads included. */
export async function wayBetween(from, to) {
  const straight = haversineKm(from, to), roads = await loadRoads().catch(() => null), main = roads && roadTrip(roads, from, to);
  if (straight < 9) { const only = await village(from, to, 1.2); if (only && (!main || only.km < main.km * 1.25)) return joinTrip({ from, to, only }); }
  if (!main) return joinTrip({ from, to });
  const [first, last] = await Promise.all([village(from, main.path[1], 1.2), village(main.path.at(-2), to, 1.2)]);
  return joinTrip({ from, to, main, first, last });
}

/** Real names on the way (engine/onTheWay.js): towns and rivers of the whole trip, and what stands at the roadside from
 *  `km` on for the next few kilometres (those need the detailed tiles, so not for the whole way at once). */
export const townsOn = async (trip) => alongWay(trip, (await Promise.all(tilesAlong(trip, 10).map(names))).map((t) => ({ ...t, stops: [] })));
export const stopsOn = async (trip, km) => alongWay(trip, (await Promise.all(tilesAlong(trip, 14, km - 0.5, km + AHEAD_KM, 12).map(names))).map((t) => ({ towns: [], rivers: [], stops: t.stops })));
