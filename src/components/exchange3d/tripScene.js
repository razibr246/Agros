// One booked truck on its way, in 3D (no React; components/truck/TripMap.jsx drives it): the same stage as the national
// map, with the road covered and the road left, the two places, the customer's phone and a camera that rides along.
// `drive()` says where the truck is on the route at this moment; between two GPS fixes that is an estimate, and the page
// says how old the last fix is.
import * as THREE from 'three';
import { makeTrack, turn } from '../../engine/roadTrack.js';
import { kindAt } from '../../engine/tripRoute.js';
import { loadModels } from './models.js';
import { createStage, groundSources, groundLayers, nightLayer, RAD, clamp, lerp, smooth, mercX, mercY, latOf, mpp, fc, line, truckPx } from './stage.js';

const pinEl = (kind, text) => { const d = document.createElement('div'); d.className = `trip-pin trip-pin-${kind}`; const b = document.createElement('b'), i = document.createElement('i'); i.textContent = kind === 'pickup' ? 'A' : kind === 'drop' ? 'B' : ''; b.append(i); const s = document.createElement('span'); s.textContent = text; d.append(b, s); return d; };

const svg = (d) => `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const STOP_SVG = { fuel: svg('<path d="M3 22h12M4 9h10M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.8a2 2 0 0 0-.6-1.4L18 5"/>'), hospital: svg('<path d="M12 5v14M5 12h14"/>'), police: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>') };

export async function createTripScene({ ml, el, trip, words, crop, reduce, drive, onMode }) {
  const coarse = window.matchMedia?.('(pointer: coarse)').matches, track = makeTrack(trip.path), S = { mode: 'ride', flight: null, t: 0, last: 0, gone: false, visible: true, sun: 'auto', m: null, empty: false };
  const perKm = track.len / Math.max(0.001, trip.km); track.kindAt = (m) => kindAt(trip.spans, m / perKm); // how each stretch of road is drawn
  const at = (m) => { const p = track.at(m); return [p[1], p[0]]; };
  const cut = (a, b) => { const pts = [track.at(a)]; for (let i = 0; i < trip.path.length; i++) { const m = trip.cum[i] * perKm; if (m > a && m < b) pts.push(trip.path[i]); } pts.push(track.at(b)); return line(pts); };
  const round = { 'line-cap': 'round', 'line-join': 'round' }, wide = (a, b, c) => ['interpolate', ['linear'], ['zoom'], 6, a, 14, b, 17.4, c];
  const fade = (o) => ['interpolate', ['linear'], ['zoom'], 16.4, o, 17.6, 0]; // close by, the road itself is drawn
  const map = new ml.Map({
    container: el, center: at(0), zoom: 12, pitch: 0, maxPitch: 78, minZoom: 5, maxZoom: 20.4, maxBounds: [[80, 14], [101, 33]], attributionControl: false, cooperativeGestures: coarse, canvasContextAttributes: { antialias: true, powerPreference: 'high-performance' }, pixelRatio: Math.min(2, window.devicePixelRatio || 1), fadeDuration: 0,
    style: { version: 8,
      sources: { ...groundSources(), left: { type: 'geojson', data: fc([]), attribution: '© OpenStreetMap contributors · Sentinel-2 cloudless 2016 by EOX (Copernicus)' }, done: { type: 'geojson', data: fc([]) }, lane: { type: 'geojson', data: fc([]) } },
      layers: [...groundLayers(), nightLayer(),
        { id: 'lane', type: 'line', source: 'lane', layout: round, paint: { 'line-color': '#fff3d6', 'line-width': wide(2, 4, 6), 'line-dasharray': [0.2, 2], 'line-opacity': 0.95 } },
        { id: 'left-edge', type: 'line', source: 'left', layout: round, paint: { 'line-color': '#07301f', 'line-width': wide(6, 13, 22), 'line-opacity': fade(0.75) } },
        { id: 'left', type: 'line', source: 'left', layout: round, paint: { 'line-color': '#ffb224', 'line-width': wide(3.5, 8, 15), 'line-opacity': fade(1) } },
        { id: 'done', type: 'line', source: 'done', layout: round, paint: { 'line-color': '#35c26f', 'line-width': wide(3.5, 8, 15), 'line-opacity': fade(0.95) } }] },
  });
  map.addControl(new ml.AttributionControl({ compact: true }), 'bottom-right'); map.once('idle', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')); map.on('error', () => {});
  const [{ parts, mats }] = await Promise.all([loadModels(), new Promise((ok) => { map.isStyleLoaded() ? ok() : map.once('style.load', ok); }), document.fonts?.ready]);
  if (S.gone) return null;
  const stage = createStage({ map, el, parts, mats, coarse, trucks: 2, trees: 700 }), { fleet, wx, wz } = stage;
  map.addLayer(stage.layer(() => S.gone));
  const mark = (kind, p) => new ml.Marker({ element: pinEl(kind, words[kind]), anchor: kind === 'person' ? 'center' : 'bottom' }).setLngLat([p[1], p[0]]).addTo(map);
  if (trip.pickup) mark('pickup', trip.pickup); if (trip.drop) mark('drop', trip.drop); let person = null;
  // a soft ring on the ground where the truck is going
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb224, transparent: true, opacity: 0.8, depthTest: false })); ring.renderOrder = -4; ring.frustumCulled = false; stage.scene.add(ring);
  const goal = trip.path[trip.path.length - 1], a0 = (trip.start ?? 0) * perKm, a1 = (trip.end ?? trip.km) * perKm;

  // real places beside the road; pumps, hospitals and police only close by, so the whole way stays clear
  const signs = [];
  const stopEl = (kind, text) => { const d = document.createElement('div'); d.className = `trip-stop trip-stop-${kind}`; const b = document.createElement('b'); b.innerHTML = STOP_SVG[kind] ?? ''; const s = document.createElement('span'); s.textContent = text; d.append(b, s); return d; };
  const thin = () => { const z = map.getZoom(); for (const s of signs) s.el.style.display = (s.kind === 'town' ? z < 15 && z > 7.2 : z > 12.5) ? '' : 'none'; }; map.on('zoom', thin);

  let painted = -1;
  function paint(m, z) { // the covered part turns green; redrawn only when it would move about a pixel
    if (painted >= 0 && Math.abs(m - painted) < Math.max(4, mpp(z, 23.8) * 2)) return; painted = m;
    map.getSource('done').setData(fc(m > 1 ? [cut(0, m)] : [])); map.getSource('left').setData(fc(track.len - m > 1 ? [cut(Math.min(track.len, Math.max(m, a0)), Math.max(m, a1))] : [])); map.getSource('lane').setData(fc([[m, a0], [Math.max(m, a1), track.len]].filter(([p, q]) => q - p > 5).map(([p, q]) => cut(p, q))));
  }

  // --- camera -----------------------------------------------------------------------------------------------------------------
  const chase = { yaw: 0, zoom: 19.3, t: 0, fresh: true, mine: 0 };
  const fit = (pts, pitch, pad = 70) => { const xs = pts.map((p) => p[1]), ys = pts.map((p) => p[0]), c = map.cameraForBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: pad, maxZoom: 16 }); return c && { center: [c.center.lng, c.center.lat], zoom: c.zoom - 0.15, pitch, bearing: 0 }; };
  function goalView(dt) {
    if (S.mode === 'route') return fit(trip.path, 38);
    if (S.mode === 'near') return fit([track.at(S.m), goal, ...(person ? [[person.getLngLat().lat, person.getLngLat().lng]] : [])], 45, 90);
    const v = Math.max(0, S.v ?? 0), want = clamp(19.3 - Math.log2(Math.max(1, v / 26)), 13.5, 19.3) + chase.mine; chase.zoom += (want - chase.zoom) * (1 - Math.exp(-dt * 1.4)); // further up when a demo is played faster
    const px = Math.max(1, truckPx(chase.zoom) * mpp(chase.zoom, 23.8)), ahead = track.at(S.m + 3 * px), h = track.heading(S.m, 90 + v); chase.t += dt;
    const yaw = h - 30 + 20 * Math.sin(chase.t * 0.09); chase.yaw = chase.fresh ? yaw : chase.yaw + turn(chase.yaw, yaw) * (1 - Math.exp(-dt * 1.3)); chase.fresh = false;
    return { center: [ahead[1], ahead[0]], zoom: chase.zoom, pitch: lerp(58, 70, smooth(15, 18.5, chase.zoom)), bearing: chase.yaw };
  }
  const now = () => { const c = map.getCenter(); return { center: [c.lng, c.lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() }; };
  function camera(dt) {
    if (S.mode === 'free') return; const to = goalView(dt); if (!to) return; const F = S.flight; if (!F) { map.jumpTo(to); return; }
    F.k = Math.min(1, F.k + dt / F.s); const e = F.k < 0.5 ? 4 * F.k ** 3 : 1 - (-2 * F.k + 2) ** 3 / 2, zoom = lerp(F.a.zoom, to.zoom, e) - F.dip * 4 * e * (1 - e), w = (1 - e) * (zoom > F.a.zoom ? 2 ** (F.a.zoom - zoom) : 1);
    map.jumpTo({ center: [lerp(mercX(to.center[0]), mercX(F.a.center[0]), w) * 360 - 180, latOf(lerp(mercY(to.center[1]), mercY(F.a.center[1]), w))], zoom, pitch: lerp(F.a.pitch, to.pitch, e), bearing: F.a.bearing + turn(F.a.bearing, to.bearing) * e }); if (F.k >= 1) S.flight = null;
  }
  function look(mode) {
    S.mode = mode; onMode?.(mode); chase.fresh = true; if (mode === 'free') { S.flight = null; return; }
    const a = now(), b = goalView(0); if (b) { const gap = Math.hypot(mercX(a.center[0]) - mercX(b.center[0]), mercY(a.center[1]) - mercY(b.center[1])) * 512 * 2 ** Math.min(a.zoom, b.zoom) / Math.max(300, el.clientWidth); S.flight = reduce ? null : { a, k: 0, s: 2.6, dip: Math.max(0, Math.log2(Math.max(1, gap)) - 0.4) }; } wake();
  }
  const taken = (e) => { if (e.originalEvent) look('free'); }; for (const k of ['dragstart', 'rotatestart', 'pitchstart']) map.on(k, taken);
  map.on('zoomstart', (e) => { if (e.originalEvent && S.mode !== 'ride') look('free'); }); map.on('zoom', (e) => { if (e.originalEvent && S.mode === 'ride' && !S.flight) chase.mine = clamp(chase.mine + map.getZoom() - chase.zoom, -5, 1); });

  // --- the loop ---------------------------------------------------------------------------------------------------------------------
  let raf = 0, inside = false;
  function frame(ms) {
    raf = 0; if (S.gone) return; inside = true; const dt = Math.min(0.06, (ms - S.last) / 1000 || 0.016); S.last = ms; S.t += dt;
    const d = drive(), goalM = clamp(d.km * perKm, 0, track.len), was = S.m;
    if (S.m === null || Math.abs(goalM - S.m) > 4000 && !d.fast) S.m = goalM; else S.m += (goalM - S.m) * (1 - Math.exp(-dt / (d.fast ? 0.25 : 1.1)));
    S.v = was === null ? 0 : lerp(S.v ?? 0, Math.max(0, S.m - was) / dt, 0.06);
    camera(dt);
    const z = map.getZoom(), c = map.getCenter(), px = mpp(z, c.lat), ts = Math.max(1, truckPx(z) * px); stage.center([c.lng, c.lat]);
    const off = d.point, [la, lo] = off ?? track.at(S.m); fleet.start(); fleet.put({ X: wx(mercX(lo)), Z: wz(mercY(la)), head: track.heading(S.m, Math.max(26 * ts, 20)), ts, m: S.m, live: S.v > 0.4, crop, empty: d.empty, left: z > 13 && !off ? (track.kindAt(S.m) ? 0.25 : 1.5) * ts : 0 }); fleet.end(z);
    ring.position.set(wx(mercX(goal[1])), 0, wz(mercY(goal[0]))); ring.scale.setScalar(px * (15 + 9 * ((S.t * 0.7) % 1))); ring.material.opacity = 0.85 * (1 - ((S.t * 0.7) % 1));
    stage.wayside({ z, c, t: S.t, ts, key: 7, track, m: S.m, still: !!S.flight }); stage.light({ px, steady: S.sun === 'day', clock: Date.now(), wide: z > 15 }); paint(S.m, z); map.triggerRepaint(); inside = false;
    if (S.visible && !document.hidden && (!reduce || S.flight || S.settle-- > 0)) raf = requestAnimationFrame(frame);
  }
  function wake() { S.settle = 40; if (!raf && !S.gone) { S.last = performance.now(); raf = requestAnimationFrame(frame); } }
  const seen = new IntersectionObserver(([e]) => { S.visible = e.isIntersecting; if (S.visible) wake(); }, { rootMargin: '60px' }); seen.observe(el);
  const back = () => { if (!document.hidden) wake(); }; document.addEventListener('visibilitychange', back); map.on('move', () => { if (!inside) wake(); }); map.on('resize', wake);
  const sizes = new ResizeObserver(() => map.resize()); sizes.observe(el); const beat = reduce ? setInterval(wake, 2000) : 0;

  look('ride');
  return {
    map, S, look, wake, sun(v) { S.sun = v; wake(); },
    /** The customer's phone, or null when it is not shared. */
    person(p) { if (!p) { person?.remove(); person = null; } else if (person) person.setLngLat([p.lon, p.lat]); else person = mark('person', [p.lat, p.lon]); wake(); },
    stops(list) { for (const s of signs) s.mark.remove(); signs.length = 0; for (const x of list) { const e = stopEl(x.kind, x.text), h = document.createElement('div'); h.className = 'trip-sign'; h.append(e); signs.push({ kind: x.kind, el: e, mark: new ml.Marker({ element: h, anchor: 'bottom' }).setLngLat([x.loc[1], x.loc[0]]).addTo(map) }); } thin(); wake(); },
    dispose() { S.gone = true; cancelAnimationFrame(raf); clearInterval(beat); seen.disconnect(); sizes.disconnect(); document.removeEventListener('visibilitychange', back); stage.dispose(); try { map.remove(); } catch { /* already gone */ } },
  };
}
