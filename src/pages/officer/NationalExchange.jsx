// জাতীয় উদ্বৃত্ত–ঘাটতি বিনিময় (national exchange). A 3D map of all 495 upazilas on the real main-road network
// (OCHA COD-AB headquarters, OpenStreetMap roads), a replay of a simulated season in which trucks move along those
// roads, the measured 2-year comparison of the three versions, and a quote for any pair of upazilas from the cited
// truck rate and speed. Calculations live in engine/exchange.js; this page only draws them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Truck, MapPin, Route as RouteIcon, Gauge, PackageCheck, AlertTriangle, Layers, Cpu, ExternalLink } from 'lucide-react';
import { googleDirectionsUrl } from '../../engine/googleMapsLinks';
import { useStore } from '../../store';
import { PageHeader, Card, Badge, Button, Tags, Note, Select, Input, Segmented } from '../../components/ui';
import { num } from '../../engine/dates';
import {
  buildGraph, routeTree, routeBetween, routeShape, quoteTransfer, pointAlong, HOUR, DAY,
  RATE_USD_PER_TKM, RATE_USD_RANGE, TK_PER_USD, TRUCK_KMH, TRUCK_TONS, KEEPS_HOURS,
} from '../../engine/exchange';
import { signColdStorageReceipt, q10ShelfLife, spotVsStorageCircuitBreaker, rankBuyerHubBids } from '../../engine/coldChain';
import { dispatchZapierEvent } from '../../engine/zapierBridge';
import { dispatchN8nEvent } from '../../engine/n8nBridge';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

const CROPS = { tomato: ['টমেটো', 'Tomato'], potato: ['আলু', 'Potato'], boro: ['বোরো ধান', 'Boro rice'], mustard: ['সরিষা', 'Mustard'] };
const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const PLAIN_STYLE = { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eef3ea' } }] };
const SPEEDS = [{ value: 3, label: '3 h/s' }, { value: 12, label: '12 h/s' }, { value: 48, label: '2 d/s' }];
const BD_CENTER = [90.3, 23.75];
const startZoom = (el) => ((el?.clientWidth ?? 800) < 500 ? 5.4 : 6.2); // the whole country on a phone too

// a square (about 9 km) round a headquarters, big enough to read at country scale, so a column stands on it; surplus west half, deficit east half
const square = ([lat, lon], side) => {
  const d = 0.04, w = side === 'surplus' ? [lon - d, lon] : [lon, lon + d];
  return [[[w[0], lat - d], [w[1], lat - d], [w[1], lat + d], [w[0], lat + d], [w[0], lat - d]]];
};
const fc = (features) => ({ type: 'FeatureCollection', features });
const line = (pts, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: pts.map(([la, lo]) => [lo, la]) } });

