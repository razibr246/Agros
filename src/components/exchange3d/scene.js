// The national exchange as a living 3D map (no React here; Exchange3D.jsx drives it).
// Ground: MapLibre with real satellite pictures (a Sentinel-2 picture of the country ships with the app, Esri's sharper tiles
// load over it), real relief, NASA's real night lights, and OpenStreetMap buildings and water. On it three.js draws the
// exchange itself: sacks of surplus, empty racks of shortage, godowns and trucks that follow the real roads. The sun is where
// it stands over Bangladesh at the replay's own hour. Everything standing on the map is drawn larger than life (drawnScale),
// because a 7.6 m truck cannot be seen from 400 km; places, roads, tons and times are the replay's.
import * as THREE from 'three';
import { makeTrack, turn, layersFor } from '../../engine/roadTrack.js';
import { loadModels } from './models.js';
import { createStage, groundSources, groundLayers, nightLayer, HOUR, DAY, RAD, BASE, clamp, lerp, smooth, steps, mercX, mercY, latOf, mpp, hash, fc, line, truckPx } from './stage.js';

const HOME = { center: [90.32, 23.62], pitch: 50, bearing: -8 };
const CITIES = [['ঢাকা', 'Dhaka', 90.41, 23.81], ['চট্টগ্রাম', 'Chattogram', 91.83, 22.34], ['খুলনা', 'Khulna', 89.55, 22.82], ['রাজশাহী', 'Rajshahi', 88.6, 24.37], ['সিলেট', 'Sylhet', 91.87, 24.9], ['বরিশাল', 'Barishal', 90.37, 22.7], ['রংপুর', 'Rangpur', 89.25, 25.75], ['ময়মনসিংহ', 'Mymensingh', 90.41, 24.75]];
const TRUCKS = 48, LAYERS = 3200, HUBS = 220, TREES = 900, SACK_H = 0.8;
/** Pixels a drawn metre of a stack of sacks takes on screen; never smaller than life. */
const hubPx = (z) => steps(z, [[5, 1.5], [7, 2.3], [9, 3.2], [12, 4.5], [15, 6.5], [18, 10]]);

