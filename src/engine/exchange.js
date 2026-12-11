// National harvest exchange between upazila offices: one office posts a surplus, another a deficit of the same crop,
// and a truck moves the produce between them on real roads. Pure functions; the page (pages/officer/NationalExchange)
// and the 300-office simulation (engine/exchangeSim.js) both run on them.
//
// Every number that is not the user's own comes from a cited source (docs/THRESHOLDS.md, "National exchange"):
//   truck rate   $0.095 per ton-km for the common seven-ton truck  World Bank 2020, Moving Forward: Connectivity and
//                (range $0.06–0.12, ADB 2025)                     Logistics to Sustain Bangladesh's Success, p.69 (PDF)
//   taka         Tk 122.032 per US$ (1 Aug 2025)                   ADB TA report 59189-001, Aug 2025, currency equivalents
//   speed        19 km/h average for trucks, from GPS data         World Bank 2020, PDF p.73 (40 km/h uncongested)
//   tomato       keeps 7 days at ambient 20–25 °C, untreated       Nasrin et al. 2008, Bangladesh J. Agril. Res. 33(4)
//   potato       25% weight lost after two months at household     Horticulture Innovation Lab / CIP Bangladesh handout
//                conditions (keeps for weeks; no trip limit)
// Grain and oilseed are not perishable on the scale of a truck trip; no limit is applied to them (a rule, not a source).
// A truck's position between handovers is an estimate from the road route and the 19 km/h average, never a GPS fix,
// unless a GPS report was received; every position says which it is.

export const RATE_USD_PER_TKM = 0.095;
export const RATE_USD_RANGE = [0.06, 0.12];
export const TK_PER_USD = 122.032;
export const TRUCK_KMH = 19;
export const TRUCK_KMH_FREE = 40;
export const TRUCK_TONS = 7;
export const HOUR = 3600_000;
export const DAY = 24 * HOUR;

/** How long each crop keeps at ambient temperature, in hours; null = not perishable on a trip's scale. */
export const KEEPS_HOURS = { tomato: 7 * 24, potato: null, rice: null, boro: null, aman: null, mustard: null, onion: null };
export const PERISHABLE_SHARE_LIMIT = 0.5; // rule: a trip may use at most half the crop's keeping time (sale time left)

