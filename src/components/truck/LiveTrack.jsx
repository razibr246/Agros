// Live tracking of a booked truck on its road route: the truck glides to each new fix, the road behind it turns green,
// a ring shows the GPS accuracy, and the panel gives the signal's age, speed, km left, the arrival time with its range,
// and alerts (stopped, off the route, signal lost). Rules and numbers: engine/truckTracking.js (pure, tested).
//
// Where the fixes come from:
//   - a real driver's phone, when the driver turns on "Share live location" in the driver app (supply/trackBus.js);
//     labelled GPS, and OWN (the driver's own phone);
//   - for the sample drivers, a simulated drive (truckTracking.simulatedPings), labelled Simulated and DEMO. It can be
//     played faster for a demo; the page then says how much faster.
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Polyline, CircleMarker, Circle, Marker, Tooltip, useMap } from 'react-leaflet';
import { Radio, Gauge, Route as RouteIcon, Clock3, AlertTriangle, PauseCircle, SignalLow, Crosshair, FastForward, Flag, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import MapFrame from '../map/MapFrame';
import { PinMarker, RouteLine, MapLegend } from './truckMapKit';
import { useFmt } from '../../supply/useFmt';
import { readFixes, subscribeFixes } from '../../supply/trackBus';
import { buildGraph, routeBetween } from '../../engine/exchange';
import { routeIndex, emptyTrack, addPing, addPings, trackStatus, simulatedPings, pointAt } from '../../engine/truckTracking';

let graphPromise = null;
export const loadRoadGraph = () => (graphPromise ??= import('../../data/region/roads_bd.json').then((m) => buildGraph(m.default)));

const truckIcon = (heading, tone) => L.divIcon({
  className: '',
  iconSize: [46, 46], iconAnchor: [23, 23],
  html: `<div style="position:relative;width:46px;height:46px">
    <div style="position:absolute;inset:0;transform:rotate(${heading}deg)"><svg width="46" height="46" viewBox="0 0 46 46"><path d="M23 1 L29 9 L17 9 Z" fill="${tone}" stroke="#fff" stroke-width="1.5"/></svg></div>
    <div style="position:absolute;left:5px;top:5px;width:36px;height:36px;border-radius:12px;background:${tone};box-shadow:0 0 0 3px #fff,0 8px 16px -4px rgba(0,0,0,.5);display:grid;place-items:center">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h11v10H3z"/><path d="M14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg></div></div>`,
});

// The truck moves smoothly to each new place instead of jumping.
function GlideMarker({ to, heading, tone, label }) {
  const ref = useRef(null);
  const from = useRef(to);
  const icon = useMemo(() => truckIcon(heading, tone), [Math.round(heading / 10), tone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = ref.current;
    if (!m || !to) return undefined;
    const a = from.current ?? to, b = to;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { m.setLatLng(b); from.current = b; return undefined; }
    const t0 = performance.now(), D = 900;
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / D), e = k * (2 - k);
      const p = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      m.setLatLng(p); from.current = p;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to?.[0], to?.[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return to ? <Marker ref={ref} position={from.current ?? to} icon={icon} zIndexOffset={1000}><Tooltip direction="top" offset={[0, -16]}>{label}</Tooltip></Marker> : null;
}

function Follow({ at, on }) {
  const map = useMap();
  const first = useRef(true);
  useEffect(() => {
    if (!at || !on) return;
    try { if (first.current) { map.setView(at, Math.max(map.getZoom(), 11)); first.current = false; } else map.panTo(at, { animate: true, duration: 0.8 }); } catch { /* map gone */ }
  }, [at?.[0], at?.[1], on]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function FitRoute({ path }) {
  const map = useMap();
  useEffect(() => { try { map.fitBounds(path, { padding: [28, 28], maxZoom: 12 }); } catch { /* */ } }, [path.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const bearing = (a, b) => {
  if (!a || !b) return 0;
  const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r);
  const x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r);
  return (Math.atan2(y, x) / r + 360) % 360;
};

const EVENT_WORD = {
  first_fix: { bn: 'প্রথম অবস্থান পাওয়া গেছে', en: 'First position received' },
  halfway: { bn: 'অর্ধেক পথ পার', en: 'Halfway there' },
  near: { bn: '১০ কিমির মধ্যে — তৈরি থাকুন', en: 'Within 10 km — get ready' },
  arrived: { bn: 'নামানোর জায়গায় পৌঁছেছে', en: 'Arrived at the drop' },
  off_route: { bn: 'পথ থেকে সরে গেছে', en: 'Left the route' },
  back_on_route: { bn: 'আবার পথে', en: 'Back on the route' },
};

// b: the booking (state on_road); sample: the driver is a sample (simulated drive).
export default function LiveTrack({ b, sample }) {
  const { T, L: Lw } = useStore();
  const f = useFmt();
  const [graph, setGraph] = useState(null);
  const [failed, setFailed] = useState(false);
  const [follow, setFollow] = useState(true);
  const [speedup, setSpeedup] = useState({ x: 1, real: Date.now(), sim: Date.now() });
  const [tick, setTick] = useState(Date.now());
  const trackRef = useRef(emptyTrack());
  const lastSim = useRef(null);
  const [, bump] = useState(0);
  useEffect(() => { let gone = false; loadRoadGraph().then((g) => !gone && setGraph(g), () => !gone && setFailed(true)); return () => { gone = true; }; }, []);
  useEffect(() => { const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t); }, []);

  const idx = useMemo(() => {
    if (!graph && !failed) return null;
    const r = graph ? routeBetween(graph, b.from.loc, b.to.loc) : null;
    try { return routeIndex(r?.path?.length > 1 ? r.path : [b.from.loc, b.to.loc]); } catch { return null; }
  }, [graph, failed, b.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const leftAt = b.log?.find((x) => x.to === 'on_road')?.at ?? b.log?.at(-1)?.at;

  // Real GPS fixes win: once the driver's phone sends one, the simulation stops and the track starts again from GPS.
  const [gps, setGps] = useState(() => readFixes(b.id).length > 0);
  const simulated = sample && !gps;
  // the simulated drive's own clock: real time, or played faster for a demo
  const simNow = simulated ? speedup.sim + (tick - speedup.real) * speedup.x : tick;
  useEffect(() => { trackRef.current = emptyTrack(); lastSim.current = null; bump((n) => n + 1); }, [idx, b.id, simulated]);
  useEffect(() => {
    if (!idx) return undefined;
    if (!simulated) { trackRef.current = addPings(trackRef.current, idx, readFixes(b.id)); bump((n) => n + 1); }
    return subscribeFixes(b.id, (fix) => {
      if (simulated) { setGps(true); return; }
      const r = addPing(trackRef.current, idx, fix);
      if (r.ok) { trackRef.current = r.track; bump((n) => n + 1); }
    });
  }, [idx, simulated, b.id]);
  useEffect(() => {
    if (!idx || !simulated || !leftAt) return;
    const to = new Date(simNow).toISOString();
    const from = lastSim.current ? new Date(Date.parse(lastSim.current) + 1).toISOString() : leftAt;
    if (Date.parse(to) <= Date.parse(from)) return;
    const pings = simulatedPings(idx, { seed: b.id, leftAt, from, to, everyS: 20 });
    if (pings.length) { trackRef.current = addPings(trackRef.current, idx, pings); lastSim.current = pings.at(-1).at; bump((n) => n + 1); }
  }, [idx, simulated, leftAt, Math.floor(simNow / 20000)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!idx) return <div className="h-[300px] animate-pulse rounded-xl bg-black/[.04]" aria-label={T('পথ আসছে', 'Loading the route')} />;
  const st = trackStatus(trackRef.current, idx, new Date(simNow).toISOString());
  const done = st.km > 0 ? [...idx.path.filter((_, i) => idx.cum[i] <= st.km), pointAt(idx, st.km)] : [];
  const prevKm = trackRef.current.pings.at(-4)?.km ?? 0;
  const heading = bearing(pointAt(idx, prevKm), pointAt(idx, Math.min(idx.total, st.km + 0.05)));
  const realOf = (iso) => (simulated ? speedup.real + (Date.parse(iso) - speedup.sim) / speedup.x : Date.parse(iso));
  const clock = (iso) => new Date(realOf(iso)).toLocaleTimeString(f.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  const ageWord = st.ageS == null ? '' : st.ageS < 60 ? T(`${f.n(st.ageS)} সেকেন্ড আগে`, `${f.n(st.ageS)} s ago`) : T(`${f.n(st.ageS / 60)} মিনিট আগে`, `${f.n(st.ageS / 60)} min ago`);
  const PILL = {
    none: { cls: 'bg-black/[.06] text-muted', icon: Radio, word: simulated ? T('সিমুলেশন শুরু হচ্ছে…', 'Starting the simulation…') : T('চালকের ফোনের অবস্থানের অপেক্ষায়', 'Waiting for the driver’s phone') },
    live: { cls: 'bg-emerald-100 text-emerald-800', icon: Radio, word: T(`সরাসরি · ${ageWord}`, `Live · ${ageWord}`) },
    stale: { cls: 'bg-amber-100 text-amber-900', icon: SignalLow, word: T(`সংকেত দুর্বল · ${ageWord}`, `Weak signal · ${ageWord}`) },
    lost: { cls: 'bg-red-100 text-red-800', icon: SignalLow, word: T(`সংকেত নেই · শেষ ${ageWord}`, `Signal lost · last ${ageWord}`) },
  }[st.mode];
  const tone = st.mode === 'live' ? '#ea580c' : st.mode === 'stale' ? '#d97706' : '#6b7280';
  const fast = speedup.x > 1;
  const setX = (x) => setSpeedup({ x, real: tick, sim: simNow });

  return (
    <div className="overflow-hidden rounded-xl bg-white ring-1 ring-border">
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-3 py-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12.5px] font-bold ${PILL.cls}`}>
          {st.mode === 'live' ? <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-70 motion-reduce:animate-none" /><span className="relative inline-flex size-2 rounded-full bg-emerald-600" /></span> : <PILL.icon size={13} />}
          {PILL.word}
        </span>
        <span className="text-[12px] text-muted">{simulated ? T('সিমুলেটেড অবস্থান (নমুনা চালক)', 'Simulated position (sample driver)') : T('চালকের ফোনের জিপিএস', 'GPS from the driver’s phone')}{st.accuracyM ? ` · ±${f.n(st.accuracyM)} m` : ''}</span>
        <Tags list={simulated ? ['DEMO', 'RULE'] : ['OWN', 'RULE']} />
        <span className="ml-auto flex items-center gap-1">
          {simulated && <button type="button" onClick={() => setX(fast ? 1 : 60)} className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ring-1 transition ${fast ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-ink ring-border hover:bg-black/[.03]'}`} aria-pressed={fast}><FastForward size={14} />{fast ? T('৬০× দ্রুত (ডেমো)', '60× faster (demo)') : T('দ্রুত চালান', 'Play faster')}</button>}
          <button type="button" onClick={() => setFollow((v) => !v)} className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ring-1 transition ${follow ? 'bg-primary-700 text-white ring-primary-700' : 'bg-white text-ink ring-border hover:bg-black/[.03]'}`} aria-pressed={follow}><Crosshair size={14} />{T('ট্রাক অনুসরণ', 'Follow truck')}</button>
        </span>
      </div>

      <div className="grid lg:grid-cols-5">
        <div className="relative lg:col-span-3">
          <MapFrame center={idx.path[0]} zoom={9} height={380} label={T('ট্রাকের সরাসরি অবস্থান', 'The truck’s live position')}
            overlay={<MapLegend items={[['pickup', T('তোলা', 'Pick-up')], ['drop', T('নামানো', 'Drop')], ['done', T('পার হওয়া পথ', 'Road covered')], ['route', T('বাকি পথ', 'Road left')]]} />}>
            {!follow && <FitRoute path={idx.path} />}
            <Follow at={st.point} on={follow} />
            <RouteLine path={st.km > 0 ? [pointAt(idx, st.km), ...idx.path.filter((_, i) => idx.cum[i] > st.km)] : idx.path} label={st.mode === 'none' || st.arrived ? null : `${f.n(st.kmLeft, 1)} km ${T('বাকি', 'left')}`} />
            {done.length > 1 && <Polyline positions={done} pathOptions={{ color: '#15803d', weight: 7, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }} />}
            {st.trail?.slice(-60).map((p, i, a) => <CircleMarker key={i} center={p} radius={2} pathOptions={{ stroke: false, fillColor: '#ea580c', fillOpacity: 0.15 + (0.5 * i) / a.length }} />)}
            <PinMarker at={idx.path[0]} kind="pickup" label={T('তোলা', 'Pick-up')} />
            <PinMarker at={idx.path.at(-1)} kind="drop" label={T('নামানো', 'Drop')} />
            {st.point && st.accuracyM > 0 && <Circle center={st.point} radius={st.accuracyM} pathOptions={{ color: tone, weight: 1, fillColor: tone, fillOpacity: 0.12 }} />}
            {st.point && <GlideMarker to={st.point} heading={heading} tone={tone} label={`${f.n(st.speedKmh ?? 0, 0)} km/h · ${f.n(st.kmLeft, 1)} km ${T('বাকি', 'left')}`} />}
          </MapFrame>
        </div>

        <div className="space-y-3 p-3 lg:col-span-2">
          <div className="rounded-xl bg-gradient-to-br from-primary-800 to-primary-900 p-3 text-white">
            <p className="text-[12px] font-semibold text-white/70">{st.arrived ? T('পৌঁছে গেছে', 'Arrived') : T('আনুমানিক পৌঁছানো', 'Estimated arrival')}</p>
            <p className="font-display text-[30px] font-bold leading-tight tabular">{st.mode === 'none' ? '—' : st.arrived ? <CheckCircle2 className="inline" size={28} /> : clock(st.eta)}</p>
            {st.mode !== 'none' && !st.arrived && <p className="text-[12.5px] text-white/75">{T('সম্ভাব্য', 'Likely')} {clock(st.etaRange[0])}–{clock(st.etaRange[1])}</p>}
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${st.share * 100}%` }} /></div>
            <p className="mt-1 flex justify-between text-[12px] tabular text-white/75"><span>{f.n(st.km, 1)} km</span><span>{f.pct(st.share)}</span><span>{f.n(idx.total, 1)} km</span></p>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><Gauge size={13} />{T('গতি', 'Speed')}</dt><dd className="text-[17px] font-bold tabular">{st.speedKmh == null ? '—' : f.n(st.speedKmh)}<span className="text-[11px] font-normal text-muted"> km/h</span></dd></div>
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><RouteIcon size={13} />{T('বাকি', 'Left')}</dt><dd className="text-[17px] font-bold tabular">{f.n(st.kmLeft, 1)}<span className="text-[11px] font-normal text-muted"> km</span></dd></div>
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><Clock3 size={13} />{T('সময়', 'Time')}</dt><dd className="text-[17px] font-bold tabular">{st.mode === 'none' ? '—' : f.n(st.etaHours, 1)}<span className="text-[11px] font-normal text-muted"> {T('ঘ', 'h')}</span></dd></div>
          </dl>
          {st.offRoute && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-[13px] text-amber-900 ring-1 ring-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{T('ট্রাক পরিকল্পিত পথ থেকে ১ কিমির বেশি দূরে। ঘুরপথ বা অন্য রাস্তা হতে পারে — চালককে ফোন করে জেনে নিন।', 'The truck is more than 1 km off the planned route. It may be a detour — call the driver to check.')}</p>}
          {st.stopped && !st.arrived && <p className="flex items-start gap-2 rounded-lg bg-sky-50 p-2 text-[13px] text-sky-900 ring-1 ring-sky-200"><PauseCircle size={16} className="mt-0.5 shrink-0" />{T(`${f.n(st.stoppedMin)} মিনিট থেমে আছে (যানজট, ফেরি বা বিরতি হতে পারে)।`, `Stopped for ${f.n(st.stoppedMin)} min (traffic, a ferry or a break).`)}</p>}
          {st.mode === 'lost' && <p className="flex items-start gap-2 rounded-lg bg-red-50 p-2 text-[13px] text-red-800 ring-1 ring-red-200"><SignalLow size={16} className="mt-0.5 shrink-0" />{T('চালকের ফোন থেকে ১০ মিনিটের বেশি অবস্থান আসেনি। নেটওয়ার্ক না থাকতে পারে; শেষ জানা জায়গা দেখানো হচ্ছে।', 'No position from the driver’s phone for over 10 minutes. There may be no network; the last known place is shown.')}</p>}
          {st.arrived && <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-2 text-[13px] text-emerald-900 ring-1 ring-emerald-200"><Flag size={16} className="mt-0.5 shrink-0" />{T('ট্রাক পৌঁছেছে। মাল দেখে তবেই ডেলিভারি কোড বলুন।', 'The truck has arrived. Check the crop, then give the delivery code.')}</p>}
          {st.events?.length > 0 && (
            <ol className="max-h-36 space-y-1 overflow-y-auto pr-1 text-[12.5px]">
              {[...st.events].reverse().map((e, i) => (
                <li key={i} className="flex items-center gap-2"><span className={`size-1.5 shrink-0 rounded-full ${e.kind === 'off_route' ? 'bg-amber-500' : e.kind === 'arrived' ? 'bg-emerald-600' : 'bg-primary-600'}`} /><span className="tabular text-muted">{clock(e.at)}</span><span>{Lw(EVENT_WORD[e.kind] ?? { bn: e.kind, en: e.kind })}</span></li>
              ))}
            </ol>
          )}
          <p className="text-[11.5px] leading-4 text-muted">
            {simulated
              ? T('নমুনা চালকের যাত্রা সিমুলেশন: আসল জিপিএস নয়।', 'A sample driver’s drive is simulated: not real GPS.')
              : T('অবস্থান যায় শুধু ট্রিপ চলার সময়, চালক চালু করলে। এই সংস্করণে একই ব্রাউজারের ট্যাবের মধ্যে চলে; দুই ফোনের মধ্যে চালাতে সার্ভার পথ লাগবে, যা এখনো নেই।', 'Location is shared only during the trip, when the driver turns it on. In this build it travels between tabs of one browser; between two phones it needs a server route, not built yet.')}
            {' '}{T('পৌঁছানোর সময়: বাকি কিমি ÷ ট্রাকের নিজের গতি ও গড় ১৯ কিমি/ঘণ্টার মিশ্রণ (বিশ্বব্যাংক ২০২০), ±২৫%।', 'Arrival: km left ÷ a blend of the truck’s own speed and the 19 km/h average (World Bank 2020), ±25%.')}
            {graph ? '' : T(' সড়ক মানচিত্র না পাওয়ায় সোজা পথ ধরা হয়েছে।', ' The road map did not load, so a straight line is used.')}
          </p>
          <p className="sr-only" aria-live="polite">{st.arrived ? T('ট্রাক পৌঁছেছে', 'The truck has arrived') : st.mode === 'lost' ? T('সংকেত নেই', 'Signal lost') : ''}</p>
        </div>
      </div>
    </div>
  );
}