export async function createExchangeScene({ ml, el, data, paths, fineTrack, outline, lang, reduce, onTick, onSelect, onFollow }) {
  const { roads, byId, replay } = data, coarse = window.matchMedia?.('(pointer: coarse)').matches;
  const T0 = replay.start, T1 = T0 + replay.days.length * DAY;
  const S = { clock: T0, speed: 1, playing: false, mode: 'country', follow: -1, flight: null, sun: 'auto', visible: true, selected: null, gone: false, last: 0, t: 0, night: -1, dirty: true };
  const homeZoom = () => 6.2 + Math.log2(clamp(Math.min(el.clientHeight / 590, el.clientWidth / 560), 0.55, 2));

  // --- the ground -----------------------------------------------------------------------------------------------------
  const roadLines = roads.shapes.map((f) => { const c = []; for (let i = 0; i < f.length; i += 2) c.push([f[i + 1], f[i]]); return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: c } }; });
  const land = outline.rings, world = [[60, 5], [120, 5], [120, 45], [60, 45], [60, 5]];
  const style = {
    version: 8,
    sources: {
      ...groundSources(),
      roads: { type: 'geojson', data: fc(roadLines), attribution: '© OpenStreetMap contributors · <a href="https://cloudless.eox.at">Sentinel-2 cloudless 2016 by EOX</a> (Copernicus) · Night lights: NASA Black Marble' },
      out: { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...land] } } },
      edge: { type: 'geojson', data: fc(land.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r } }))) },
      routes: { type: 'geojson', data: fc([]) }, quote: { type: 'geojson', data: fc([]) },
    },
    layers: [
      ...groundLayers(),
      { id: 'out', type: 'fill', source: 'out', paint: { 'fill-color': '#04101a', 'fill-antialias': false, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.46, 9, 0.3, 11, 0] } },
      nightLayer(),
      { id: 'edge', type: 'line', source: 'edge', paint: { 'line-color': '#f5edcf', 'line-width': 1.1, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.55, 10, 0] } },
      { id: 'roads', type: 'line', source: 'roads', layout: { 'line-join': 'round' }, paint: { 'line-color': '#ffe3a1', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.3, 9, 0.5, 12, 0.35, 13.5, 0], 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.5, 8, 1.1, 12, 2.4] } },
      { id: 'routes-glow', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff9a1f', 'line-blur': 5, 'line-width': 8, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.34, 11, 0.3, 13.5, 0] } },
      { id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffc562', 'line-width': 1.7, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 5, 0.95, 11, 0.8, 13.5, 0] } },
      { id: 'quote-glow', type: 'line', source: 'quote', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#1c8dff', 'line-blur': 6, 'line-width': 11, 'line-opacity': 0.5 } },
      { id: 'quote', type: 'line', source: 'quote', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#9fd4ff', 'line-width': 3 } },
    ],
  };
  const map = new ml.Map({
    container: el, style, center: HOME.center, zoom: reduce ? homeZoom() : homeZoom() - 1.1, pitch: reduce ? HOME.pitch : 0, bearing: reduce ? HOME.bearing : 14, maxPitch: 78, minZoom: 4.4, maxZoom: 20.4,
    maxBounds: [[80, 14], [101, 33]], attributionControl: false, cooperativeGestures: true, canvasContextAttributes: { antialias: true, powerPreference: 'high-performance' }, pixelRatio: Math.min(2, window.devicePixelRatio || 1), fadeDuration: 0,
  });
  map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right');
  map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right');
  map.once('idle', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')); // folded to its (i) once read
  map.on('error', () => {}); // a missing tile must not break the page
  const labels = CITIES.map(([bn, en, lon, lat]) => { const d = document.createElement('div'); d.className = 'ex3d-city'; d.textContent = lang === 'bn' ? bn : en; el.appendChild(d); return { d, lon, lat }; });
  const tip = document.createElement('div'); tip.className = 'ex3d-tip'; el.appendChild(tip);

  const [{ parts, mats }] = await Promise.all([loadModels(), new Promise((ok) => { map.isStyleLoaded() ? ok() : map.once('style.load', ok); }), document.fonts?.ready]);
  if (S.gone) return null;

  // --- what stands on it ------------------------------------------------------------------------------------------------
  const stage = createStage({ map, el, parts, mats, coarse, trucks: TRUCKS, trees: TREES }), { scene, origin, wx, wz, fleet, town, crowd } = stage;
  const far = crowd(parts.sacks_lo, LAYERS), near = crowd(parts.sacks, 700), rack = crowd(parts.rack, LAYERS), godown = crowd(parts.godown, HUBS);
  const ring = new THREE.Mesh(new THREE.RingGeometry(9.5, 11.2, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false })); ring.renderOrder = -4; ring.frustumCulled = false; scene.add(ring);

  const hubs = replay.offices.map((id) => { const u = byId[id]; return u ? { u, x: mercX(u.hq[1]), y: mercY(u.hq[0]), sur: 0, def: 0, s: 0, d: 0 } : null; });
  let dayShown = -1; const active = new Set();
  function setDay(d) {
    dayShown = d; for (const h of active) { h.sur = 0; h.def = 0; }
    for (const [i, sur, def] of replay.days[d] ?? []) { const h = hubs[i]; if (h) { h.sur = sur; h.def = def; active.add(h); } }
    S.dirty = true;
  }

  // --- trucks: where each one is at the clock ------------------------------------------------------------------------------
  const rough = new Map(), moving = [];
  const track = (i) => { let t = rough.get(i); if (!t) { if (!paths[i]) return null; t = makeTrack(paths[i]); rough.set(i, t); } return t; };
  const byDep = replay.trips.map((t, i) => i).sort((a, b) => replay.trips[a].dep - replay.trips[b].dep);
  const longest = Math.max(...replay.trips.map((t) => t.arr - t.dep));
  function onRoad(clock, out) {
    out.length = 0; let a = 0, b = byDep.length; while (a < b) { const c = (a + b) >> 1; if (replay.trips[byDep[c]].dep <= clock) a = c + 1; else b = c; }
    for (let k = a - 1; k >= 0; k--) { const t = replay.trips[byDep[k]]; if (t.dep < clock - longest) break; if (clock < Math.min(t.arr, t.done ?? t.arr)) out.push(byDep[k]); }
    return out;
  }
  const fracOf = (i) => { const t = replay.trips[i]; return clamp((S.clock - t.dep) / (t.arr - t.dep)); };
  let routeKey = '';
  function showRoutes() { const k = [...moving].sort((a, b) => a - b).join(); if (k === routeKey) return; routeKey = k; map.getSource('routes')?.setData(fc(moving.map((i) => paths[i] && line(paths[i])).filter(Boolean))); }

  // --- one frame of the exchange --------------------------------------------------------------------------------------------
  const spots = [];
  let hubKey = '';
  function place(dt) {
    const z = map.getZoom(), c = map.getCenter(), px = mpp(z, c.lat);
    stage.center(z < 8.5 ? HOME.center : [c.lng, c.lat]);
    const hs = Math.max(1, hubPx(z) * px), ts = Math.max(1, truckPx(z) * px), reach = z < 8.5 ? Infinity : px * 3500;
    // offices: sacks for the surplus, an empty rack for the shortage, one layer for every LAYER_TONS
    let busy = false;
    for (const h of active) for (const [a, b] of [['s', 'sur'], ['d', 'def']]) { const to = layersFor(h[b]); if (h[a] !== to) { const by = Math.max(5, Math.abs(to - h[a]) * 3.2) * dt; h[a] = Math.abs(to - h[a]) <= by || reduce ? to : h[a] + Math.sign(to - h[a]) * by; busy = true; } }
    const key = `${origin.x.toFixed(9)}${origin.y.toFixed(9)}${hs.toFixed(3)}`;
    if (busy || S.dirty || key !== hubKey) {
      hubKey = key; S.dirty = false; let f = 0, n = 0, r = 0, g = 0; const close = z > 12, full = smooth(8.2, 9.6, z);
      for (const h of active) {
        if (h.s <= 0 && h.d <= 0 && !h.sur && !h.def) { if (z < 9) { active.delete(h); continue; } }
        const x = wx(h.x), y = wz(h.y); if (Math.abs(x) > reach || Math.abs(y) > reach) continue;
        const both = h.s > 0 && h.d > 0, sx = both ? -3.9 : 0, dx = both ? 3.9 : 0, front = 11 * full;
        for (const [amount, ox, isRack] of [[h.s, sx, false], [h.d, dx, true]]) for (let k = 0; k < amount; k++) {
          const part = Math.min(1, amount - k), drop = part < 1 ? (1 - part) * 5 : 0, Y = (k * SACK_H + drop) * hs, yaw = isRack ? 0 : (k % 2) * (Math.PI / 2) + 0.05 * (hash(k + h.x * 1e4) - 0.5);
          const to = isRack ? rack : close && n < near.max ? near : far, i = isRack ? r++ : to === near ? n++ : f++; if (i >= to.max) continue;
          to.stand(i, x + ox * hs, Y, y + front * hs, yaw, hs * (part < 1 ? 0.6 + 0.4 * part : 1));
        }
        if (full > 0 && g < HUBS) { godown.stand(g++, x, 0, y - 2 * hs, 0, hs * full); }
      }
      far.count = Math.min(f, far.max); near.count = n; rack.count = Math.min(r, rack.max); godown.count = g;
    }
    const sel = S.selected && hubs.find((h) => h?.u.id === S.selected); ring.visible = !!sel && z < 13;
    if (ring.visible) { ring.position.set(wx(sel.x), 0, wz(sel.y)); ring.scale.setScalar(hs * (0.72 + 0.04 * Math.sin(S.t * 3))); }

    // trucks
    onRoad(S.clock, moving); showRoutes(); spots.length = 0;
    fleet.start();
    for (const i of moving) {
      if (fleet.full) break; const trip = replay.trips[i], tr = i === S.follow ? fineTrack(i) ?? track(i) : track(i); if (!tr) continue;
      const m = fracOf(i) * tr.len, [la, lo] = tr.at(m), X = wx(mercX(lo)), Z = wz(mercY(la)); if (Math.abs(X) > reach || Math.abs(Z) > reach) { continue; }
      const head = tr.heading(m, i === S.follow ? 26 * ts : Math.max(30, 9 * ts)), live = i === S.follow;
      fleet.put({ X, Z, head, ts, m, live, crop: trip.crop, left: z > 13 ? 1.5 * ts : 0 }); // traffic keeps left
      spots.push({ i, lon: lo, lat: la });
    }
    fleet.end(z, stage.night);
    // the houses and the road beside the truck, and trees
    const tr = S.follow >= 0 ? fineTrack(S.follow) ?? track(S.follow) : null;
    stage.wayside({ z, c, t: S.t, ts, key: S.follow, track: tr, m: tr ? fracOf(S.follow) * tr.len : 0, still: !!S.flight });
    return { px, z, ts };
  }

  map.addLayer(stage.layer(() => S.gone));

  // --- camera ---------------------------------------------------------------------------------------------------------------------
  const chase = { yaw: 0, zoom: 19.55, turnBy: 0 };
  function chaseView(dt) {
    const tr = fineTrack(S.follow) ?? track(S.follow); if (!tr) return null; const m = fracOf(S.follow) * tr.len, head = tr.heading(m, 90), ahead = tr.at(m + 3 * Math.max(1, truckPx(chase.zoom) * mpp(chase.zoom, 23.8)));
    chase.t = (chase.t ?? 0) + dt; const want = head - 34 + 26 * Math.sin(chase.t * 0.09) + chase.turnBy; chase.yaw = chase.fresh ? want : chase.yaw + turn(chase.yaw, want) * (1 - Math.exp(-dt * 1.3)); chase.fresh = false;
    return { center: [ahead[1], ahead[0]], zoom: chase.zoom, pitch: 71 + 3 * Math.sin(chase.t * 0.07), bearing: chase.yaw };
  }
  const homeView = () => ({ center: HOME.center, zoom: homeZoom(), pitch: HOME.pitch, bearing: HOME.bearing + (reduce ? 0 : 5 * Math.sin((S.t - (S.homeAt ?? S.t)) / 9)) });
  const viewNow = () => { const c = map.getCenter(); return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; };
  function fly(seconds) {
    const a = viewNow(), b = S.mode === 'follow' ? chaseView(0) : homeView(); if (!b) return;
    const gap = Math.hypot(mercX(a.center[0]) - mercX(b.center[0]), mercY(a.center[1]) - mercY(b.center[1])) * 512 * 2 ** Math.min(a.zoom, b.zoom) / Math.max(300, el.clientWidth);
    S.flight = reduce ? null : { a, k: 0, seconds, dip: Math.max(0, Math.log2(Math.max(1, gap)) - 0.4) };
    if (reduce) map.jumpTo(b);
  }
  function moveCamera(dt) {
    const to = S.mode === 'follow' ? chaseView(dt) : S.mode === 'country' ? homeView() : null; if (!to) return false;
    const F = S.flight; if (!F) { if (S.mode === 'country' && reduce) return false; map.jumpTo(to); return true; }
    F.k = Math.min(1, F.k + dt / F.seconds); const k = F.k, e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2, zoom = lerp(F.a.zoom, to.zoom, e) - F.dip * 4 * e * (1 - e);
    // the ground still to cover shrinks with the zoom, so the goal stays in the picture all the way down
    const w = (1 - e) * (zoom > F.a.zoom ? 2 ** (F.a.zoom - zoom) : 1), x = lerp(mercX(to.center[0]), mercX(F.a.center[0]), w), y = lerp(mercY(to.center[1]), mercY(F.a.center[1]), w);
    map.jumpTo({ center: [x * 360 - 180, latOf(y)], zoom, pitch: lerp(F.a.pitch, to.pitch, smooth(0.15, 1, e)), bearing: F.a.bearing + turn(F.a.bearing, to.bearing) * e });
    if (F.k >= 1) S.flight = null; return true;
  }
  let raised = null;
  function relief(z) { const want = !coarse && !(S.mode === 'follow' && z > 9) && (raised ? z < 10.4 : z < 9.6); if (want === raised) return; raised = want; map.setTerrain(want ? { source: 'relief', exaggeration: 7 } : null); }
  // a person's hand on the map takes the camera
  const taken = (e) => { if (!e.originalEvent) return; S.flight = null; if (S.mode === 'follow') stopFollow('free'); else S.mode = 'free'; };
  map.on('dragstart', taken); map.on('rotatestart', taken); map.on('pitchstart', taken);
  map.on('zoomstart', (e) => { if (e.originalEvent && S.mode === 'country') { S.mode = 'free'; S.flight = null; } });
  map.on('zoom', (e) => { if (e.originalEvent && S.mode === 'follow' && !S.flight) chase.zoom = clamp(map.getZoom(), 15.2, 20.2); });
  function stopFollow(mode) { S.follow = -1; S.mode = mode; onFollow?.(null); }

  // --- pointing at things ---------------------------------------------------------------------------------------------------------------
  function hit(p) {
    let best = null, bd = coarse ? 30 : 22; const z = map.getZoom();
    for (const s of spots) { const q = map.project([s.lon, s.lat]), d = Math.hypot(q.x - p.x, q.y - 6 - p.y); if (d < bd) { bd = d; best = { trip: s.i, x: q.x, y: q.y }; } }
    if (best) return best;
    for (const h of active) {
      if (!h.sur && !h.def) continue; const q = map.project([h.u.hq[1], h.u.hq[0]]), up = Math.max(layersFor(h.sur), layersFor(h.def)) * SACK_H * hubPx(z) * Math.sin(map.getPitch() * RAD);
      const d = Math.hypot(q.x - p.x, clamp(p.y, q.y - up, q.y) - p.y); if (d < bd) { bd = d; best = { hub: h, x: q.x, y: q.y - up }; }
    }
    return best;
  }
  const nameOf = (id) => { const u = byId[id]; return lang === 'bn' ? u?.bn ?? u?.en : u?.en; }, num = (x) => x.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { maximumFractionDigits: 1 });
  map.on('mousemove', (e) => {
    const h = S.mode === 'follow' ? null : hit(e.point); map.getCanvas().style.cursor = h ? 'pointer' : ''; tip.style.opacity = h ? 1 : 0; if (!h) return;
    const bn = lang === 'bn', t = h.hub ? [nameOf(h.hub.u.id), [h.hub.sur && `${bn ? 'উদ্বৃত্ত' : 'surplus'} ${num(h.hub.sur)} t`, h.hub.def && `${bn ? 'ঘাটতি' : 'shortage'} ${num(h.hub.def)} t`].filter(Boolean).join(' · ')] : [`${nameOf(replay.trips[h.trip].from)} → ${nameOf(replay.trips[h.trip].to)}`, `${num(replay.trips[h.trip].tons)} t · ${bn ? 'চাপ দিলে সঙ্গে যাবেন' : 'tap to ride along'}`];
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: t[0] }), Object.assign(document.createElement('span'), { textContent: t[1] })); tip.style.transform = `translate(${h.x}px, ${h.y - 12}px) translate(-50%, -100%)`;
  });
  map.on('mouseout', () => { tip.style.opacity = 0; });
  map.on('click', (e) => { const h = hit(e.point); if (h?.hub) { S.selected = h.hub.u.id; onSelect?.(h.hub.u.id); wake(); } else if (h) api.follow(h.trip); });
  map.on('render', () => { const z = map.getZoom(), o = 1 - smooth(8.4, 9.6, z); for (const { d, lon, lat } of labels) { if (o <= 0) { d.style.opacity = 0; continue; } const q = map.project([lon, lat]); d.style.opacity = o; d.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, 4px)`; } });

  // --- the loop: runs while something moves, rests when paused, hidden or off the screen -----------------------------------------------------
  let raf = 0, told = 0, inside = false;
  function frame(now) {
    raf = 0; if (S.gone) return; inside = true; const dt = Math.min(0.06, (now - S.last) / 1000 || 0.016); S.last = now; S.t += dt;
    if (S.playing) { S.clock += dt * S.speed * HOUR; if (S.clock >= T1) S.clock = S.begin ?? T0; }
    const d = clamp(Math.floor((S.clock - T0) / DAY), 0, replay.days.length - 1); if (d !== dayShown) setDay(d);
    if (S.mode === 'follow' && fracOf(S.follow) >= 1) { stopFollow('country'); S.homeAt = S.t; fly(4); }
    const cam = moveCamera(dt), { px, z } = place(dt); relief(z); stage.light({ px, steady: S.sun === 'day' || S.speed > 1.01, clock: S.clock, wide: S.follow >= 0 }); map.triggerRepaint(); inside = false;
    if (now - told > 120) { told = now; onTick?.(S.clock, moving, S.follow >= 0 ? fracOf(S.follow) : 0); }
    if (S.visible && !document.hidden && (S.playing || (cam && !reduce) || S.flight || S.settle-- > 0)) raf = requestAnimationFrame(frame);
  }
  function wake() { S.settle = 40; if (!raf && !S.gone) { S.last = performance.now(); raf = requestAnimationFrame(frame); } }
  const seen = new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; if (S.visible) wake(); }, { rootMargin: '80px' }); seen.observe(el);
  const back = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', back);
  map.on('move', () => { if (!inside) wake(); }); // our own camera moves happen inside a frame: waking there would start a second loop
  map.on('resize', wake);
  const sizes = new ResizeObserver(() => map.resize()); sizes.observe(el);

  const api = {
    map, S, town,
    begin(ms) { S.begin = ms; S.clock = ms; S.homeAt = 0; if (!reduce) fly(4.2); wake(); },
    seek(ms) { S.clock = ms; if (S.mode === 'follow') { stopFollow('country'); S.homeAt = S.t; fly(3); } wake(); onTick?.(S.clock, onRoad(S.clock, moving), 0); },
    play(on) { S.playing = on; wake(); }, speed(v) { S.speed = v; wake(); }, sun(v) { S.sun = v; wake(); }, select(id) { if (S.selected !== id) { S.selected = id; wake(); } },
    follow(i) {
      if (i == null) { // a truck well under way, tomatoes first, another one each time
        const all = onRoad(S.clock, []).filter((k) => k !== S.follow && paths[k] && replay.trips[k].km > 40), mid = all.filter((k) => fracOf(k) > 0.02 && fracOf(k) < 0.85), list = mid.length ? mid : all; if (!list.length) return false;
        const tom = list.filter((k) => replay.trips[k].crop === 'tomato'), from = tom.length && S.follow < 0 ? tom : list; i = from[Math.floor(Math.random() * from.length)];
      }
      if (!paths[i]) return false; tip.style.opacity = 0; S.follow = i; S.mode = 'follow'; chase.fresh = true; chase.zoom = 19.55; chase.t = 0; onFollow?.(i); fly(6); wake(); return true;
    },
    country() { if (S.mode === 'follow') stopFollow('country'); S.mode = 'country'; S.homeAt = S.t; fly(4); wake(); },
    quote(shape) {
      map.getSource('quote')?.setData(fc(shape ? [line(shape)] : [])); if (!shape) return; if (S.mode === 'follow') stopFollow('free'); S.mode = 'free'; S.flight = null;
      const xs = shape.map((p) => p[1]), ys = shape.map((p) => p[0]); map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 70, pitch: 45, duration: reduce ? 0 : 1400 }); wake();
    },
    trucksOnRoad: () => moving.length,
    dispose() {
      S.gone = true; cancelAnimationFrame(raf); seen.disconnect(); sizes.disconnect(); document.removeEventListener('visibilitychange', back);
      stage.dispose();
      try { map.remove(); } catch { /* already gone */ }
    },
  };
  return api;
}