export default function NationalExchange() {
  const { s, T } = useStore();
  const lang = s.lang;
  const n = (x, dp = 0) => num(x, lang, { dp });
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(null);

  // --- data: everything is loaded only on this page ------------------------------------------------------------
  useEffect(() => {
    let gone = false;
    Promise.all([
      import('../../data/region/roads_bd.json'), import('../../data/region/upazilas_bd.json'),
      import('../../data/region/exchange_replay.json'), import('../../data/region/exchange_sim.json'),
    ]).then(([r, u, rp, sim]) => {
      if (gone) return;
      const roads = r.default, ups = u.default.upazilas.filter((x) => x.kind === 'upazila'), replay = rp.default;
      setData({ roads, ups, byId: Object.fromEntries(ups.map((x) => [x.id, x])), replay, sim: sim.default, graph: buildGraph(roads) });
    }).catch((e) => !gone && setFailed(String(e?.message || e)));
    return () => { gone = true; };
  }, []);

  // --- truck paths: one shortest-path tree per sending office, drawn on the road shapes --------------------------
  const [paths, setPaths] = useState(null);
  useEffect(() => {
    if (!data) return undefined;
    let gone = false;
    const { replay, graph, byId, roads } = data;
    const byFrom = new Map();
    replay.trips.forEach((t, i) => { if (!byFrom.has(t.from)) byFrom.set(t.from, []); byFrom.get(t.from).push(i); });
    const origins = [...byFrom.keys()], out = new Array(replay.trips.length);
    let k = 0;
    const step = () => {
      if (gone) return;
      const until = performance.now() + 30; // a slice of work per frame, so the page stays responsive
      while (k < origins.length && performance.now() < until) {
        const from = origins[k++], tree = routeTree(graph, byId[from].hq);
        for (const i of byFrom.get(from)) {
          const r = tree?.to(byId[replay.trips[i].to].hq);
          out[i] = r ? routeShape(roads, r) : [byId[from].hq, byId[replay.trips[i].to].hq];
        }
      }
      if (k < origins.length) requestAnimationFrame(step); else setPaths(out);
    };
    requestAnimationFrame(step);
    return () => { gone = true; };
  }, [data]);

  // --- clock -------------------------------------------------------------------------------------------------
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [clock, setClock] = useState(null);
  const [playing, setPlaying] = useState(!reduce);
  const [speed, setSpeed] = useState(12);
  const [storageMap, setStorageMap] = useState({});
  const [chamberPower, setChamberPower] = useState('grid');
  const [slotTons, setSlotTons] = useState(5);
  const [slotFarmers, setSlotFarmers] = useState(8);
  const [bookedReceipt, setBookedReceipt] = useState(null);
  const [zapierReceiptSt, setZapierReceiptSt] = useState('idle');
  const [n8nReceiptSt, setN8nReceiptSt] = useState('idle');
  const STORAGE_CYCLE = ['available', 'limited', 'full'];
  const getStorageFor = (u) => {
    if (!u) return { status: 'available', freeTons: 120, tempC: 4 };
    const override = storageMap[u.id];
    const hash = String(u.id).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const status = override || (hash % 5 === 0 ? 'full' : hash % 3 === 0 ? 'limited' : 'available');
    const freeTons = status === 'available' ? 85 + (hash % 70) : status === 'limited' ? 12 + (hash % 18) : 0;
    return { status, freeTons, tempC: status === 'full' ? 6 : 4 };
  };
  const startT = data?.replay.start ?? 0, endT = startT + (data?.replay.days.length ?? 0) * DAY;
  useEffect(() => { if (data && clock == null) setClock(data.replay.start + 9 * HOUR); }, [data, clock]);
  useEffect(() => {
    if (!playing || clock == null) return undefined;
    let raf, last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      setClock((c) => { const nx = c + dt * speed * HOUR; return nx >= endT ? startT + 9 * HOUR : nx; });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, clock == null, endT, startT]); // eslint-disable-line react-hooks/exhaustive-deps
  const dayIdx = clock == null ? 0 : Math.max(0, Math.min((data?.replay.days.length ?? 1) - 1, Math.floor((clock - startT) / DAY)));

  // --- what is happening at the clock ------------------------------------------------------------------------
  const now = useMemo(() => {
    if (!data || clock == null) return null;
    const { replay } = data;
    const moving = [], events = [];
    let delivered = 0, spoiled = 0, onRoad = 0;
    replay.trips.forEach((t, i) => {
      const end = t.done ?? t.arr;
      if (t.dep <= clock && clock < Math.min(t.arr, end)) { moving.push(i); onRoad += t.tons; }
      if (t.dep <= clock) events.push({ at: t.dep, kind: 'dep', t });
      if (end <= clock) { if (t.status === 'delivered') { delivered += t.tons; events.push({ at: end, kind: 'done', t }); } else if (t.status === 'spoiled') { spoiled += t.tons; events.push({ at: t.arr, kind: 'spoiled', t }); } }
    });
    const day = replay.days[dayIdx] ?? [];
    const surplus = day.reduce((a, b) => a + b[1], 0), deficit = day.reduce((a, b) => a + b[2], 0);
    return { moving, onRoad, delivered, spoiled, surplus, deficit, offices: day.filter((b) => b[2] > 0).length, events: events.sort((a, b) => b.at - a.at).slice(0, 7) };
  }, [data, clock, dayIdx]);

  // --- quote for any two upazilas ----------------------------------------------------------------------------
  const [qFrom, setQFrom] = useState('');
  const [qTo, setQTo] = useState('');
  const [qCrop, setQCrop] = useState('potato');
  const [qTons, setQTons] = useState(10);
  const findUp = (txt) => data?.ups.find((u) => `${u.en} (${u.district.en})` === txt || `${u.bn} (${u.district.bn})` === txt);
  const quote = useMemo(() => {
    const a = findUp(qFrom), b = findUp(qTo);
    if (!data || !a || !b || a.id === b.id) return null;
    const route = routeBetween(data.graph, a.hq, b.hq);
    if (!route) return { a, b, none: true };
    return { a, b, route, shape: routeShape(data.roads, route), q: quoteTransfer({ km: route.km, tons: Math.max(0.1, +qTons || 0), cropId: qCrop }) };
  }, [data, qFrom, qTo, qCrop, qTons]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- the map -----------------------------------------------------------------------------------------------
  const box = useRef(null), mapRef = useRef(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapErr, setMapErr] = useState(false);
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    if (data?.ups?.length && !selected) setSelected(data.ups[0].id);
  }, [data, selected]);
  useEffect(() => {
    if (!data || !box.current) return undefined;
    let map, gone = false;
    (async () => {
      try {
        const [ml] = await Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]);
        ml.setWorkerUrl(workerUrl);
        let style = PLAIN_STYLE;
        try { const r = await fetch(STYLE_URL, { signal: AbortSignal.timeout(5000) }); if (r.ok) style = await r.json(); } catch { /* offline or slow: plain background, the roads are ours anyway */ }
        if (gone) return;
        for (const k of ['center', 'zoom', 'pitch', 'bearing']) delete style[k]; // the country view is ours
        style.layers?.forEach((l) => { const tf = l.layout?.['text-field']; if (tf && JSON.stringify(tf).includes('name')) l.layout['text-field'] = ['coalesce', ['get', 'name:latin'], ['get', 'name_en'], ['get', 'name:en']]; });
        map = new ml.Map({ container: box.current, style, center: BD_CENTER, zoom: startZoom(box.current), pitch: 52, bearing: -12, maxPitch: 70, attributionControl: { compact: true }, cooperativeGestures: true }); // page scrolling passes over the map; Ctrl/⌘ + scroll or two fingers zoom it
        mapRef.current = map;
        if (import.meta.env.DEV) window.__exMap = map; // lets a headless browser check the map in dev
        map.addControl(new ml.NavigationControl({ visualizePitch: true }), 'top-right');
        map.on('load', () => {
          if (gone) return;
          const { roads } = data;
          const roadLines = roads.shapes.map((f) => { const pts = []; for (let i = 0; i < f.length; i += 2) pts.push([f[i + 1], f[i]]); return { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: pts } }; });
          map.addSource('roads', { type: 'geojson', data: fc(roadLines) });
          map.addLayer({ id: 'roads', type: 'line', source: 'roads', paint: { 'line-color': '#4d6b35', 'line-opacity': 0.7, 'line-width': ['interpolate', ['linear'], ['zoom'], 5, 0.7, 8, 1.4, 11, 2.5] } });
          map.addSource('cols', { type: 'geojson', data: fc([]) });
          map.addLayer({ id: 'cols', type: 'fill-extrusion', source: 'cols', paint: {
            'fill-extrusion-color': ['match', ['get', 'side'], 'surplus', '#1f8a4c', '#d9480f'],
            'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.88,
            'fill-extrusion-height-transition': { duration: 600 },
          } });
          map.addSource('routes', { type: 'geojson', data: fc([]) });
          map.addLayer({ id: 'routes', type: 'line', source: 'routes', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#f59f00', 'line-width': 2.2, 'line-opacity': 0.75 } });
          map.addSource('quote', { type: 'geojson', data: fc([]) });
          map.addLayer({ id: 'quote', type: 'line', source: 'quote', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#1c7ed6', 'line-width': 4.5 } });
          map.addSource('trucks', { type: 'geojson', data: fc([]) });
          map.addLayer({ id: 'trucks-halo', type: 'circle', source: 'trucks', paint: { 'circle-radius': 11, 'circle-color': '#f59f00', 'circle-opacity': 0.3 } });
          map.addLayer({ id: 'trucks', type: 'circle', source: 'trucks', paint: { 'circle-radius': 4.5, 'circle-color': '#ffffff', 'circle-stroke-color': '#e8590c', 'circle-stroke-width': 2.5 } });
          map.on('click', 'cols', (e) => setSelected(e.features?.[0]?.properties?.id ?? null));
          map.on('mouseenter', 'cols', () => { map.getCanvas().style.cursor = 'pointer'; });
          map.on('mouseleave', 'cols', () => { map.getCanvas().style.cursor = ''; });
          map.jumpTo({ center: BD_CENTER, zoom: startZoom(box.current), pitch: 52, bearing: -12 });
          setMapReady(true);
        });
        map.on('error', () => {}); // a missing tile must not break the page
      } catch { if (!gone) setMapErr(true); }
    })();
    return () => { gone = true; setMapReady(false); try { map?.remove(); } catch { /* already gone */ } mapRef.current = null; };
  }, [data]);

  // columns change once a day of the replay
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !data) return;
    const { replay, byId } = data, feats = [];
    for (const [i, sur, def] of replay.days[dayIdx] ?? []) {
      const u = byId[replay.offices[i]]; if (!u) continue;
      if (sur > 0) feats.push({ type: 'Feature', properties: { id: u.id, side: 'surplus', h: 4000 * Math.sqrt(sur) }, geometry: { type: 'Polygon', coordinates: square(u.hq, 'surplus') } });
      if (def > 0) feats.push({ type: 'Feature', properties: { id: u.id, side: 'deficit', h: 4000 * Math.sqrt(def) }, geometry: { type: 'Polygon', coordinates: square(u.hq, 'deficit') } });
    }
    map.getSource('cols')?.setData(fc(feats));
  }, [mapReady, data, dayIdx]);

  // trucks and their roads every frame
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !now || !paths) return;
    const { replay } = data;
    const trucks = [], routes = [];
    for (const i of now.moving) {
      const t = replay.trips[i], p = paths[i]; if (!p) continue;
      const [la, lo] = pointAlong(p, (clock - t.dep) / (t.arr - t.dep));
      trucks.push({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [lo, la] } });
      routes.push(line(p));
    }
    map.getSource('trucks')?.setData(fc(trucks));
    map.getSource('routes')?.setData(fc(routes));
  }, [mapReady, now, paths, clock, data]);

  // the quoted route
  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    map.getSource('quote')?.setData(fc(quote?.shape ? [line(quote.shape)] : []));
    if (quote?.shape) {
      const xs = quote.shape.map((p) => p[1]), ys = quote.shape.map((p) => p[0]);
      map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 60, pitch: 45, duration: reduce ? 0 : 1200 });
    }
  }, [mapReady, quote, reduce]);

  // --- render ------------------------------------------------------------------------------------------------
  const sel = selected && data ? data.byId[selected] : null;
  const selBal = sel && data ? (data.replay.days[dayIdx] ?? []).find((b) => data.replay.offices[b[0]] === sel.id) : null;
  const selTrips = sel && data ? data.replay.trips.filter((t) => (t.from === sel.id || t.to === sel.id) && t.dep <= (clock ?? 0)).slice(-5).reverse() : [];
  const name = (id) => { const u = data?.byId[id]; return u ? (lang === 'bn' ? u.bn ?? u.en : u.en) : id; };
  const dateStr = clock == null ? '' : new Date(clock).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  const runs = data?.sim?.runs;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={T('জাতীয় বিনিময়', 'National exchange')}
        title={T('উপজেলা থেকে উপজেলা: উদ্বৃত্ত আর ঘাটতি', 'Upazila to upazila: surplus and shortage')}
        subtitle={T(
          '৪৯৫টি উপজেলা আসল প্রধান সড়কে যুক্ত। ট্রাক রাস্তা ধরে চলে, খরচ ও সময় উদ্ধৃত হারে। নিচের মৌসুমটি সিমুলেটেড — কোনো অফিসের আসল তালিকা নয়।',
          '495 upazilas joined by the real main roads. Trucks move along those roads; cost and time come from cited rates. The season below is simulated — not any office’s real listings.',
        )}
        tags={['RECORD', 'RULE', 'SIMULATED']}
      />

      {failed && <Note tone="warn">{T('ডেটা লোড হয়নি: ', 'Could not load the data: ')}{failed}</Note>}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="flex flex-col overflow-hidden p-0">
          <div className="relative min-h-[560px] flex-1 bg-[#eef3ea]">
            <div ref={box} className="h-full w-full" aria-label={T('বাংলাদেশের ত্রিমাত্রিক মানচিত্র', '3D map of Bangladesh')} role="img" />
            {(!data || !paths) && !failed && (
              <div className="absolute inset-0 grid place-items-center text-[14px] text-muted">{T('রাস্তা আর ট্রাকের পথ সাজানো হচ্ছে…', 'Laying out roads and truck routes…')}</div>
            )}
            {mapErr && <div className="absolute inset-x-4 top-4"><Note tone="warn">{T('এই ব্রাউজারে ত্রিমাত্রিক মানচিত্র চলে না (WebGL নেই)। নিচের হিসাব ঠিকই কাজ করে।', 'This browser cannot draw the 3D map (no WebGL). The numbers below still work.')}</Note></div>}
            <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5 rounded-xl bg-white/90 px-3 py-2 text-[12.5px] shadow-sm backdrop-blur">
              <span className="font-mono-label text-[12px] text-ink">{dateStr}</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#1f8a4c]" />{T('উদ্বৃত্ত (উচ্চতা = টন)', 'Surplus (height = tons)')}</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-[#d9480f]" />{T('ঘাটতি', 'Shortage')}</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-[#e8590c] bg-white" />{T('রাস্তায় ট্রাক', 'Truck on the road')}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-border/70 px-4 py-3">
            <Button variant="secondary" onClick={() => setPlaying((p) => !p)} aria-label={playing ? T('থামান', 'Pause') : T('চালান', 'Play')}>
              {playing ? <Pause size={16} /> : <Play size={16} />}{playing ? T('থামান', 'Pause') : T('চালান', 'Play')}
            </Button>
            <Button variant="ghost" onClick={() => setClock(startT + 9 * HOUR)} aria-label={T('শুরুতে', 'Back to start')}><RotateCcw size={16} /></Button>
            <Segmented value={speed} onChange={setSpeed} options={SPEEDS} />
            <input type="range" className="min-w-[160px] flex-1 accent-primary-600" min={0} max={Math.max(0, (data?.replay.days.length ?? 1) - 1)} value={dayIdx}
              onChange={(e) => setClock(startT + +e.target.value * DAY + 9 * HOUR)} aria-label={T('মৌসুমের দিন', 'Day of the season')} />
            <Tags list={['SIMULATED']} />
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><Gauge size={18} />{T('এই মুহূর্তে', 'Right now')}<Tags list={['SIMULATED']} /></h2>
            {now ? (
              <dl className="grid grid-cols-2 gap-3 text-[14px]">
                <Stat label={T('রাস্তায় ট্রাকের চালান', 'Loads on the road')} value={`${n(now.moving.length)} · ${n(now.onRoad)} t`} />
                <Stat label={T('পৌঁছেছে (মোট)', 'Delivered so far')} value={`${n(now.delivered)} t`} />
                <Stat label={T('খালি উদ্বৃত্ত', 'Free surplus')} value={`${n(now.surplus)} t`} />
                <Stat label={T('খোলা ঘাটতি', 'Open shortage')} value={`${n(now.deficit)} t · ${n(now.offices)} ${T('অফিস', 'offices')}`} />
                <Stat label={T('নষ্ট', 'Spoiled')} value={`${n(now.spoiled)} t`} />
              </dl>
            ) : <p className="text-[14px] text-muted">…</p>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-3 flex items-center gap-2 text-[17px] font-bold"><Truck size={18} />{T('সর্বশেষ', 'Latest')}</h2>
            <ul className="space-y-2 text-[13.5px]">
              {now?.events.map((e) => (
                <li key={`${e.kind}${e.t.id}`} className="flex gap-2">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${e.kind === 'dep' ? 'bg-amber-500' : e.kind === 'done' ? 'bg-emerald-600' : 'bg-red-600'}`} />
                  <span>
                    {e.kind === 'dep' ? T('ছাড়ল', 'Left') : e.kind === 'done' ? T('পৌঁছাল, স্লিপ কোডে নিশ্চিত', 'Arrived, confirmed with the slip code') : T('নষ্ট হয়েছে', 'Spoiled')}
                    {': '}{n(e.t.tons, 1)} t {CROPS[e.t.crop]?.[lang === 'bn' ? 0 : 1]} · {name(e.t.from)} → {name(e.t.to)} · {n(e.t.km)} km
                  </span>
                </li>
              ))}
              {now && !now.events.length && <li className="text-muted">{T('এখনো কোনো চালান নেই', 'No loads yet')}</li>}
            </ul>
          </Card>
          {sel && (
            <Card className="p-5">
              <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><MapPin size={18} />{lang === 'bn' ? sel.bn ?? sel.en : sel.en}</h2>
              <p className="mb-3 text-[13.5px] text-muted">{lang === 'bn' ? `${sel.district.bn}, ${sel.division.bn}` : `${sel.district.en}, ${sel.division.en}`} · BBS {sel.code}</p>
              <p className="text-[14px]">{T('উদ্বৃত্ত', 'Surplus')} {n(selBal?.[1] ?? 0)} t · {T('ঘাটতি', 'Shortage')} {n(selBal?.[2] ?? 0)} t <Tags list={['SIMULATED']} /></p>
              <ul className="mt-2 space-y-1 text-[13px] text-muted">
                {selTrips.map((t) => <li key={t.id}>{t.from === sel.id ? '→ ' + name(t.to) : '← ' + name(t.from)} · {n(t.tons, 1)} t · {t.status === 'delivered' ? T('পৌঁছেছে', 'delivered') : t.status === 'spoiled' ? T('নষ্ট', 'spoiled') : T('পথে', 'on the way')}</li>)}
              </ul>
              {(() => {
                const st = getStorageFor(sel);
                const toneCls = st.status === 'available' ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : st.status === 'limited' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-red-50 border-red-200 text-red-900';
                const statusLabel = st.status === 'available' ? T('খালি আছে', 'Available') : st.status === 'limited' ? T('সীমিত জায়গা', 'Limited') : T('পূর্ণ (খালি নেই)', 'Full');
                return (
                  <div className={`mt-3 rounded-xl border p-3 text-[12.5px] ${toneCls}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold">
                        {T('উপজেলা হিমাগার / গুদাম:', 'Upazila Cold Storage:')} {statusLabel}
                      </span>
                      <span className="font-mono font-bold">
                        {st.freeTons > 0 ? `${n(st.freeTons)} t · ${n(st.tempC)}°C` : T('০ টন খালি', '0 t free')}
                      </span>
                    </div>
                    <p className="mt-1 opacity-85">
                      {st.status === 'full'
                        ? T('এই মুহূর্তে উপজেলা হিমাগারে জায়গা নেই — পার্শ্ববর্তী উপজেলা বা সরাসরি ক্রেতার কাছে পাঠান।', 'No cold-storage slots free right now — route to neighbouring upazila or direct buyer.')
                        : T('অফিস অনুমোদিত হিমাগার সংরক্ষণের জন্য উপলব্ধ।', 'Officer-verified storage bays open for temporary holding.')}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = STORAGE_CYCLE[(STORAGE_CYCLE.indexOf(st.status) + 1) % STORAGE_CYCLE.length];
                          setStorageMap((m) => ({ ...m, [sel.id]: next }));
                        }}
                        className="rounded-lg border border-current/25 bg-white/80 px-2.5 py-1 text-[11.5px] font-bold hover:bg-white cursor-pointer"
                      >
                        {T('স্টোরেজ অবস্থা পরিবর্তন করুন', 'Update Storage Availability')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setChamberPower((p) => (p === 'grid' ? 'outage' : p === 'outage' ? 'solar' : 'grid'))}
                        className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-bold cursor-pointer ${
                          chamberPower === 'outage'
                            ? 'border-red-400 bg-red-600 text-white'
                            : chamberPower === 'solar'
                              ? 'border-emerald-400 bg-emerald-600 text-white'
                              : 'border-current/25 bg-white/80 hover:bg-white'
                        }`}
                      >
                        {chamberPower === 'grid'
                          ? T('গ্রিড চালু (বিদ্যুৎ বিভ্রাট টেস্ট)', 'Grid OK (Run Outage Drill)')
                          : chamberPower === 'outage'
                            ? T('বিদ্যুৎ নেই! সোলার ব্যাকআপ চালু করুন', 'Grid Outage! Switch Solar Backup')
                            : T('সোলার + পিসিএম ব্যাকআপ সক্রিয়', 'Solar + PCM Backup Active')}
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5 rounded-lg border border-current/15 bg-white/60 p-2 text-[11px]">
                      <div>
                        <span className="opacity-70">{T('চেম্বার তাপ:', 'Chamber Temp:')}</span>{' '}
                        <strong className="font-mono">{chamberPower === 'outage' ? `${n(st.tempC + 4.8)}°C ↑` : `${n(st.tempC)}°C`}</strong>
                      </div>
                      <div>
                        <span className="opacity-70">{T('আর্দ্রতা:', 'RH%:')}</span>{' '}
                        <strong className="font-mono">{chamberPower === 'outage' ? '76%' : '88%'}</strong>
                      </div>
                      <div>
                        <span className="opacity-70">{T('জেনসেট/ব্যাটারি:', 'Backup:')}</span>{' '}
                        <strong className="font-mono">{chamberPower === 'solar' ? '92% · 14h' : chamberPower === 'outage' ? '0% ALERT' : '100%'}</strong>
                      </div>
                    </div>
                    {st.status !== 'full' && (
                      <div className="mt-2.5 rounded-lg border border-current/20 bg-white/75 p-2.5">
                        <p className="text-[11.5px] font-bold">
                          {T('যৌথ ৫০ কেজি বস্তা হিমাগার স্লট বুকিং (উপজেলা কো-অপ)', 'Collective 50 kg Bag Cold-Storage Slot Booking')}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <label className="flex items-center gap-1 text-[11px]">
                            <span>{T('টন:', 'Tons:')}</span>
                            <input
                              type="number"
                              min={1}
                              max={Math.max(1, st.freeTons)}
                              value={slotTons}
                              onChange={(e) => setSlotTons(Math.max(1, Number(e.target.value) || 1))}
                              className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11.5px]"
                            />
                          </label>
                          <label className="flex items-center gap-1 text-[11px]">
                            <span>{T('কৃষক:', 'Farmers:')}</span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={slotFarmers}
                              onChange={(e) => setSlotFarmers(Math.max(1, Number(e.target.value) || 1))}
                              className="w-14 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11.5px]"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setBookedReceipt(signColdStorageReceipt({
                              upazilaId: sel.id,
                              groupId: `COOP-${String(sel.id).toUpperCase().slice(0, 5)}`,
                              tons: slotTons,
                              farmersCount: slotFarmers,
                            }))}
                            className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11.5px] font-bold text-white hover:bg-emerald-800 cursor-pointer"
                          >
                            {T('স্লট বুক করুন ও রসিদ নিন', 'Reserve Slot & Sign Receipt')}
                          </button>
                        </div>
                        {bookedReceipt && (
                          <div className="mt-2 rounded border border-emerald-300 bg-emerald-50/90 p-2 text-[11px] text-emerald-950">
                            <div className="flex flex-wrap items-center justify-between gap-1 font-bold">
                              <span>{bookedReceipt.receiptId} · {n(bookedReceipt.bags50Kg)} {T('বস্তা (৫০ কেজি)', 'bags (50 kg)')}</span>
                              <span className="font-mono">৳{n(bookedReceipt.totalChargeTk)} ({T('জনপ্রতি', 'per farmer')} ৳{n(bookedReceipt.perFarmerTk)})</span>
                            </div>
                            <p className="mt-0.5 font-mono text-[10px] opacity-80">
                              HMAC: {bookedReceipt.hmacPreview} · {T('মেয়াদ:', 'Valid until:')} {bookedReceipt.validUntil}
                            </p>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={zapierReceiptSt === 'sending'}
                                onClick={async () => {
                                  setZapierReceiptSt('sending');
                                  const r = await dispatchZapierEvent({
                                    event: 'exchange_transfer_dispatch',
                                    approvedByHuman: true,
                                    lang: s.lang,
                                    payload: {
                                      receiptId: bookedReceipt.receiptId,
                                      upazilaId: sel.id,
                                      bags50Kg: bookedReceipt.bags50Kg,
                                      totalChargeTk: bookedReceipt.totalChargeTk,
                                      chamberPower,
                                    },
                                  });
                                  setZapierReceiptSt(r.ok ? 'sent' : 'queued');
                                }}
                                className="rounded bg-slate-900 px-2 py-0.5 text-[10.5px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                              >
                                {zapierReceiptSt === 'sent'
                                  ? T('জ্যাপিয়ারে পাঠানো হয়েছে ✓', 'Dispatched to Zapier ✓')
                                  : zapierReceiptSt === 'queued'
                                    ? T('জ্যাপিয়ার লগে সংরক্ষিত ✓', 'Logged in Zapier Queue ✓')
                                    : T('জ্যাপিয়ারে রসিদ পাঠান (অনুমোদিত)', 'Dispatch Receipt to Zapier (Approved)')}
                              </button>
                              <button
                                type="button"
                                disabled={n8nReceiptSt === 'sending'}
                                onClick={async () => {
                                  setN8nReceiptSt('sending');
                                  const r = await dispatchN8nEvent({
                                    event: 'cold_storage_alert',
                                    approvedByHuman: true,
                                    lang: s.lang,
                                    upazila: sel.id,
                                    payload: {
                                      receiptId: bookedReceipt.receiptId,
                                      bags50Kg: bookedReceipt.bags50Kg,
                                      totalChargeTk: bookedReceipt.totalChargeTk,
                                      chamberPower,
                                    },
                                  });
                                  setN8nReceiptSt(r.ok ? 'sent' : 'queued');
                                }}
                                className="rounded bg-emerald-800 px-2 py-0.5 text-[10.5px] font-bold text-white hover:bg-emerald-900 cursor-pointer"
                              >
                                {n8nReceiptSt === 'sent'
                                  ? T('n8n-এ পাঠানো হয়েছে ✓', 'Dispatched to n8n ✓')
                                  : n8nReceiptSt === 'queued'
                                    ? T('n8n লগে সংরক্ষিত ✓', 'Logged in n8n Queue ✓')
                                    : T('n8n-এ পাঠান (সেলফ-হোস্টেড)', 'Dispatch to n8n (Self-Hosted)')}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </Card>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><RouteIcon size={18} />{T('যেকোনো দুই উপজেলার খরচ', 'Cost between any two upazilas')}<Tags list={['RECORD', 'RULE']} /></h2>
          <p className="mb-4 text-[13.5px] text-muted">{T('আসল সড়কপথ, উদ্ধৃত ট্রাক ভাড়া ও গতি দিয়ে হিসাব।', 'Worked out on the real roads with the cited truck rate and speed.')}</p>
          <datalist id="ex-upazilas">{data?.ups.map((u) => <option key={u.id} value={lang === 'bn' && u.bn ? `${u.bn} (${u.district.bn})` : `${u.en} (${u.district.en})`} />)}</datalist>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[13px] font-semibold">{T('কোথা থেকে', 'From')}<Input list="ex-upazilas" value={qFrom} onChange={(e) => setQFrom(e.target.value)} placeholder={T('উপজেলা লিখুন', 'Type an upazila')} /></label>
            <label className="text-[13px] font-semibold">{T('কোথায়', 'To')}<Input list="ex-upazilas" value={qTo} onChange={(e) => setQTo(e.target.value)} placeholder={T('উপজেলা লিখুন', 'Type an upazila')} /></label>
            <label className="text-[13px] font-semibold">{T('ফসল', 'Crop')}<Select value={qCrop} onChange={(e) => setQCrop(e.target.value)}>{Object.entries(CROPS).map(([k, v]) => <option key={k} value={k}>{lang === 'bn' ? v[0] : v[1]}</option>)}</Select></label>
            <label className="text-[13px] font-semibold">{T('টন', 'Tons')}<Input type="number" min="0.1" step="0.5" value={qTons} onChange={(e) => setQTons(e.target.value)} /></label>
          </div>
          {quote?.none && <Note tone="warn" className="mt-4">{T('মানচিত্রের প্রধান সড়কে এদের যোগ নেই (দ্বীপে ফেরি লাগে, যা এখানে হিসাব করা হয় না)।', 'The mapped main roads do not join these (an island needs a ferry, which is not worked out here).')}</Note>}
          {quote?.q && (
            <dl className="mt-4 grid grid-cols-2 gap-3 text-[14px]">
              <Stat label={T('সড়কপথ', 'Road distance')} value={`${n(quote.route.km)} km`} note={quote.route.refs.slice(0, 4).join(', ')} />
              <Stat label={T('ট্রাকে সময়', 'Time by truck')} value={`${n(quote.q.driveHours, 1)} h`} note={T(`ফাঁকা রাস্তায় ${n(quote.q.freeFlowHours, 1)} h`, `${n(quote.q.freeFlowHours, 1)} h on empty roads`)} />
              <Stat label={T('খরচ / কেজি', 'Cost per kg')} value={`৳${n(quote.q.costPerKg, 2)}`} note={`৳${n(quote.q.costPerKgRange[0], 2)}–${n(quote.q.costPerKgRange[1], 2)}`} />
              <Stat label={T('মোট খরচ', 'Total cost')} value={`৳${n(quote.q.costTk)}`} note={`${n(quote.q.trucks)} × ${TRUCK_TONS} t ${T('ট্রাক', 'trucks')}`} />
              {quote.q.keepsHours && (
                <div className="col-span-2">
                  <Badge tone={quote.q.fresh ? 'green' : 'red'}>{quote.q.fresh ? T('টাটকা পৌঁছাবে', 'Arrives fresh') : T('টাটকা পৌঁছাবে না', 'Will not arrive fresh')}</Badge>
                  <span className="ml-2 text-[13px] text-muted">{T(`যাত্রা রাখার সময়ের ${n(quote.q.shelfShare * 100)}% নেয় (সীমা ৫০%)`, `the trip uses ${n(quote.q.shelfShare * 100)}% of the keeping time (limit 50%)`)}</span>
                </div>
              )}
              {quote.from && quote.to && (
                <div className="col-span-2">
                  <a
                    href={googleDirectionsUrl({ originLat: quote.from.lat, originLon: quote.from.lon, destLat: quote.to.lat, destLon: quote.to.lon })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50 px-3 py-1.5 text-[12.5px] font-semibold text-primary-800 hover:bg-primary-100"
                  >
                    <RouteIcon size={14} />
                    {T('গুগল ম্যাপে ট্রাক রুট খুলুন', 'Open truck route in Google Maps')}
                    <ExternalLink size={12} />
                  </a>
                </div>
              )}
            </dl>
          )}
          <p className="mt-4 text-[12.5px] leading-5 text-muted">
            {T('সূত্র', 'Sources')}: ${RATE_USD_PER_TKM}/t-km ({RATE_USD_RANGE.join('–')}) — World Bank 2020, <i>Moving Forward</i>, p. 69; ADB TA 59189-001 (2025), p. 9; ৳{TK_PER_USD}/$ (1 Aug 2025). {TRUCK_KMH} km/h — World Bank 2020, p. 73. {T('টমেটো', 'Tomato')} {KEEPS_HOURS.tomato / 24} {T('দিন', 'days')} — Nasrin et al. 2008, doi:10.3329/bjar.v33i4.2291. {T('রাস্তা', 'Roads')} © OpenStreetMap (ODbL).
          </p>
        </Card>

        <Card className="p-5">
          <h2 className="mb-1 flex items-center gap-2 text-[17px] font-bold"><Layers size={18} />{T('দুই বছরে তিন সংস্করণ', 'Three versions over two years')}<Tags list={['SIMULATED']} /></h2>
          <p className="mb-3 text-[13.5px] text-muted">
            {T(`${n(data?.sim?.offices ?? 495)}টি উপজেলা, ${n(data?.sim?.days ?? 730)} দিন, একই বীজ (${data?.sim?.seed ?? 42})। আগের পাতা (v1), প্রতিটি অফিস নিজে বেছে নেয় (v2), জাতীয় সকালের পরিকল্পনা (v3)।`,
              `${n(data?.sim?.offices ?? 495)} upazilas, ${n(data?.sim?.days ?? 730)} days, one seed (${data?.sim?.seed ?? 42}). The old page (v1), each office picks for itself (v2), one national morning plan (v3).`)}
          </p>
          {runs ? (
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead><tr className="text-left text-muted"><th className="py-1.5 pr-2 font-semibold" />{['v1', 'v2', 'v3'].map((k) => <th key={k} className="px-2 py-1.5 text-right font-semibold">{k}</th>)}</tr></thead>
                <tbody>
                  {[
                    [T('ঘাটতির কত % মেটে', 'Shortage filled'), (m) => `${n(m.fillPct, 1)}%`],
                    [T('পৌঁছানো টন', 'Tons delivered'), (m) => n(m.deliveredTons)],
                    [T('অনুরোধ থেকে পৌঁছানো (মধ্যমা)', 'Request to delivery (median)'), (m) => `${n(m.hoursToDeliverMedian, 1)} h`],
                    [T('যে মাল ছিল না তার দাবি', 'Claims on stock that was not there'), (m) => n(m.ghostTrips)],
                    [T('ভুল ফসল পাঠানো (t)', 'Wrong crop sent (t)'), (m) => n(m.wrongCropTons)],
                    [T('নষ্ট (t)', 'Spoiled (t)'), (m) => n(m.spoiledTons)],
                    [T('খরচের হিসাবে ভুল (মধ্যমা)', 'Cost estimate error (median)'), (m) => `${n(m.costErrMedianPct, 1)}%`],
                    [T('বিভাগে বিভাগে ফারাক', 'Gap between divisions'), (m) => `${n(m.fillSpreadPts, 1)} pts`],
                    [T('একই আইডি দুবার', 'Duplicate ids'), (m) => n(m.idCollisions)],
                  ].map(([label, f]) => (
                    <tr key={label} className="border-t border-border/60">
                      <td className="py-1.5 pr-2">{label}</td>
                      {['v1', 'v2', 'v3'].map((k) => <td key={k} className="px-2 py-1.5 text-right font-mono-label">{runs[k] ? f(runs[k].metrics) : '–'}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-[14px] text-muted">…</p>}
          {runs?.v2 && runs?.v3 && (() => {
            const a = runs.v2.metrics, b = runs.v3.metrics, more = b.fillPct > a.fillPct;
            return (
              <p className="mt-3 text-[13.5px] leading-6">
                {T(`জাতীয় পরিকল্পনা (v3) ঘাটতি ${more ? 'বেশি' : 'বেশি নয়'} মেটায় (${n(b.fillPct, 1)}% বনাম ${n(a.fillPct, 1)}%); অনুরোধ থেকে পৌঁছাতে মধ্যমা ${n(b.hoursToDeliverMedian, 1)} ঘণ্টা বনাম ${n(a.hoursToDeliverMedian, 1)} ঘণ্টা। সীমা মূলত উদ্বৃত্ত কতটা আছে, মেলানোর পদ্ধতি নয়।`,
                  `The national plan (v3) fills ${more ? 'more' : 'no more'} of the shortage (${n(b.fillPct, 1)}% against ${n(a.fillPct, 1)}%); the median from request to delivery is ${n(b.hoursToDeliverMedian, 1)} h against ${n(a.hoursToDeliverMedian, 1)} h. The limit is mostly how much surplus exists, not how it is matched.`)}
              </p>
            );
          })()}
          <Note tone="gold" className="mt-4">
            {T('সিমুলেশনের অফিস, তালিকা, দাম ও অনুপস্থিতি বানানো (docs/THRESHOLDS.md); রাস্তা ও উপজেলা সদর আসল। এটি মাঠের প্রমাণ নয়। পুনরায় চালাতে: npm run sim:exchange',
              'The simulation’s listings, prices and absences are invented (docs/THRESHOLDS.md); roads and upazila headquarters are real. This is not field evidence. Re-run: npm run sim:exchange')}
          </Note>
        </Card>
      </div>

      <AgentColdChainCard T={T} n={n} crop={qCrop} />

      <Note>
        <span className="inline-flex items-center gap-1.5 font-semibold"><PackageCheck size={16} />{T('কীভাবে কাজ করে', 'How it works')}</span>{' '}
        {T('ঘাটতির অফিস অনুরোধ পাঠালে টন সংরক্ষিত হয়, তাই একই মাল দুজন নিতে পারে না। উদ্বৃত্তের অফিস গুদাম দেখে গ্রহণ করে, ট্রাক ছাড়ে; চালকের স্লিপের ৬ অঙ্কের কোড দিয়ে প্রাপক নিশ্চিত করে। পচনশীল মাল গ্রহণ ও ছাড়ার সময় আবার যাচাই হয়। প্রতিদিন সকালে জাতীয় পরিকল্পনা সব উদ্বৃত্ত আর ঘাটতি একসাথে মিলিয়ে সবচেয়ে বেশি টন সরানোর পথ খোঁজে (min-cost max-flow)।',
          'A request from the shortage office reserves the tons, so two offices cannot take the same stock. The surplus office checks its store, accepts and sends the truck; the receiver confirms with the 6-digit code on the driver’s slip. Perishable loads are checked again at acceptance and departure. Each morning the national plan matches every surplus to every shortage at once, moving the most tons first (min-cost max-flow).')}
        {' '}<AlertTriangle size={14} className="inline" /> {T('ফেরি ও দ্বীপ (ভোলা, হাতিয়া, সন্দ্বীপ, মনপুরা) এখনো হিসাবে নেই।', 'Ferries and islands (Bhola, Hatiya, Sandwip, Monpura) are not worked out yet.')}
      </Note>
    </div>
  );
}

function AgentColdChainCard({ T, n, crop }) {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);

  const runAdvisor = async () => {
    setBusy(true);
    const payload = { upazila: 'Godagari', cropId: crop || 'tomato', quantityKg: 1000, tempC: 30, tripHours: 12 };
    try {
      const r = await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (r.ok) {
        const data = await r.json();
        if (data?.ok) { setRes(data); setBusy(false); return; }
      }
    } catch {
      /* offline deterministic fallback below */
    }
    const q10 = q10ShelfLife(payload);
    const circuit = spotVsStorageCircuitBreaker({ quantityKg: 1000, costFloorTk: 22, spotOfferTk: 18, expectedPostStorageTk: 36 });
    const hubs = rankBuyerHubBids(payload);
    setRes({
      ok: true,
      offline: true,
      frameworks: ['Google ADK (@google/adk)', 'Mastra (@mastra/core)'],
      adk: { q10, circuit, topHubs: hubs.slice(0, 3) },
      mastra: { topHub: hubs[0] },
    });
    setBusy(false);
  };

  return (
    <Card className="mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[17px] font-bold">
            <Cpu size={18} />
            {T('Google ADK + Mastra কোল্ড-চেইন ও মার্কেট এজেন্ট', 'Google ADK + Mastra Cold-Chain & Market Agent')}
          </h2>
          <p className="mt-0.5 text-[13.5px] text-muted">
            {T('নির্বাচিত ফসলের জন্য Q10 পচনশীলতা, স্পট বনাম হিমাগার সার্কিট ব্রেকার এবং সেরা ক্রেতা হাব যাচাই করুন।',
              'Evaluate Q10 spoilage risk, spot-vs-storage arbitrage, and top B2B buyer hubs for the selected crop.')}
          </p>
        </div>
        <Button onClick={runAdvisor} disabled={busy}>
          {busy ? T('হিসাব চলছে...', 'Running...') : T('এজেন্ট বিশ্লেষণ চালান', 'Run ADK + Mastra Analysis')}
        </Button>
      </div>
      {res && (
        <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label={T('বাকি শেলফ-লাইফ (Q10)', 'Remaining Shelf Life (Q10)')}
            value={`${n(res.adk?.q10?.remainingHours ?? 0, 1)} h`}
            note={res.offline ? T('অফলাইন ডিটারমিনিস্টিক ইঞ্জিন', 'Offline deterministic engine') : 'Google ADK + Mastra'}
          />
          <Stat
            label={T('সংরক্ষণ বনাম স্পট লাভ', 'Storage vs. Spot Gain')}
            value={`৳${n(res.adk?.circuit?.deltaPiVsSpotTk ?? 0)}`}
            note={res.adk?.circuit?.recommendHold ? T('হিমাগারে রাখা লাভজনক', 'Hold in storage') : T('দ্রুত বিক্রি করুন', 'Dispatch now')}
          />
          <Stat
            label={T('সেরা ক্রেতা হাব', 'Top Buyer Hub')}
            value={res.mastra?.topHub?.name ?? res.adk?.topHubs?.[0]?.name ?? '—'}
            note={`৳${n(res.mastra?.topHub?.netTkPerKg ?? res.adk?.topHubs?.[0]?.netTkPerKg ?? 0, 1)}/kg`}
          />
        </dl>
      )}
    </Card>
  );
}

function Stat({ label, value, note }) {
  return (
    <div className="rounded-xl bg-black/[.03] px-3 py-2">
      <dt className="text-[12.5px] text-muted">{label}</dt>
      <dd className="font-mono-label text-[16px] font-bold text-ink">{value}</dd>
      {note && <dd className="text-[12px] text-muted">{note}</dd>}
    </div>
  );
}
