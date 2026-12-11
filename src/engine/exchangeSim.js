// A season of the national exchange with many upazila offices, run twice on the same seeded world: once with the
// logic the page had before (v1), with engine/exchange.js where each officer takes their own best match (v2), and
// with the national morning plan, planMatches (v3). What actually happens to a truck — the road
// distance, the cost, the time, whether the stock was really there — is decided by the same "world" in both runs,
// so the difference is only in what each version lets officers do. Everything here is SIMULATED: the offices are real
// upazila headquarters on real roads, but their listings, prices, absences and mistakes are drawn from the
// assumptions in SIM_ASSUMPTIONS below (docs/THRESHOLDS.md), not from any office's records.
import {
  quoteTransfer, emptyExchange, exchangeReduce, available, listingLive, routeBetween, haversineKm, keepsHours, planMatches, routeTree, archiveExchange,
  HOUR, DAY, TRUCK_KMH, RATE_USD_PER_TKM, TK_PER_USD,
} from './exchange.js';

export const SIM_ASSUMPTIONS = {
  crops: {
    // harvest months (0 = Jan), the share of offices that grow a surplus, prices Tk/kg at the farm gate and in a
    // short market (illustrative, for ranking only; real prices come from the market data when connected)
    tomato: { months: [11, 0, 1, 2], growers: 0.12, short: 0.08, farm: 25, market: 55 },
    potato: { months: [1, 2, 3], growers: 0.15, short: 0.10, farm: 18, market: 32 },
    boro: { months: [3, 4], growers: 0.25, short: 0.06, farm: 30, market: 40 },
    mustard: { months: [11, 0, 1], growers: 0.10, short: 0.05, farm: 70, market: 95 },
  },
  postSurplusPerDay: 0.06, postDeficitPerDay: 0.05,   // chance an office posts on a given day in season
  surplusTons: [5, 60], deficitTons: [5, 40],
  activePerDay: 0.7,                                  // an officer opens the exchange on 70% of days
  longAbsence: 0.04,                                  // chance an officer is away for 3–10 days when absent
  soldLocallyPerDay: 0.04,                            // a surplus office sells some stock locally without updating
  wrongCropPick: 0.08,                                // v1: the deficit list is not filtered by crop
  hartalDays: 6,                                      // days in the season when trucks do not run
  floodClosures: 25,                                  // road segments closed for 3–10 days (monsoon edge, May)
  speedSpread: [0.6, 1.4],                            // a trip's speed varies around the measured 19 km/h
};

// v1 = the page before this change (pages/officer/NationalExchange.tsx, context claimTransfer)
const v1Distance = (a, b) => Math.max(35, Math.round(Math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 101)));
const v1CostPerKg = (km) => Number((2.2 + km * 0.009).toFixed(1));
const v1Id = (from, to, nowMs) => `EX-${from.slice(0, 3).toUpperCase()}-${to.slice(0, 3).toUpperCase()}-${String(nowMs).slice(-3)}`;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * offices: [{ id, hq: [lat, lon], division }]; graph from buildGraph(roads).
 * Returns { policy, metrics, failures: { code: count }, examples: [...] }.
 */
/** record (optional, v2/v3): an object filled with what a replay needs — per day each office's free surplus and open
 *  deficit tons ([officeIndex, surplus, deficit], offices with neither left out), and every trip with its times. */
