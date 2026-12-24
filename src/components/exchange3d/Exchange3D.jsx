// The 3D map of the national exchange with its buttons and legend. The scene itself is scene.js; this file loads what it
// needs, keeps React out of its frame loop (the page hears the clock about eight times a second) and draws the panels.
import { useEffect, useRef, useState } from 'react';
import { Camera, Globe2, Maximize2, Minimize2, Moon, Sun, SkipForward } from 'lucide-react';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { routeTree, routeShape } from '../../engine/exchange';
import { fineShapes, livelyStart, makeTrack, LAYER_TONS } from '../../engine/roadTrack';
import { Note, Tags } from '../ui';
import './exchange3d.css';

const HOUR = 3600_000, BASE = import.meta.env.BASE_URL;
export const RIDE_SPEED = 1 / 720; // hours a second beside a truck: five seconds of road each second

export default function Exchange3D({ data, T, n, lang, crops, name, playing, speed, setSpeed, seek, selected, onSelect, quote, onTick, dateStr }) {
  const box = useRef(null), stage = useRef(null), scene = useRef(null), before = useRef(1), hear = useRef({});
  const [ready, setReady] = useState(false), [err, setErr] = useState(null), [ride, setRide] = useState(null), [part, setPart] = useState(0), [sun, setSun] = useState('auto'), [full, setFull] = useState(false);
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  hear.current = { onTick, onSelect, setSpeed, speed };

  useEffect(() => {
    let gone = false, made = null; setReady(false);
    (async () => {
      try {
        const [ml, { createExchangeScene }, outline, buf] = await Promise.all([
          import('maplibre-gl'), import('./scene.js'), fetch(`${BASE}geo/bd_outline.json`).then((r) => r.json()),
          fetch(`${BASE}geo/roads_fine.bin`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null), import('maplibre-gl/dist/maplibre-gl.css'),
        ]);
        ml.setWorkerUrl(workerUrl);
        const routes = await workOutRoutes(data, () => gone); if (gone) return;
        const paths = routes.map((r) => r && routeShape(data.roads, r)), shapeOf = buf && fineShapes(buf, data.roads), kept = new Map();
        const fineTrack = (i) => { // the followed truck's own road at full detail, worked out when it is asked for
          if (!shapeOf || !routes[i]) return null; if (kept.has(i)) return kept.get(i);
          const shapes = {}; for (const e of routes[i].edges) shapes[e] = shapeOf(e);
          const t = makeTrack(routeShape({ shapes }, routes[i])); kept.set(i, t); return t;
        };
        made = await createExchangeScene({
          ml, el: box.current, data, paths, fineTrack, outline, lang, reduce,
          onTick: (clock, moving, k) => { hear.current.onTick(clock); setPart(k); }, onSelect: (id) => hear.current.onSelect(id),
          onFollow: (i) => { setRide(i); if (i != null) { if (hear.current.speed !== RIDE_SPEED) before.current = hear.current.speed; hear.current.setSpeed(RIDE_SPEED); } else hear.current.setSpeed(before.current); },
        });
        if (gone || !made) { made?.dispose(); return; }
        scene.current = made; if (import.meta.env.DEV) window.__exMap = made; // lets a headless browser check the map in dev
        made.begin(livelyStart(data.replay) + HOUR / 3); setReady(true);
      } catch (e) { console.error(e); if (!gone) setErr(String(e?.message || e)); }
    })();
    return () => { gone = true; scene.current = null; made?.dispose(); };
  }, [data, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { scene.current?.play(playing); }, [ready, playing]);
  useEffect(() => { scene.current?.speed(speed); }, [ready, speed]);
  useEffect(() => { scene.current?.sun(sun); }, [ready, sun]);
  useEffect(() => { scene.current?.select(selected); }, [ready, selected]);
  useEffect(() => { if (ready) scene.current?.quote(quote?.shape ?? null); }, [ready, quote]);
  useEffect(() => { if (seek) scene.current?.seek(seek.at); }, [seek]);
  useEffect(() => { const f = () => setFull(document.fullscreenElement === stage.current); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);

  const trip = ride != null ? data.replay.trips[ride] : null;
  const legend = [['#c99b58', T(`বস্তার স্তূপ = উদ্বৃত্ত (এক স্তর ${n(LAYER_TONS)} টন)`, `Sacks = surplus (a layer is ${LAYER_TONS} t)`)], ['#e2561b', T(`খালি মাচা = ঘাটতি (এক তলা ${n(LAYER_TONS)} টন)`, `Empty rack = shortage (a storey is ${LAYER_TONS} t)`)], ['#f0ae22', T('ট্রাক, আসল সড়ক ধরে', 'Truck, on the real road')]];
  return (
    <div ref={stage} className="ex3d-stage relative min-h-[620px] flex-1 overflow-hidden bg-[#0d2233]">
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" aria-label={T('বাংলাদেশের ত্রিমাত্রিক মানচিত্র', '3D map of Bangladesh')} role="img" /></div>
      {!ready && !err && <div className="absolute inset-0 z-[3] grid place-items-center bg-[#0d2233]/70 text-[15px] font-semibold text-[#f7f4e6]">{T('রাস্তা, গুদাম আর ট্রাক সাজানো হচ্ছে…', 'Laying out roads, godowns and trucks…')}</div>}
      {err && <div className="absolute inset-x-4 top-4 z-[3]"><Note tone="warn">{T('এই ব্রাউজারে ত্রিমাত্রিক মানচিত্র চালু হয়নি। নিচের হিসাব ঠিকই কাজ করে।', 'The 3D map did not start in this browser. The numbers below still work.')}</Note></div>}
      {ready && (
        <>
          <div className="ex3d-glass pointer-events-none absolute left-3 top-3 z-[3] max-w-[260px] rounded-2xl px-3.5 py-2.5 text-[12.5px]">
            <div className="mb-1.5 text-[15px] font-bold tabular-nums">{dateStr}</div>
            {!trip && legend.map(([c, t]) => <div key={c} className="flex items-start gap-2 py-0.5"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: c }} />{t}</div>)}
            {!trip && <div className="mt-1 text-[11.5px] opacity-75">{T('দেখার সুবিধায় বড় করে আঁকা', 'Drawn larger than life')}</div>}
            {trip && (
              <div className="space-y-1.5">
                <div className="text-[13.5px] font-semibold leading-snug">{name(trip.from)} → {name(trip.to)}</div>
                <div className="opacity-85">{crops[trip.crop]?.[lang === 'bn' ? 0 : 1]} · {n(trip.tons, 1)} t · {n(trip.km)} km</div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/20"><div className="h-full rounded-full bg-[#ffc65c]" style={{ width: `${Math.max(1, part * 100)}%` }} /></div>
                <div className="flex justify-between text-[12px] tabular-nums opacity-85"><span>{n(part * trip.km)} km</span><span>{T('বাকি', 'left')} {n((1 - part) * trip.km)} km</span></div>
                <div className="text-[11.5px] opacity-70">{T('রাস্তার পথ, জমি আর বাড়ির নকশা আসল; দেয়াল, ছাদ, গাছ আঁকা; চালান সিমুলেটেড', 'Road line, land and house outlines are real; walls, roofs and trees are drawn; the load is simulated')}</div>
              </div>
            )}
          </div>
          <div className="absolute inset-x-3 bottom-11 z-[3] flex flex-wrap items-center gap-2">
            <button type="button" className="ex3d-glass ex3d-btn ex3d-main" onClick={() => scene.current?.follow()}>
              {trip ? <SkipForward size={16} /> : <Camera size={16} />}{trip ? T('আরেকটা ট্রাক', 'Another truck') : T('ট্রাকের সঙ্গে চলুন', 'Ride with a truck')}
            </button>
            <button type="button" className="ex3d-glass ex3d-btn" onClick={() => scene.current?.country()}><Globe2 size={16} />{T('পুরো দেশ', 'Whole country')}</button>
            <button type="button" className="ex3d-glass ex3d-btn" aria-pressed={sun === 'day'} onClick={() => setSun((v) => (v === 'auto' ? 'day' : 'auto'))}>
              {sun === 'auto' ? <Moon size={16} /> : <Sun size={16} />}{sun === 'auto' ? T('আসল দিন-রাত', 'Real day and night') : T('সবসময় দিন', 'Always day')}
            </button>
            {document.fullscreenEnabled && <button type="button" className="ex3d-glass ex3d-btn" aria-label={full ? T('ছোট করুন', 'Exit full screen') : T('পুরো পর্দা', 'Full screen')} onClick={() => (full ? document.exitFullscreen() : stage.current?.requestFullscreen())}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>}
            <span className="ml-auto"><Tags list={['SIMULATED']} /></span>
          </div>
        </>
      )}
    </div>
  );
}

// One shortest-path tree for each sending office, a slice of work a frame so the page stays responsive.
function workOutRoutes({ replay, graph, byId }, stopped) {
  const byFrom = new Map(); replay.trips.forEach((t, i) => { if (!byFrom.has(t.from)) byFrom.set(t.from, []); byFrom.get(t.from).push(i); });
  const from = [...byFrom.keys()], out = new Array(replay.trips.length).fill(null); let k = 0;
  return new Promise((ok) => {
    const step = () => {
      if (stopped()) return ok(out); const until = performance.now() + 24;
      while (k < from.length && performance.now() < until) { const id = from[k++], tree = routeTree(graph, byId[id].hq); for (const i of byFrom.get(id)) out[i] = tree?.to(byId[replay.trips[i].to].hq) ?? null; }
      if (k < from.length) setTimeout(step, 0); else ok(out);
    };
    step();
  });
}