/** Requests nobody answered, and listings nobody reconfirmed, expire so their tons are not held forever (rules). */
export const REQUEST_TTL = 24 * HOUR;
export const LISTING_TTL = 7 * DAY;

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
export function haversineKm(a, b) {
  const [la1, lo1] = a, [la2, lo2] = b;
  const x = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

// ---------------------------------------------------------------------------------------------------------------
// Road network. roads = { nodes: [[lat, lon], …], edges: [[a, b, km, ref?], …] } (generated from OpenStreetMap by
// scripts/build/build_roads.mjs). Routing is Dijkstra on road km; a closed edge (hartal, flood) is skipped.
// ---------------------------------------------------------------------------------------------------------------

export function buildGraph(roads) {
  const n = roads.nodes.length;
  const adj = Array.from({ length: n }, () => []);
  roads.edges.forEach(([a, b, km, ref], i) => { adj[a].push([b, km, i]); adj[b].push([a, km, i]); });
  // a coarse grid so the nearest road node is found without scanning every node
  const cell = 0.25, grid = new Map();
  roads.nodes.forEach(([la, lo], i) => {
    const k = `${Math.floor(la / cell)}:${Math.floor(lo / cell)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  return { nodes: roads.nodes, edges: roads.edges, adj, grid, cell, refs: roads.edges.map((e) => e[3] ?? null) };
}

/** Nearest road node to a point, searching the grid ring by ring. */
export function nearestNode(g, p) {
  const [la, lo] = p, ci = Math.floor(la / g.cell), cj = Math.floor(lo / g.cell);
  let best = -1, bestD = Infinity;
  for (let r = 0; r < 12; r++) {
    for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      for (const k of g.grid.get(`${i}:${j}`) ?? []) { const d = haversineKm(p, g.nodes[k]); if (d < bestD) { bestD = d; best = k; } }
    }
    if (best >= 0 && bestD < r * g.cell * 111 * 0.9) break;
  }
  return best < 0 ? null : { node: best, km: bestD };
}

class Heap {
  constructor() { this.a = []; }
  push(x) { const a = this.a; a.push(x); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

/** The road distance from an upazila's centre to the nearest main road is not on the map: counted as the straight
 *  line × this factor (a rule; local roads wind). */
export const ACCESS_DETOUR = 1.3;
/** An office more than this far (straight line) from the mapped main roads is treated as not reachable by truck: on
 *  the Bangladesh map these are the islands (Bhola, Hatiya, Sandwip, Monpura) that need a ferry, which is not modelled. */
export const MAX_ACCESS_KM = 15;

/**
 * Road route between two points. Returns { km, path: [[lat, lon], …], roadKm, accessKm, refs } or null when no road
 * connects them (or every connecting road is closed). closed: Set of edge indices that cannot be used.
 */
export function routeBetween(g, from, to, { closed } = {}) {
  const tree = routeTree(g, from, { closed, stopAt: to });
  return tree ? tree.to(to) : null;
}

/**
 * Shortest roads from one point to every road junction (one Dijkstra), for an office that quotes many destinations.
 * Returns { to(point) } giving the same answer as routeBetween, or null when `from` is too far from any road.
 * stopAt: a single destination, to stop early.
 */
export function routeTree(g, from, { closed, stopAt } = {}) {
  const s = nearestNode(g, from);
  if (!s || s.km > MAX_ACCESS_KM) return null;
  const stopNode = stopAt ? nearestNode(g, stopAt)?.node : -1;
  const n = g.nodes.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), via = new Int32Array(n).fill(-1);
  dist[s.node] = 0;
  const h = new Heap(); h.push([0, s.node]);
  while (h.size) {
    const [d, u] = h.pop();
    if (d > dist[u]) continue;
    if (u === stopNode) break;
    for (const [v, km, ei] of g.adj[u]) {
      if (closed?.has(ei)) continue;
      const nd = d + km;
      if (nd < dist[v]) { dist[v] = nd; prev[v] = u; via[v] = ei; h.push([nd, v]); }
    }
  }
  return {
    to(to) {
      const t = nearestNode(g, to);
      if (!t || t.km > MAX_ACCESS_KM || !Number.isFinite(dist[t.node])) return null;
      const nodes = [], refs = new Set(), edges = [];
      for (let u = t.node; u !== -1; u = prev[u]) { nodes.push(u); if (via[u] >= 0) { edges.push(via[u]); if (g.refs[via[u]]) refs.add(g.refs[via[u]]); } }
      nodes.reverse(); edges.reverse();
      const accessKm = (s.km + t.km) * ACCESS_DETOUR;
      const roadKm = dist[t.node];
      return { km: round1(roadKm + accessKm), roadKm: round1(roadKm), accessKm: round1(accessKm), path: [from, ...nodes.map((i) => g.nodes[i]), to], edges, refs: [...refs].sort() };
    },
  };
}

const round1 = (x) => Math.round(x * 10) / 10;
const round2 = (x) => Math.round(x * 100) / 100;

// ---------------------------------------------------------------------------------------------------------------
// Quote: what moving `tons` of a crop costs and whether it arrives saleable. Arithmetic over the cited figures.
// ---------------------------------------------------------------------------------------------------------------

export function keepsHours(cropId) { return KEEPS_HOURS[cropId] ?? null; }

/** ageHours: how long the produce has already waited since harvest (the surplus listing's age). A perishable trip
 *  must fit in half of the keeping time that is left, so there is still time to sell it on arrival (rule). */
export function quoteTransfer({ km, tons, cropId, originPriceTk, destPriceTk, ageHours = 0 }) {
  const tkPerTkm = RATE_USD_PER_TKM * TK_PER_USD;
  const costTk = tons * km * tkPerTkm;
  const costPerKg = costTk / (tons * 1000);
  const [lo, hi] = RATE_USD_RANGE.map((r) => (tons * km * r * TK_PER_USD) / (tons * 1000));
  const driveHours = km / TRUCK_KMH;
  const keeps = keepsHours(cropId);
  const left = keeps == null ? null : Math.max(0, keeps - Math.max(0, ageHours));
  const shelfShare = keeps ? (left > 0 ? driveHours / left : Infinity) : null;
  const fresh = keeps == null || shelfShare <= PERISHABLE_SHARE_LIMIT;
  const landed = Number.isFinite(originPriceTk) ? originPriceTk + costPerKg : null;
  const marginPerKg = landed != null && Number.isFinite(destPriceTk) ? destPriceTk - landed : null;
  return {
    km, tons, trucks: Math.ceil(tons / TRUCK_TONS),
    tkPerTonKm: round2(tkPerTkm), costTk: Math.round(costTk), costPerKg: round2(costPerKg), costPerKgRange: [round2(lo), round2(hi)],
    driveHours: round1(driveHours), freeFlowHours: round1(km / TRUCK_KMH_FREE),
    keepsHours: keeps, keepsLeftHours: left == null ? null : round1(left), shelfShare: shelfShare == null || !Number.isFinite(shelfShare) ? shelfShare : round2(shelfShare), fresh,
    landedPriceTk: landed == null ? null : round2(landed), marginPerKg: marginPerKg == null ? null : round2(marginPerKg),
    worthIt: marginPerKg == null ? null : marginPerKg > 0,
    tags: ['RULE'],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Ledger. State = { seq, listings: {id: listing}, transfers: {id: transfer}, events: [] }. Every change goes through
// `exchangeReduce`, which refuses anything that would hold more tons than exist, mix crops, or skip a person's step.
//   listing  { id, office, kind: 'surplus'|'deficit', cropId, tons, reserved, done, priceTk, postedAt, confirmedAt }
//   transfer { id, from, to, cropId, tons, status, route, quote, requestedBy, times: {}, gps: [], code }
// Status: requested → accepted → in_transit → delivered;  or declined / expired / cancelled / spoiled.
// ---------------------------------------------------------------------------------------------------------------

export const OPEN = new Set(['requested', 'accepted', 'in_transit']);

export function emptyExchange() { return { seq: 0, listings: {}, transfers: {}, events: [] }; }

export function available(listing) { return Math.max(0, round2(listing.tons - listing.reserved - listing.done)); }

export function listingLive(listing, now) {
  return available(listing) > 0 && now - (listing.confirmedAt ?? listing.postedAt) <= LISTING_TTL;
}

const err = (state, code, msg) => ({ state, error: { code, msg } });

function log(state, at, type, data) {
  const events = state.events.length > 500 ? state.events.slice(-400) : state.events.slice();
  events.push({ n: state.seq + 1, at, type, ...data });
  return { ...state, seq: state.seq + 1, events };
}

/** A short code the receiving officer reads from the driver's slip to confirm delivery (not a security token). */
export function handoverCode(id, salt = 0) {
  let h = 2166136261 ^ salt;
  for (const ch of String(id)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return String((h >>> 0) % 1_000_000).padStart(6, '0');
}

/**
 * Apply one action. Returns { state, error?, id? }. Actions:
 *  post     { office, kind, cropId, tons, priceTk, at }
 *  confirm  { listingId, office, at, tons? }         the office says the listing still stands (optionally new tons)
 *  request  { fromId, toId, tons, by, at, route }    the deficit office asks for part of a surplus
 *  accept   { id, by, at }                           the surplus office agrees
 *  decline  { id, by, at }
 *  dispatch { id, by, at }                           the truck leaves the surplus office
 *  gps      { id, at, lat, lon }                     a position reported from the truck (driver's phone)
 *  deliver  { id, by, at, code }                     the deficit office confirms arrival with the slip code
 *  cancel   { id, by, at }
 *  tick     { at }                                   expiry and spoilage at time `at`
 */
export function exchangeReduce(state, a) {
  const at = a.at;
  if (!Number.isFinite(at)) return err(state, 'E_TIME', 'every action needs a time');
  switch (a.type) {
    case 'post': {
      if (!(a.tons > 0) || !a.office || !a.cropId || !['surplus', 'deficit'].includes(a.kind)) return err(state, 'E_LISTING', 'a listing needs an office, a crop, surplus or deficit, and tons above 0');
      const id = `L${state.seq + 1}`;
      const listing = { id, office: a.office, kind: a.kind, cropId: a.cropId, tons: round2(a.tons), reserved: 0, done: 0, priceTk: a.priceTk ?? null, postedAt: at, confirmedAt: at };
      const s = log({ ...state, listings: { ...state.listings, [id]: listing } }, at, 'post', { listing: id, office: a.office });
      return { state: s, id };
    }
    case 'confirm': {
      const l = state.listings[a.listingId];
      if (!l) return err(state, 'E_NOT_FOUND', 'no such listing');
      if (l.office !== a.office) return err(state, 'E_NOT_YOURS', 'only the office that posted a listing can confirm it');
      const tons = a.tons == null ? l.tons : round2(a.tons);
      if (tons < l.reserved + l.done) return err(state, 'E_BELOW_RESERVED', 'tons cannot drop below what is already promised');
      return { state: log({ ...state, listings: { ...state.listings, [l.id]: { ...l, tons, confirmedAt: at } } }, at, 'confirm', { listing: l.id }) };
    }
    case 'request': {
      const from = state.listings[a.fromId], to = state.listings[a.toId];
      if (!from || !to) return err(state, 'E_NOT_FOUND', 'no such listing');
      if (from.kind !== 'surplus' || to.kind !== 'deficit') return err(state, 'E_KIND', 'a transfer goes from a surplus to a deficit');
      if (from.cropId !== to.cropId) return err(state, 'E_CROP', 'the surplus and the deficit are different crops');
      if (from.office === to.office) return err(state, 'E_SELF', 'an office cannot send to itself');
      if (a.by !== to.office) return err(state, 'E_NOT_YOURS', 'only the deficit office can ask for a transfer to itself');
      if (!listingLive(from, at)) return err(state, 'E_STALE', 'the surplus is used up or was not reconfirmed in the last 7 days');
      if (!listingLive(to, at)) return err(state, 'E_STALE', 'the deficit is filled or was not reconfirmed in the last 7 days');
      const tons = round2(a.tons);
      if (!(tons > 0)) return err(state, 'E_TONS', 'tons must be above 0');
      if (tons > available(from)) return err(state, 'E_OVER', `only ${available(from)} t of this surplus is still free`);
      if (tons > available(to)) return err(state, 'E_OVER', `the deficit needs only ${available(to)} t more`);
      if (!a.route) return err(state, 'E_NO_ROAD', 'no open road connects these upazilas');
      const quote = quoteTransfer({ km: a.route.km, tons, cropId: from.cropId, originPriceTk: from.priceTk, destPriceTk: to.priceTk, ageHours: (at - from.postedAt) / HOUR });
      if (!quote.fresh) return err(state, 'E_SHELF', `the trip takes ${quote.driveHours} h, more than half of the ${quote.keepsLeftHours} h this crop still keeps`);
      const id = `T${state.seq + 1}`;
      const transfer = { id, from: from.id, to: to.id, fromOffice: from.office, toOffice: to.office, cropId: from.cropId, tons, status: 'requested', route: { km: a.route.km, path: a.route.path, refs: a.route.refs ?? [] }, quote, requestedBy: a.by, times: { requested: at }, gps: [], code: handoverCode(id, state.seq) };
      const listings = { ...state.listings, [from.id]: { ...from, reserved: round2(from.reserved + tons) }, [to.id]: { ...to, reserved: round2(to.reserved + tons) } };
      return { state: log({ ...state, listings, transfers: { ...state.transfers, [id]: transfer } }, at, 'request', { transfer: id, tons }), id };
    }
    case 'accept': case 'decline': case 'dispatch': case 'deliver': case 'cancel': case 'gps': {
      const t = state.transfers[a.id];
      if (!t) return err(state, 'E_NOT_FOUND', 'no such transfer');
      const need = { accept: ['requested', t.fromOffice], decline: ['requested', t.fromOffice], dispatch: ['accepted', t.fromOffice], deliver: ['in_transit', t.toOffice] }[a.type];
      if (a.type === 'gps') {
        if (t.status !== 'in_transit') return err(state, 'E_STATE', 'positions are taken only while the truck is on the road');
        if (!Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return err(state, 'E_GPS', 'a position needs a latitude and longitude');
        const gps = [...t.gps.slice(-49), { at, lat: a.lat, lon: a.lon }];
        return { state: { ...state, transfers: { ...state.transfers, [t.id]: { ...t, gps } } } };
      }
      if (a.type === 'cancel') {
        if (!OPEN.has(t.status) || t.status === 'in_transit') return err(state, 'E_STATE', 'only a transfer that has not left can be cancelled');
        if (a.by !== t.fromOffice && a.by !== t.toOffice) return err(state, 'E_NOT_YOURS', 'only the two offices can cancel');
        return { state: close(state, t, 'cancelled', at, 'cancel') };
      }
      if (t.status !== need[0]) return err(state, 'E_STATE', `this transfer is ${t.status}; ${a.type} needs it ${need[0]}`);
      if (a.by !== need[1]) return err(state, 'E_NOT_YOURS', `only ${need[1]} can ${a.type} this transfer`);
      if (a.type === 'decline') return { state: close(state, t, 'declined', at, 'decline') };
      if (a.type === 'deliver') {
        if (String(a.code ?? '') !== t.code) return err(state, 'E_CODE', 'the code on the driver’s slip does not match');
        return { state: close(state, t, 'delivered', at, 'deliver') };
      }
      // a perishable load is checked again when it is accepted and when it leaves: days spent waiting for a person
      // eat into its keeping time, and a load that can no longer arrive saleable must not be put on a truck
      if (t.quote.keepsHours) {
        const q = quoteTransfer({ km: t.route.km, tons: t.tons, cropId: t.cropId, ageHours: (at - state.listings[t.from].postedAt) / HOUR });
        if (!q.fresh) return err(state, 'E_SHELF', `this load has ${q.keepsLeftHours} h of keeping time left; the ${q.driveHours} h trip needs at least twice that`);
      }
      const status = a.type === 'accept' ? 'accepted' : 'in_transit';
      const times = { ...t.times, [status]: at };
      if (a.type === 'dispatch') times.eta = at + (t.quote.driveHours * HOUR);
      return { state: log({ ...state, transfers: { ...state.transfers, [t.id]: { ...t, status, times } } }, at, a.type, { transfer: t.id }) };
    }
    case 'tick': {
      let s = state;
      for (const t of Object.values(state.transfers)) {
        if (t.status === 'requested' && at - t.times.requested > REQUEST_TTL) s = close(s, t, 'expired', at, 'expire');
        else if ((t.status === 'requested' || t.status === 'accepted') && t.quote.keepsHours
          && !quoteTransfer({ km: t.route.km, tons: t.tons, cropId: t.cropId, ageHours: (at - state.listings[t.from].postedAt) / HOUR }).fresh) s = close(s, t, 'expired', at, 'shelf');
        else if (t.status === 'in_transit' && t.quote.keepsHours && at - state.listings[t.from].postedAt > t.quote.keepsHours * HOUR) s = close(s, t, 'spoiled', at, 'spoil');
      }
      return { state: s };
    }
    default: return err(state, 'E_ACTION', `unknown action ${a.type}`);
  }
}

// A transfer that ends gives back its reservation; a delivered one moves the tons to `done` on both listings.
function close(state, t, status, at, type) {
  const from = state.listings[t.from], to = state.listings[t.to];
  const moved = status === 'delivered' ? t.tons : 0;
  const listings = {
    ...state.listings,
    [from.id]: { ...from, reserved: round2(Math.max(0, from.reserved - t.tons)), done: round2(from.done + (status === 'delivered' || status === 'spoiled' ? t.tons : 0)) },
    [to.id]: { ...to, reserved: round2(Math.max(0, to.reserved - t.tons)), done: round2(to.done + moved) },
  };
  const tr = { ...t, status, times: { ...t.times, [status]: at } };
  return log({ ...state, listings, transfers: { ...state.transfers, [t.id]: tr } }, at, type, { transfer: t.id });
}

/** Move finished business out of the live ledger: transfers that ended, and listings that can no longer take a
 *  request (used up, or not reconfirmed for 14 days: a second week to reconfirm) and have no open transfer. Returns { state, archived }. The
 *  archived records are kept by the caller (history, reports); the live board stays small, so every action stays
 *  fast however many seasons pass. Nothing still open is ever moved. */
export function archiveExchange(state, now) {
  const listings = { ...state.listings }, transfers = { ...state.transfers }, archived = { listings: [], transfers: [] };
  const busy = new Set();
  for (const t of Object.values(transfers)) {
    if (OPEN.has(t.status)) { busy.add(t.from); busy.add(t.to); } else { archived.transfers.push(t); delete transfers[t.id]; }
  }
  for (const l of Object.values(listings)) {
    const idle = available(l) <= 0 || now - (l.confirmedAt ?? l.postedAt) > 2 * LISTING_TTL; // a stale listing keeps a second week to be reconfirmed
    if (!busy.has(l.id) && idle) { archived.listings.push(l); delete listings[l.id]; }
  }
  return { state: { ...state, listings, transfers }, archived };
}

/** Apply many actions; errors are collected, not thrown. */
export function applyAll(state, actions) {
  const errors = [];
  for (const a of actions) { const r = exchangeReduce(state, a); if (r.error) errors.push({ action: a, ...r.error }); else state = r.state; }
  return { state, errors };
}

// ---------------------------------------------------------------------------------------------------------------
// Where the truck is. Between dispatch and delivery the position is estimated along the road path at 19 km/h;
// a GPS report newer than the estimate's start replaces it. `source` says which.
// ---------------------------------------------------------------------------------------------------------------

/** The route drawn on the roads' own shapes (roads.shapes[edge] = [lat, lon, lat, lon, …]) instead of straight lines
 *  between junctions; each shape is turned to run the way the route does. Falls back to route.path. */
export function routeShape(roads, route) {
  if (!route?.edges?.length || !roads?.shapes) return route?.path ?? [];
  const out = [route.path[0]];
  let at = route.path[1];
  for (const ei of route.edges) {
    const f = roads.shapes[ei]; if (!f || f.length < 4) continue;
    let pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i], f[i + 1]]);
    if (at && haversineKm(pts.at(-1), at) < haversineKm(pts[0], at)) pts = pts.reverse();
    out.push(...pts); at = pts.at(-1);
  }
  out.push(route.path.at(-1));
  return out;
}

export function pathLength(path) { let s = 0; for (let i = 1; i < path.length; i++) s += haversineKm(path[i - 1], path[i]); return s; }

export function pointAlong(path, frac) {
  const total = pathLength(path);
  if (!(total > 0)) return path[0];
  let want = Math.max(0, Math.min(1, frac)) * total;
  for (let i = 1; i < path.length; i++) {
    const seg = haversineKm(path[i - 1], path[i]);
    if (want <= seg) { const f = seg ? want / seg : 0; return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f]; }
    want -= seg;
  }
  return path[path.length - 1];
}

export function truckPosition(t, now) {
  if (t.status === 'delivered') return { lat: t.route.path.at(-1)[0], lon: t.route.path.at(-1)[1], frac: 1, source: 'handover', etaAt: t.times.delivered };
  if (t.status !== 'in_transit') return { lat: t.route.path[0][0], lon: t.route.path[0][1], frac: 0, source: 'not-left', etaAt: null };
  const dep = t.times.in_transit, eta = t.times.eta;
  const frac = eta > dep ? Math.min(1, (now - dep) / (eta - dep)) : 1;
  const last = t.gps.at(-1);
  if (last && last.at >= dep && now - last.at < 2 * HOUR) return { lat: last.lat, lon: last.lon, frac, source: 'gps', at: last.at, etaAt: eta };
  const [lat, lon] = pointAlong(t.route.path, frac);
  return { lat, lon, frac: round2(frac), source: 'estimated', etaAt: eta, late: now > eta };
}

// ---------------------------------------------------------------------------------------------------------------
// Suggestions for a surplus: deficits of the same crop that are still open, the trip fresh enough, ranked by money
// left per kg after transport, with offices that have waited longest lifted so far-away deficits are not left out.
// ---------------------------------------------------------------------------------------------------------------

export function suggestDeficits(state, surplusId, { now, routeFor, limit = 8 } = {}) {
  const s = state.listings[surplusId];
  if (!s || s.kind !== 'surplus' || !listingLive(s, now)) return [];
  const out = [];
  for (const d of Object.values(state.listings)) {
    if (d.kind !== 'deficit' || d.cropId !== s.cropId || d.office === s.office || !listingLive(d, now)) continue;
    const route = routeFor(s.office, d.office);
    if (!route) continue;
    const tons = Math.min(available(s), available(d));
    const quote = quoteTransfer({ km: route.km, tons, cropId: s.cropId, originPriceTk: s.priceTk, destPriceTk: d.priceTk, ageHours: (now - s.postedAt) / HOUR });
    if (!quote.fresh) continue;
    const waitedDays = (now - d.postedAt) / DAY;
    const score = (quote.marginPerKg ?? 0) + Math.min(7, waitedDays) * 0.5; // a day waited counts as Tk 0.5/kg, up to a week (rule)
    out.push({ deficit: d, route, tons, quote, waitedDays: round1(waitedDays), score: round2(score) });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---------------------------------------------------------------------------------------------------------------
// The national morning plan. Officers acting one by one each take the best surplus for their own deficit (greedy),
// so an early office can take the load a later office needed more, and far offices are left with nothing. The plan
// instead matches every open surplus to every open deficit of the same crop at once, as a min-cost flow (successive
// shortest paths): it moves the tons that leave the most money per kg after transport in total, with a day waited
// counted as Tk 0.5/kg (up to a week, the same rule as the suggestions) so that long-waiting offices are not starved.
// It first moves as many tons as possible (FILL_WEIGHT_TK), then, among those plans, the most money.
// Only fresh, profitable, routable pairs are offered, each deficit looks at its `near` closest surpluses, and the
// result is a list of suggested requests: each still goes through exchangeReduce and both officers' steps.
// ---------------------------------------------------------------------------------------------------------------

export const WAIT_BONUS_TK_PER_DAY = 0.5;
/** Every planned kilo first earns this weight, so the plan moves as many tons of need as the roads and shelf life
 *  allow (maximum flow), and only among those plans picks the one leaving the most money (minimum cost). */
export const FILL_WEIGHT_TK = 100;

export function planMatches(state, { now, routeFor, officeAt, near = 8, minTons = 1 } = {}) {
  const live = Object.values(state.listings).filter((l) => listingLive(l, now));
  const out = [];
  for (const cropId of new Set(live.map((l) => l.cropId))) {
    const S = live.filter((l) => l.kind === 'surplus' && l.cropId === cropId);
    const D = live.filter((l) => l.kind === 'deficit' && l.cropId === cropId);
    if (!S.length || !D.length) continue;
    // candidate arcs: deficit d <- surplus s, value Tk/kg
    const arcs = [];
    for (const d of D) {
      const here = officeAt?.(d.office);
      const cand = here ? S.filter((s) => s.office !== d.office).map((s) => [s, haversineKm(officeAt(s.office), here)]).sort((a, b) => a[1] - b[1]).map(([s]) => s)
        : S.filter((s) => s.office !== d.office);
      let found = 0;
      for (const s of cand) {
        if (found >= near) break; // the `near` closest surpluses that pass every check
        const route = routeFor(s.office, d.office);
        if (!route) continue;
        const q = quoteTransfer({ km: route.km, tons: 1, cropId, originPriceTk: s.priceTk, destPriceTk: d.priceTk, ageHours: (now - s.postedAt) / HOUR });
        if (!q.fresh || !(q.marginPerKg > 0)) continue;
        const value = q.marginPerKg + Math.min(7, (now - d.postedAt) / DAY) * WAIT_BONUS_TK_PER_DAY;
        arcs.push({ s, d, route, value }); found++;
      }
    }
    if (!arcs.length) continue;
    // flow network: source -> surplus (cap free tons) -> deficit (cap inf, cost -value) -> sink (cap needed tons)
    const sIdx = new Map(S.map((s, i) => [s.id, 1 + i])), dIdx = new Map(D.map((d, i) => [d.id, 1 + S.length + i]));
    const N = 2 + S.length + D.length, SRC = 0, SNK = N - 1;
    const to = [], cap = [], cost = [], head = new Array(N).fill(-1), nxt = [], arcOf = [];
    const add = (u, v, c, w, arc) => {
      to.push(v); cap.push(c); cost.push(w); nxt.push(head[u]); head[u] = to.length - 1; arcOf.push(arc);
      to.push(u); cap.push(0); cost.push(-w); nxt.push(head[v]); head[v] = to.length - 1; arcOf.push(null);
    };
    for (const s of S) add(SRC, sIdx.get(s.id), available(s), 0, null);
    for (const d of D) add(dIdx.get(d.id), SNK, available(d), 0, null);
    for (const a of arcs) add(sIdx.get(a.s.id), dIdx.get(a.d.id), Infinity, -(FILL_WEIGHT_TK + a.value), a);
    for (let iter = 0; iter < 10 * (arcs.length + S.length + D.length); iter++) {
      // Bellman-Ford (SPFA) for the cheapest augmenting path; stop when it no longer adds value
      const dist = new Array(N).fill(Infinity), pe = new Array(N).fill(-1), inQ = new Array(N).fill(false);
      dist[SRC] = 0; const Q = [SRC]; inQ[SRC] = true;
      while (Q.length) {
        const u = Q.shift(); inQ[u] = false;
        for (let e = head[u]; e !== -1; e = nxt[e]) if (cap[e] > 1e-9 && dist[u] + cost[e] < dist[to[e]] - 1e-12) {
          dist[to[e]] = dist[u] + cost[e]; pe[to[e]] = e; if (!inQ[to[e]]) { inQ[to[e]] = true; Q.push(to[e]); }
        }
      }
      if (!(dist[SNK] < -1e-12)) break;
      let f = Infinity; for (let v = SNK; v !== SRC; v = to[pe[v] ^ 1]) f = Math.min(f, cap[pe[v]]);
      if (!(f > 1e-9)) break;
      for (let v = SNK; v !== SRC; v = to[pe[v] ^ 1]) { cap[pe[v]] -= f; cap[pe[v] ^ 1] += f; }
    }
    for (let e = 0; e < to.length; e++) {
      const a = arcOf[e]; if (!a) continue;
      const tons = round2(cap[e ^ 1]);
      if (tons >= minTons) out.push({ fromId: a.s.id, toId: a.d.id, cropId, tons, route: a.route, valuePerKg: round2(a.value) });
    }
  }
  return out.sort((a, b) => b.valuePerKg - a.valuePerKg);
}

/** Totals for the dashboard: tons free, tons on the road, delivered, spoiled, and open requests per office. */
export function exchangeSummary(state, now) {
  const L = Object.values(state.listings), T = Object.values(state.transfers);
  const sum = (xs, f) => round2(xs.reduce((a, x) => a + f(x), 0));
  return {
    surplusFree: sum(L.filter((l) => l.kind === 'surplus' && listingLive(l, now)), available),
    deficitOpen: sum(L.filter((l) => l.kind === 'deficit' && listingLive(l, now)), available),
    onRoad: sum(T.filter((t) => t.status === 'in_transit'), (t) => t.tons),
    waiting: T.filter((t) => t.status === 'requested').length,
    delivered: sum(T.filter((t) => t.status === 'delivered'), (t) => t.tons),
    spoiled: sum(T.filter((t) => t.status === 'spoiled'), (t) => t.tons),
    late: T.filter((t) => t.status === 'in_transit' && now > t.times.eta).length,
  };
}