export function simulateExchange({ offices, graph, days = 180, seed = 1, policy = 'v2', start = Date.UTC(2026, 11, 1), assumptions = SIM_ASSUMPTIONS, record = null }) {
  if (record) { record.start = start; record.offices = offices.map((o) => o.id); record.days = []; record.trips = []; }
  const recTrip = {};
  const A = assumptions, rnd = mulberry32(seed), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  const between = ([lo, hi]) => lo + rnd() * (hi - lo);
  // the world, identical for v1 and v2 (drawn from its own seed so the policies see the same season)
  const w = mulberry32(seed * 7919 + 13);
  const role = {}; // office -> { crop: 'grow'|'short'|null }
  for (const o of offices) { role[o.id] = {}; for (const [c, k] of Object.entries(A.crops)) { const r = w(); role[o.id][c] = r < k.growers ? 'grow' : r < k.growers + k.short ? 'short' : null; } }
  const hartal = new Set(Array.from({ length: A.hartalDays }, () => Math.floor(w() * days)));
  const closures = Array.from({ length: A.floodClosures }, () => ({ edge: Math.floor(w() * graph.edges.length), from: Math.floor(days * 0.75 + w() * days * 0.25), len: 3 + Math.floor(w() * 8) }));
  const closedOn = (d) => new Set(closures.filter((c) => d >= c.from && d < c.from + c.len).map((c) => c.edge));
  const away = {}; // office -> day until which the officer is away

  // routes: one shortest-path tree per sending office (open roads), kept for the season; trips on a day with closed
  // roads are routed again round the closures
  const byId = Object.fromEntries(offices.map((o) => [o.id, o]));
  const trees = new Map(), cache = new Map();
  const routeFor = (a, b, closed) => {
    if (closed?.size) { const open = routeFor(a, b); return open && !open.edges.some((e) => closed.has(e)) ? open : routeBetween(graph, byId[a].hq, byId[b].hq, { closed }); }
    const k = `${a}|${b}`;
    if (cache.has(k)) return cache.get(k);
    if (!trees.has(a)) trees.set(a, routeTree(graph, byId[a].hq));
    const r = trees.get(a)?.to(byId[b].hq) ?? null;
    cache.set(k, r);
    return r;
  };

  const m = { requests: 0, refused: {}, delivered: 0, deliveredTons: 0, spoiledTons: 0, ghostTrips: 0, ghostTons: 0, wrongCropTons: 0, lossTrips: 0, trips: 0,
    overAllocatedTons: 0, costErrPct: [], hoursToDeliver: [], stuckAtEnd: 0, idCollisions: 0, deficitTons: 0, filledTons: 0, filledByDivision: {}, needByDivision: {}, noRoad: 0 };
  const refuse = (code) => { m.refused[code] = (m.refused[code] ?? 0) + 1; };

  // real stock per surplus listing (what the officer has, which can drop when they sell locally)
  const realStock = {};
  let st = emptyExchange();
  const v1 = []; const v1Ids = new Set(); // v1 transfers: { id, from, to, tons, status, cropOk, at, km, ... }
  const trips = []; // in-flight trips in the world: { arriveDay, ... }

  const apply = (a) => { const r = exchangeReduce(st, a); if (!r.error) st = r.state; return r; };

  for (let d = 0; d < days; d++) {
    const now = start + d * DAY + 9 * HOUR, month = new Date(now).getUTCMonth();
    const closed = closedOn(d);
    // the day's world events (who is in, what is posted, what is sold locally) come from the day's own seed, so v1
    // and v2 face the same offices, posts and sales; only the policies' own choices use rnd
    const wd = mulberry32(seed * 1000003 + d * 7 + 1), wBetween = ([lo, hi]) => lo + wd() * (hi - lo);
    // officers present today
    const present = new Set();
    for (const o of offices) {
      if ((away[o.id] ?? -1) >= d) continue;
      if (wd() < A.activePerDay) present.add(o.id);
      else if (wd() < A.longAbsence) away[o.id] = d + 3 + Math.floor(wd() * 8);
    }
    // 1. posts
    for (const o of offices) {
      if (!present.has(o.id)) continue;
      for (const [c, k] of Object.entries(A.crops)) {
        const r = role[o.id][c];
        const roll = wd(), tons = wBetween(A.surplusTons), dTons = wBetween(A.deficitTons), pf = wBetween([0.85, 1.15]), pm = wBetween([0.85, 1.2]);
        if (r === 'grow' && k.months.includes(month) && roll < A.postSurplusPerDay) {
          const res = apply({ type: 'post', office: o.id, kind: 'surplus', cropId: c, tons: Math.round(tons), priceTk: Math.round(k.farm * pf), at: now });
          realStock[res.id] = st.listings[res.id].tons;
        }
        if (r === 'short' && roll < A.postDeficitPerDay) {
          const res = apply({ type: 'post', office: o.id, kind: 'deficit', cropId: c, tons: Math.round(dTons), priceTk: Math.round(k.market * pm), at: now });
          m.deficitTons += st.listings[res.id].tons;
          const div = o.division ?? '?'; m.needByDivision[div] = (m.needByDivision[div] ?? 0) + st.listings[res.id].tons;
        }
      }
    }
    // 2. stock sold locally without telling the exchange
    for (const l of Object.values(st.listings)) if (l.kind === 'surplus') { const roll = wd(), f = wBetween([0.3, 0.8]); if (realStock[l.id] > 0 && roll < A.soldLocallyPerDay) realStock[l.id] = Math.max(0, Math.round(realStock[l.id] * f)); }

    // 3. v2 offices reconfirm listings they see (the engine asks every 7 days); they report the real stock
    if (policy !== 'v1') for (const l of Object.values(st.listings)) {
      if (!present.has(l.office) || available(l) <= 0) continue;
      if (now - l.confirmedAt > 5 * DAY) {
        const real = l.kind === 'surplus' ? realStock[l.id] : l.tons;
        const tons = Math.max(l.reserved + l.done, real ?? l.tons);
        apply({ type: 'confirm', listingId: l.id, office: l.office, tons, at: now });
      }
    }

    // 4. claims, everyone deciding on the same morning board (so v1 races are real)
    // v1's page showed every surplus posted in the last 30 days; v2's board updates after every request, as the page
    // does, so an officer acting later in the morning sees what earlier requests already took
    if (policy === 'v3') {
      // the morning plan is computed once for the whole country; each present deficit officer sends the requests it
      // suggests for them (the request still goes through the ledger, which refuses anything stale or over)
      const plan = planMatches(st, { now, routeFor, officeAt: (id) => byId[id].hq });
      for (const p of plan) {
        const dl = st.listings[p.toId];
        if (!present.has(dl.office)) continue;
        const tons = Math.min(p.tons, available(st.listings[p.fromId]), available(dl));
        if (!(tons > 0)) continue;
        const r = apply({ type: 'request', fromId: p.fromId, toId: p.toId, tons, by: dl.office, route: p.route, at: now });
        m.requests++;
        if (r.error) refuse(r.error.code);
      }
    }
    const board = policy === 'v3' ? [] : Object.values(st.listings);
    const v1Surpluses = board.filter((l) => l.kind === 'surplus' && now - l.postedAt < 30 * DAY);
    for (const dl0 of board.filter((l) => l.kind === 'deficit')) {
      const dl = policy === 'v1' ? dl0 : st.listings[dl0.id];
      const surpluses = policy === 'v1' ? v1Surpluses : Object.values(st.listings).filter((l) => l.kind === 'surplus' && listingLive(l, now));
      if (!present.has(dl.office)) continue;
      const need = policy === 'v1' ? dl.tons - (dl.v1Got ?? 0) - (dl.v1Pending ?? 0) : available(dl);
      if (need <= 0 || (policy === 'v2' && !listingLive(dl, now))) continue;
      if (policy === 'v1') {
        // the v1 page lists every surplus; an officer picks the best-looking price gap, sometimes the wrong crop
        const wrong = rnd() < A.wrongCropPick;
        const cand = surpluses.filter((s) => s.office !== dl.office && (wrong ? s.cropId !== dl.cropId : s.cropId === dl.cropId));
        if (!cand.length) continue;
        let best = null, bestGap = -Infinity;
        for (const s of cand) { const km = v1Distance(byId[s.office].hq, byId[dl.office].hq); const gap = dl.priceTk - s.priceTk - v1CostPerKg(km); if (gap > bestGap) { bestGap = gap; best = { s, km }; } }
        const tons = Math.min(20, Math.max(2, Math.round(need)));
        const id = v1Id(best.s.office, dl.office, now + Math.floor(rnd() * 1000));
        if (v1Ids.has(id)) m.idCollisions++; v1Ids.add(id);
        best.s.v1Claimed = (best.s.v1Claimed ?? 0) + tons;
        dl.v1Pending = (dl.v1Pending ?? 0) + tons;
        v1.push({ id, from: best.s.id, to: dl.id, tons, at: now, estKm: best.km, estCost: v1CostPerKg(best.km), cropOk: best.s.cropId === dl.cropId, status: 'matched' });
        m.requests++;
      } else {
        // v2: the engine's suggestions for this deficit — same crop, live, fresh enough, ranked by money left per kg
        let best = null;
        const here = byId[dl.office].hq;
        const near = surpluses.filter((s) => s.cropId === dl.cropId && s.office !== dl.office).map((s) => [s, haversineKm(byId[s.office].hq, here)]).sort((x, y) => x[1] - y[1]).map(([s]) => s);
        for (const s of near) {
          if (s.cropId !== dl.cropId || s.office === dl.office || available(s) <= 0) continue;
          const crowKm = haversineKm(byId[s.office].hq, byId[dl.office].hq);
          if (best && crowKm > best.crow * 1.6) continue; // skip clearly farther candidates before routing
          const r = routeFor(s.office, dl.office);
          if (!r) continue;
          const q = quoteTransfer({ km: r.km, tons: 1, cropId: s.cropId, originPriceTk: s.priceTk, destPriceTk: dl.priceTk, ageHours: (now - s.postedAt) / HOUR });
          if (!q.fresh || !(q.marginPerKg > 0)) continue;
          if (!best || q.marginPerKg > best.q.marginPerKg) best = { s, r, q, crow: crowKm };
        }
        if (!best) { m.noRoad += surpluses.some((s) => s.cropId === dl.cropId && s.office !== dl.office) ? 0 : 0; continue; }
        const tons = Math.min(available(best.s), need);
        const r = apply({ type: 'request', fromId: best.s.id, toId: dl.id, tons, by: dl.office, route: best.r, at: now });
        m.requests++;
        if (r.error) refuse(r.error.code);
      }
    }

    // 5. surplus offices answer and dispatch; the world moves the truck
    if (policy === 'v1') {
      for (const t of v1) {
        if (t.status !== 'matched') continue;
        const s = st.listings[t.from];
        if (!present.has(s.office) || hartal.has(d)) continue;
        t.status = 'dispatched'; t.dispatchDay = d;
        const real = Math.min(t.tons, realStock[s.id] ?? 0);
        realStock[s.id] = Math.max(0, (realStock[s.id] ?? 0) - real);
        if (real < t.tons) { m.overAllocatedTons += t.tons - real; if (real <= 0) { m.ghostTrips++; m.ghostTons += t.tons; t.status = 'ghost'; st.listings[t.to].v1Pending -= t.tons; continue; } }
        t.loaded = real;
        const route = routeFor(s.office, st.listings[t.to].office, closed); // the world: real roads open today
        if (!route) { t.status = 'stuck'; continue; }
        const hours = route.km / (TRUCK_KMH * between(A.speedSpread));
        const realCost = route.km * RATE_USD_PER_TKM * TK_PER_USD / 1000;
        m.costErrPct.push(Math.abs(t.estCost - realCost) / realCost * 100);
        trips.push({ v: 'v1', t, arrive: now + hours * HOUR, realCost, harvestedAt: s.postedAt, cropId: s.cropId });
      }
    } else {
      for (const t of Object.values(st.transfers)) {
        if (t.status === 'requested' && present.has(t.fromOffice)) {
          // the sender checks the shed: if the stock is not there it declines (v2 asks before loading)
          const s = st.listings[t.from];
          if ((realStock[s.id] ?? 0) + 1e-9 < t.tons) { apply({ type: 'decline', id: t.id, by: t.fromOffice, at: now }); refuse('DECLINED_NO_STOCK'); continue; }
          if (apply({ type: 'accept', id: t.id, by: t.fromOffice, at: now }).error) { refuse('ACCEPT_SHELF'); apply({ type: 'decline', id: t.id, by: t.fromOffice, at: now }); continue; }
        }
        const t2 = st.transfers[t.id];
        if (t2.status === 'accepted' && present.has(t2.fromOffice) && !hartal.has(d)) {
          const t = t2;
          const route = routeFor(t.fromOffice, t.toOffice, closed); // routed round today's closures
          if (!route) continue;
          if (apply({ type: 'dispatch', id: t.id, by: t.fromOffice, at: now }).error) { refuse('DISPATCH_SHELF'); apply({ type: 'cancel', id: t.id, by: t.fromOffice, at: now }); continue; }
          const s = st.listings[t.from];
          realStock[s.id] = Math.max(0, (realStock[s.id] ?? 0) - t.tons);
          const hours = route.km / (TRUCK_KMH * between(A.speedSpread));
          const realCost = route.km * RATE_USD_PER_TKM * TK_PER_USD / 1000;
          m.costErrPct.push(Math.abs(t.quote.costPerKg - realCost) / realCost * 100);
          trips.push({ v: policy, id: t.id, arrive: now + hours * HOUR, realCost, harvestedAt: s.postedAt, cropId: s.cropId });
          if (record) { recTrip[t.id] = record.trips.length; record.trips.push({ id: t.id, from: t.fromOffice, to: t.toOffice, crop: t.cropId, tons: t.tons, req: t.times.requested, dep: now, arr: Math.round(now + hours * HOUR), km: route.km, status: 'in_transit' }); }
        }
      }
    }

    // 6. arrivals (checked through the day), spoilage by harvest age, delivery confirmed when the receiver is present
    for (const tr of trips) {
      if (tr.done || tr.arrive > now + 15 * HOUR) continue;
      const keeps = keepsHours(tr.cropId);
      const spoiled = keeps && (tr.arrive - tr.harvestedAt) / HOUR > keeps;
      if (tr.v === 'v1') {
        const t = tr.t, dl = st.listings[t.to], s = st.listings[t.from];
        tr.done = true; m.trips++;
        dl.v1Pending -= t.tons;
        if (spoiled) { m.spoiledTons += t.loaded; t.status = 'spoiled'; continue; }
        if (!t.cropOk) { m.wrongCropTons += t.loaded; t.status = 'wrong_crop'; continue; }
        if (dl.priceTk - s.priceTk - tr.realCost <= 0) m.lossTrips++;
        dl.v1Got = (dl.v1Got ?? 0) + t.loaded; m.delivered++; m.deliveredTons += t.loaded; m.filledTons += t.loaded;
        const div = byId[dl.office].division ?? '?'; m.filledByDivision[div] = (m.filledByDivision[div] ?? 0) + t.loaded;
        m.hoursToDeliver.push((tr.arrive - t.at) / HOUR);
      } else {
        const t = st.transfers[tr.id];
        if (!t || t.status !== 'in_transit') { tr.done = true; continue; } // closed (and maybe archived) meanwhile
        if (spoiled) { tr.done = true; m.trips++; apply({ type: 'tick', at: Math.max(tr.arrive, st.listings[t.from].postedAt + keeps * HOUR + 1) }); m.spoiledTons += t.tons; if (record) record.trips[recTrip[t.id]].status = 'spoiled'; continue; }
        if (!present.has(t.toOffice)) continue; // waits at the gate until the officer is in
        tr.done = true; m.trips++;
        const r = apply({ type: 'deliver', id: t.id, by: t.toOffice, code: t.code, at: Math.max(now, tr.arrive) });
        if (r.error) continue;
        if (record) { const rt = record.trips[recTrip[t.id]]; rt.status = 'delivered'; rt.done = Math.round(Math.max(now, tr.arrive)); }
        const dl = st.listings[t.to], s = st.listings[t.from];
        if (dl.priceTk - s.priceTk - tr.realCost <= 0) m.lossTrips++;
        m.delivered++; m.deliveredTons += t.tons; m.filledTons += t.tons;
        const div = byId[t.toOffice].division ?? '?'; m.filledByDivision[div] = (m.filledByDivision[div] ?? 0) + t.tons;
        m.hoursToDeliver.push((Math.max(now, tr.arrive) - t.times.requested) / HOUR);
      }
    }
    if (policy !== 'v1') apply({ type: 'tick', at: now + 12 * HOUR });
    if (policy !== 'v1' && d % 7 === 6) st = archiveExchange(st, now + 12 * HOUR).state; // weekly, as the server would
    if (record) {
      const idx = new Map(offices.map((o, i) => [o.id, i])), bal = new Map();
      for (const l of Object.values(st.listings)) {
        if (!listingLive(l, now)) continue;
        const i = idx.get(l.office), b = bal.get(i) ?? [i, 0, 0];
        b[l.kind === 'surplus' ? 1 : 2] += available(l); bal.set(i, b);
      }
      record.days.push([...bal.values()].map(([i, a, b]) => [i, Math.round(a), Math.round(b)]));
    }
  }

  // requests still open at the end that have waited over a week
  const end = start + days * DAY;
  if (policy === 'v1') m.stuckAtEnd = v1.filter((t) => ['matched', 'stuck'].includes(t.status) && end - t.at > 7 * DAY).length;
  else m.stuckAtEnd = Object.values(st.transfers).filter((t) => ['requested', 'accepted', 'in_transit'].includes(t.status) && end - t.times.requested > 7 * DAY).length;

  const med = (xs) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 10) / 10; };
  const fill = Object.fromEntries(Object.keys(m.needByDivision).map((k) => [k, Math.round(((m.filledByDivision[k] ?? 0) / m.needByDivision[k]) * 1000) / 10]));
  const fills = Object.values(fill);
  return {
    policy, offices: offices.length, days, seed,
    metrics: {
      requests: m.requests, trips: m.trips, delivered: m.delivered,
      deliveredTons: Math.round(m.deliveredTons), deficitTons: Math.round(m.deficitTons), fillPct: Math.round((m.filledTons / Math.max(1, m.deficitTons)) * 1000) / 10,
      overAllocatedTons: Math.round(m.overAllocatedTons), ghostTrips: m.ghostTrips, wrongCropTons: Math.round(m.wrongCropTons), spoiledTons: Math.round(m.spoiledTons),
      lossTrips: m.lossTrips, stuckAtEnd: m.stuckAtEnd, idCollisions: m.idCollisions,
      costErrMedianPct: med(m.costErrPct), hoursToDeliverMedian: med(m.hoursToDeliver),
      fillByDivision: fill, fillSpreadPts: fills.length ? Math.round((Math.max(...fills) - Math.min(...fills)) * 10) / 10 : null,
    },
    refused: m.refused,
    tags: ['SIMULATED'],
  };
}
