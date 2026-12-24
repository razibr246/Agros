// The 3D map of one trip with its camera buttons (scene: exchange3d/tripScene.js). Where 3D cannot start, `fallback` (the
// flat map) is shown instead, and a person can always choose the flat map.
import { useEffect, useRef, useState } from 'react';
import { Truck, Route as RouteIcon, MapPin, Maximize2, Minimize2, Moon, Sun, Map as MapIcon, Box, LocateFixed } from 'lucide-react';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useStore } from '../../store';
import '../exchange3d/exchange3d.css';

const KEY = 'agros:trip-map-flat';
const flatFirst = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

export default function TripMap({ trip, crop, drive, person, words, stops, height = 'min(68vh, 620px)', children, fallback }) {
  const { T, L } = useStore();
  const box = useRef(null), stage = useRef(null), scene = useRef(null), now = useRef(drive);
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [flat, setFlat] = useState(flatFirst), [mode, setMode] = useState('ride'), [sun, setSun] = useState('auto'), [full, setFull] = useState(false), [seen, setSeen] = useState(false);
  now.current = drive;
  const off = flat || failed;
  // A page may hold more than one trip: each map starts only when it comes near the screen.
  useEffect(() => { if (off || seen || !stage.current) return undefined; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: '250px' }); io.observe(stage.current); return () => io.disconnect(); }, [off, seen]);
  useEffect(() => {
    if (off || !trip || !seen) return undefined; let gone = false, made = null; setReady(false);
    (async () => {
      try {
        const [ml, { createTripScene }] = await Promise.all([import('maplibre-gl'), import('../exchange3d/tripScene.js'), import('maplibre-gl/dist/maplibre-gl.css')]);
        ml.setWorkerUrl(workerUrl); if (gone) return;
        made = await createTripScene({ ml, el: box.current, trip, crop, words, reduce: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, drive: () => now.current(), onMode: (m) => !gone && setMode(m) });
        if (gone || !made) { made?.dispose(); return; }
        scene.current = made; if (import.meta.env.DEV) window.__trip = made; setReady(true);
      } catch (e) { console.error(e); if (!gone) setFailed(true); }
    })();
    return () => { gone = true; scene.current = null; made?.dispose(); };
  }, [trip, off, seen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.person(person ?? null); }, [ready, person?.lat, person?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.stops((stops ?? []).filter((x) => x.loc).map((x) => ({ kind: x.kind, text: L(x.name), loc: x.loc }))); }, [ready, stops]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.sun(sun); }, [ready, sun]);
  useEffect(() => { const f = () => setFull(document.fullscreenElement === stage.current); document.addEventListener('fullscreenchange', f); return () => document.removeEventListener('fullscreenchange', f); }, []);
  const pick = (v) => { setFlat(v); try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* */ } };
  const VIEWS = [['ride', Truck, T('ট্রাকের সঙ্গে', 'With the truck')], ['near', MapPin, T('কত দূরে', 'How far')], ['route', RouteIcon, T('পুরো পথ', 'Whole way')]];
  const swap = !failed && <button type="button" className="ex3d-glass ex3d-btn !min-h-10 !px-3 max-sm:!px-2.5" onClick={() => pick(!flat)} aria-label={flat ? T('ত্রিমাত্রিক ম্যাপ', '3D map') : T('সাধারণ ম্যাপ', 'Flat map')}>{flat ? <Box size={16} /> : <MapIcon size={16} />}<span className="max-sm:sr-only">{flat ? T('ত্রিমাত্রিক', '3D') : T('সাধারণ', 'Flat')}</span></button>;
  if (off) return <div className="relative">{fallback}<div className="absolute bottom-10 left-3 z-[1000]">{swap}</div></div>;
  return (
    <div ref={stage} className="ex3d-stage relative overflow-hidden bg-[#0d2233]" style={{ height: full ? '100vh' : height, minHeight: 420 }}>
      <div className="absolute inset-0"><div ref={box} className="h-full w-full" role="img" aria-label={T('ট্রাকের সরাসরি ত্রিমাত্রিক ম্যাপ', 'Live 3D map of the truck')} /></div>
      {!ready && <div className="absolute inset-0 z-[3] grid place-items-center bg-[#0d2233]/75 text-[15px] font-semibold text-[#f7f4e6]">{T('রাস্তা ও ট্রাক সাজানো হচ্ছে…', 'Laying out the road and the truck…')}</div>}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[3]">{children}</div>
      {ready && (
        <div className="absolute inset-x-3 bottom-3 z-[3] flex flex-wrap items-center gap-1.5 pr-9">
          {mode === 'free' && <button type="button" className="ex3d-glass ex3d-btn ex3d-main !min-h-10" onClick={() => scene.current?.look('ride')}><LocateFixed size={16} />{T('ট্রাকে ফিরুন', 'Back to the truck')}</button>}
          <span className="ex3d-glass flex rounded-full p-1" role="group" aria-label={T('ম্যাপের দৃশ্য', 'Map view')}>{VIEWS.map(([k, Icon, w]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => scene.current?.look(k)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] max-sm:px-2.5 font-bold transition ${mode === k ? 'bg-[#ffc65c] text-[#2a1602]' : 'text-[#f7f4e6] hover:bg-white/10'}`}><Icon size={15} /><span className="max-sm:sr-only">{w}</span></button>)}</span>
          <button type="button" className="ex3d-glass ex3d-btn !min-h-10 !px-3 max-sm:!px-2.5" aria-pressed={sun === 'day'} aria-label={sun === 'auto' ? T('সবসময় দিন দেখান', 'Always show daylight') : T('এখনকার আলো দেখান', 'Show the light of this hour')} onClick={() => setSun((v) => (v === 'auto' ? 'day' : 'auto'))}>{sun === 'auto' ? <Moon size={16} /> : <Sun size={16} />}</button>
          {swap}
          {document.fullscreenEnabled && <button type="button" className="ex3d-glass ex3d-btn !min-h-10 !px-3 max-sm:!px-2.5" aria-label={full ? T('ছোট করুন', 'Exit full screen') : T('পুরো পর্দা', 'Full screen')} onClick={() => (full ? document.exitFullscreen() : stage.current?.requestFullscreen())}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>}
        </div>
      )}
    </div>
  );
}
