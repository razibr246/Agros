// Live tracking of a booked truck on its road route: the truck glides to each new fix, the road behind it turns green,
// a ring shows the GPS accuracy, and the panel gives the signal's age, speed, km left, the arrival time with its range,
// and alerts (stopped, off the route, signal lost). Rules and numbers: engine/truckTracking.js (pure, tested).
//
// Before loading, it shows the truck coming to the pickup; after, the way to the drop. The driver also gets the next turn
// (engine/tripRoute.js). The map is 3D (TripMap.jsx) with the flat one as a fallback.
//
// Where the fixes come from:
//   - a real driver's phone, when the driver turns on "Share live location" in the driver app (supply/trackBus.js);
//     labelled GPS, and OWN (the driver's own phone);
//   - for the sample drivers, a simulated drive (truckTracking.simulatedPings), labelled Simulated and DEMO. It can be
//     played faster for a demo; the page then says how much faster.
import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Polyline, CircleMarker, Circle, Marker, Tooltip, useMap } from 'react-leaflet';
import { Radio, MapPin, Gauge, Route as RouteIcon, Clock3, AlertTriangle, PauseCircle, SignalLow, Crosshair, FastForward, Flag, CheckCircle2, CornerUpLeft, CornerUpRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Undo2, Truck, PackageCheck } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import MapFrame from '../map/MapFrame';
import { PinMarker, RouteLine, MapLegend } from './truckMapKit';
import { useFmt } from '../../supply/useFmt';
import { readFixes, subscribeFixes } from '../../supply/trackBus';
import { TRUCK_KMH } from '../../engine/exchange';
import { nextTurn, TURN_WORD } from '../../engine/tripRoute';
import { wayBetween, loadRoadGraph } from '../../supply/tripRoads';
import TripMap from './TripMap';
import OnTheWay, { useOnTheWay, RoadPlate } from './OnTheWay';
import { roadNow } from '../../engine/onTheWay';
import { emptyTrack, addPing, addPings, trackStatus, simulatedPings, simulatedKm, pointAt, approachSpeedup } from '../../engine/truckTracking';

export { loadRoadGraph };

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

const TURN_ICON = { left: CornerUpLeft, right: CornerUpRight, sharp_left: CornerUpLeft, sharp_right: CornerUpRight, slight_left: ArrowUpLeft, slight_right: ArrowUpRight, back: Undo2, straight: ArrowUp, arrive: Flag };

/** The road from a to b as the map draws it; a straight line, said so, where the road map has none. */
export function useRoadTrip(from, to, places) {
  const [trip, setTrip] = useState(null);
  const key = from && to ? [...from, ...to].map((x) => x.toFixed(4)).join() : '';
  useEffect(() => {
    if (!key) { setTrip(null); return undefined; }
    let gone = false;
    wayBetween(from, to).catch(() => null).then((w) => { if (!gone) setTrip(w && { ...w, ...places }); });
    return () => { gone = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return trip;
}

// b: the booking, from paid to on_road; sample: the driver is a sample (simulated drive); who: whose screen this is.
export default function LiveTrack({ b, sample, who = 'customer', driverLoc }) {
  const leg = b.state === 'paid' && driverLoc ? 'approach' : 'trip';
  const trip = useRoadTrip(leg === 'approach' ? driverLoc : b.from.loc, leg === 'approach' ? b.from.loc : b.to.loc, leg === 'approach' ? { pickup: b.from.loc } : { pickup: b.from.loc, drop: b.to.loc });
  const leftAt = b.log?.find((x) => x.to === (leg === 'approach' ? 'paid' : 'on_road'))?.at ?? (b.state === 'on_road' ? b.log?.at(-1)?.at : null);
  const [tick, setTick] = useState(Date.now());
  const trackRef = useRef(emptyTrack());
  const lastSim = useRef(null);
  const [, bump] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(t); }, []);
  // Real GPS fixes win: once the driver's phone sends one, the simulation stops and the track starts again from GPS.
  const [gps, setGps] = useState(() => readFixes(b.id).length > 0);
  const simulated = sample && !gps;
  // the simulated drive's own clock: real time, or played faster for a demo. The way to the pickup is always played
  // faster (the page says how much), so a demo does not wait an hour for the sample truck.
  const [speedup, setSpeedup] = useState(null);
  const x0 = leg === 'approach' && trip ? approachSpeedup(trip.km) : 1, clockOf = speedup?.leg === leg ? speedup : { x: x0, real: Date.parse(leftAt), sim: Date.parse(leftAt) };
  const simAt = (real) => (simulated && leftAt ? clockOf.sim + (real - clockOf.real) * clockOf.x : real), simNow = simAt(tick);
  useEffect(() => { trackRef.current = emptyTrack(); lastSim.current = null; bump((n) => n + 1); }, [trip, b.id, simulated]);
  const idx = trip;
  useEffect(() => {
    if (!idx) return undefined;
    if (!simulated) { trackRef.current = addPings(trackRef.current, idxOf(idx), readFixes(b.id)); bump((n) => n + 1); }
    return subscribeFixes(b.id, (fix) => {
      if (simulated) { setGps(true); return; }
      const r = addPing(trackRef.current, idxOf(idx), fix);
      if (r.ok) { trackRef.current = r.track; bump((n) => n + 1); }
    });
  }, [idx, simulated, b.id]);
  useEffect(() => {
    if (!idx || !simulated || !leftAt) return;
    const to = new Date(simNow).toISOString();
    const from = lastSim.current ? new Date(Date.parse(lastSim.current) + 1).toISOString() : leftAt;
    if (Date.parse(to) <= Date.parse(from)) return;
    const pings = simulatedPings(idxOf(idx), { seed: b.id, leftAt, from, to, everyS: 20 });
    if (pings.length) { trackRef.current = addPings(trackRef.current, idxOf(idx), pings); lastSim.current = pings.at(-1).at; bump((n) => n + 1); }
  }, [idx, simulated, leftAt, Math.floor(simNow / 20000)]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!idx) return <Loading />;
  const st = trackStatus(trackRef.current, idxOf(idx), new Date(simNow).toISOString());
  // where the truck is this very moment, for the moving picture
  const drive = () => {
    if (leftAt == null) return { km: 0, empty: b.state !== 'loaded' };
    if (simulated) return { km: simulatedKm(idxOf(idx), b.id, (simAt(Date.now()) - Date.parse(leftAt)) / 3600e3), fast: clockOf.x > 1, empty: leg === 'approach' };
    return { ...ahead(st, trackRef.current), empty: leg === 'approach' };
  };
  const setX = (x) => setSpeedup({ leg, x, real: tick, sim: simNow });
  return <TripView trip={trip} st={st} pings={trackRef.current.pings} drive={drive} who={who} leg={leg} standing={leftAt == null ? b.state : null} crop={b.crop} simulated={simulated} fast={simulated && leftAt ? clockOf.x : 0} onFast={leg === 'trip' ? setX : null}
    toReal={(iso) => (simulated && leftAt ? clockOf.real + (Date.parse(iso) - clockOf.sim) / clockOf.x : Date.parse(iso))} />;
}
/** A booking has a live map from payment to delivery; one booked ahead gets it an hour before its pickup. */
export const showsLive = (b) => ['paid', 'at_pickup', 'loaded', 'on_road'].includes(b.state) && !(b.state === 'paid' && b.pickupAt && Date.parse(b.pickupAt) - Date.now() > 3600e3);
const idxOf = (t) => ({ path: t.path, cum: t.cum, total: t.km });
/** Between two GPS fixes the truck is moved on at its own speed, for 12 seconds at most; the page shows the fix's age. */
export function ahead(st, track, now = Date.now()) {
  if (!track.pings.length) return { km: 0 }; const age = (now - Date.parse(track.pings.at(-1).at)) / 1000, on = !st.stopped && !st.arrived && !st.offRoute ? Math.max(0, Math.min(12, age)) : 0;
  return { km: st.km + ((st.speedKmh ?? 0) * on) / 3600, point: st.offRoute ? st.point : null };
}
const Loading = () => { const { T } = useStore(); return <div className="h-[420px] animate-pulse rounded-xl bg-black/[.04]" aria-label={T('পথ আসছে', 'Loading the route')} />; };

// What both a simulated and a real trip show: the map, the arrival, the next turn for the driver, and the alerts.
export function TripView({ trip, st, pings = [], drive, who, leg, standing = null, crop, simulated = false, fast = 0, onFast, toReal = (iso) => Date.parse(iso), person = null, real = false }) {
  const { T, L: Lw } = useStore();
  const f = useFmt(), idx = idxOf(trip), [follow, setFollow] = useState(true);
  const way = useOnTheWay(trip, st.km), roadNo = st.mode === 'none' ? null : roadNow(trip, st.km);
  const coming = leg === 'approach', goalName = coming ? T('তোলা', 'Pick-up') : T('নামানো', 'Drop'), min = Math.max(1, Math.round((toReal(st.eta ?? 0) - Date.now()) / 60000));
  const done = st.km > 0 ? [...idx.path.filter((_, i) => idx.cum[i] <= st.km), pointAt(idx, st.km)] : [];
  const prevKm = pings.at(-4)?.km ?? 0;
  const heading = bearing(pointAt(idx, prevKm), pointAt(idx, Math.min(idx.total, st.km + 0.05)));
  const clock = (iso) => new Date(toReal(iso)).toLocaleTimeString(f.lang === 'bn' ? 'bn-BD' : 'en-GB', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dhaka' });
  const age = st.ageS == null ? null : st.ageS / Math.max(1, fast); // in a demo played faster, the age is in real seconds
  const ageWord = age == null ? '' : age < 2 ? T('এইমাত্র', 'just now') : age < 60 ? T(`${f.n(age)} সেকেন্ড আগে`, `${f.n(age)} s ago`) : T(`${f.n(age / 60)} মিনিট আগে`, `${f.n(age / 60)} min ago`);
  const minutesLeft = Math.max(1, Math.round((st.etaHours ?? 0) * 60)), range = st.etaRange?.map(clock);
  const PILL = st.arrived && standing == null ? { cls: 'bg-emerald-100 text-emerald-800', icon: CheckCircle2, word: T('পৌঁছে গেছে', 'Arrived') } : standing ? { cls: 'bg-sky-100 text-sky-900', icon: MapPin, word: T('ট্রাক তোলার জায়গায়', 'The truck is at the pickup') } : {
    none: { cls: 'bg-black/[.06] text-muted', icon: Radio, word: simulated ? T('সিমুলেশন শুরু হচ্ছে…', 'Starting the simulation…') : T('চালকের ফোনের অবস্থানের অপেক্ষায়', 'Waiting for the driver’s phone') },
    live: { cls: 'bg-emerald-100 text-emerald-800', icon: Radio, word: T(`সরাসরি · ${ageWord}`, `Live · ${ageWord}`) },
    stale: { cls: 'bg-amber-100 text-amber-900', icon: SignalLow, word: T(`সংকেত দুর্বল · ${ageWord}`, `Weak signal · ${ageWord}`) },
    lost: { cls: 'bg-red-100 text-red-800', icon: SignalLow, word: T(`সংকেত নেই · শেষ ${ageWord}`, `Signal lost · last ${ageWord}`) },
  }[st.mode];
  const tone = st.mode === 'live' ? '#ea580c' : st.mode === 'stale' ? '#d97706' : '#6b7280';
  const turnNext = nextTurn(trip, st.km), TurnIcon = TURN_ICON[turnNext.kind] ?? ArrowUp;
  const dist = (km) => (km < 1 ? T(`${f.n(Math.max(10, Math.round(km * 100) * 10))} মিটার`, `${f.n(Math.max(10, Math.round(km * 100) * 10))} m`) : `${f.n(km, 1)} km`);
  const head = standing ? { icon: PackageCheck, big: T('ট্রাক তোলার জায়গায়', 'The truck is at the pickup'), small: who === 'driver' ? T('গ্রাহকের পিন নিয়ে মাল তুলুন', 'Take the customer’s PIN, then load') : T('নম্বর প্লেট মিলিয়ে তবেই পিন বলুন', 'Match the number plate, then give the PIN') }
    : st.arrived ? { icon: Flag, big: T('ট্রাক পৌঁছে গেছে', 'The truck has arrived'), small: coming ? T('তোলার জায়গায়', 'At the pickup') : T('মাল দেখে তবেই ডেলিভারি কোড বলুন', 'Check the crop, then give the delivery code') }
    : st.mode === 'none' && simulated ? { icon: Truck, big: T('ট্রাক রওনা দিচ্ছে', 'The truck is setting off'), small: T('সিমুলেশন শুরু হচ্ছে', 'The simulation is starting') }
    : st.mode === 'none' ? { icon: Radio, big: T('চালকের ফোনের অপেক্ষায়', 'Waiting for the driver’s phone'), small: T('অবস্থান চালু হলেই ট্রাক এখানে চলবে', 'The truck moves here as soon as sharing is on') }
    : who === 'driver' ? { icon: TurnIcon, big: turnNext.kind === 'arrive' ? T(`${dist(turnNext.inKm)} পরে ${goalName}`, `${goalName} in ${dist(turnNext.inKm)}`) : turnNext.kind === 'straight' && turnNext.ref ? T(`${dist(turnNext.inKm)} পরে ${turnNext.ref} সড়ক`, `Join the ${turnNext.ref} in ${dist(turnNext.inKm)}`) : T(`${dist(turnNext.inKm)} পরে ${Lw(TURN_WORD[turnNext.kind])}`, `${Lw(TURN_WORD[turnNext.kind])} in ${dist(turnNext.inKm)}`), small: [turnNext.ref && turnNext.kind !== 'straight' && T(`${turnNext.ref} সড়কে`, `onto ${turnNext.ref}`), T(`বাকি ${f.n(st.kmLeft, 1)} km · পৌঁছাবেন ${clock(st.eta)}`, `${f.n(st.kmLeft, 1)} km left · arrive ${clock(st.eta)}`)].filter(Boolean).join(' · ') }
    : { icon: Truck, big: coming ? T(`ট্রাক আসছে · ${f.n(min)} মিনিট`, `Your truck is coming · ${f.n(min)} min`) : T(`পথে আছে · পৌঁছাবে ${clock(st.eta)}`, `On the way · arrives ${clock(st.eta)}`), small: T(`আর ${f.n(st.kmLeft, 1)} km`, `${f.n(st.kmLeft, 1)} km to go`) };
  const words = { pickup: T('তোলা', 'Pick-up'), drop: T('নামানো', 'Drop'), person: who === 'driver' ? T('গ্রাহক এখানে', 'The customer') : T('আপনি', 'You') };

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
          {simulated && !onFast && fast > 1 && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[12px] font-bold text-amber-900">{T(`ডেমো: ${f.n(fast)}× দ্রুত`, `Demo: ${f.n(fast)}× faster`)}</span>}
          {simulated && onFast && fast > 0 && !st.arrived && <button type="button" onClick={() => onFast(fast > 1 ? 1 : 60)} className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold ring-1 transition ${fast > 1 ? 'bg-amber-500 text-white ring-amber-500' : 'bg-white text-ink ring-border hover:bg-black/[.03]'}`} aria-pressed={fast > 1}><FastForward size={14} />{fast > 1 ? T('৬০× দ্রুত (ডেমো)', '60× faster (demo)') : T('দ্রুত চালান', 'Play faster')}</button>}
        </span>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="relative">
          <TripMap trip={trip} crop={crop} drive={drive} person={person} words={words} stops={way} fallback={<MapFrame center={idx.path[0]} zoom={9} height={460} label={T('ট্রাকের সরাসরি অবস্থান', 'The truck’s live position')}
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
          </MapFrame>}>
            <div className="ex3d-glass flex max-w-[430px] items-center gap-3 rounded-2xl p-3" aria-live="polite"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#ffc65c] text-[#2a1602]"><head.icon size={26} /></span><span className="min-w-0"><span className="block text-[18px] font-bold leading-snug">{head.big}</span><span className="block text-[13.5px] opacity-85">{head.small}</span></span>{roadNo && <span className="ml-auto"><RoadPlate no={roadNo} /></span>}</div>
          </TripMap>
        </div>

        <div className="min-w-0 space-y-3 p-3">
          <div className="rounded-xl bg-gradient-to-br from-primary-800 to-primary-900 p-3 text-white">
            <p className="text-[12px] font-semibold text-white/70">{st.arrived ? T('পৌঁছে গেছে', 'Arrived') : T('আনুমানিক পৌঁছানো', 'Estimated arrival')}</p>
            <p className="font-display text-[30px] font-bold leading-tight tabular">{st.mode === 'none' ? '—' : st.arrived ? <CheckCircle2 className="inline" size={28} /> : clock(st.eta)}</p>
            {st.mode !== 'none' && !st.arrived && <p className="text-[12.5px] text-white/75">{range[0] === range[1] ? T('এক মিনিটের মধ্যে', 'Within a minute') : `${T('সম্ভাব্য', 'Likely')} ${range[0]}–${range[1]}`}</p>}
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-emerald-300 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${st.share * 100}%` }} /></div>
            <p className="mt-1 flex justify-between text-[12px] tabular text-white/75"><span>{f.n(st.km, 1)} km</span><span>{f.pct(st.share)}</span><span>{f.n(idx.total, 1)} km</span></p>
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><Gauge size={13} />{T('গতি', 'Speed')}</dt><dd className="text-[17px] font-bold tabular">{st.speedKmh == null ? '—' : f.n(st.speedKmh)}<span className="text-[11px] font-normal text-muted"> km/h</span></dd></div>
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><RouteIcon size={13} />{T('বাকি', 'Left')}</dt><dd className="text-[17px] font-bold tabular">{f.n(st.kmLeft, 1)}<span className="text-[11px] font-normal text-muted"> km</span></dd></div>
            <div className="rounded-lg bg-black/[.03] p-2"><dt className="flex items-center justify-center gap-1 text-[11.5px] text-muted"><Clock3 size={13} />{T('সময়', 'Time')}</dt><dd className="text-[17px] font-bold tabular">{st.mode === 'none' ? '—' : st.arrived ? f.n(0) : minutesLeft < 60 ? f.n(minutesLeft) : f.n(st.etaHours, 1)}<span className="text-[11px] font-normal text-muted"> {minutesLeft < 60 ? T('মিনিট', 'min') : T('ঘ', 'h')}</span></dd></div>
          </dl>
          {!st.arrived && <OnTheWay list={way} km={st.km} />}
          {st.offRoute && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2 text-[13px] text-amber-900 ring-1 ring-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" />{T('ট্রাক পরিকল্পিত পথ থেকে ১ কিমির বেশি দূরে। ঘুরপথ বা অন্য রাস্তা হতে পারে — চালককে ফোন করে জেনে নিন।', 'The truck is more than 1 km off the planned route. It may be a detour — call the driver to check.')}</p>}
          {st.stopped && !st.arrived && <p className="flex items-start gap-2 rounded-lg bg-sky-50 p-2 text-[13px] text-sky-900 ring-1 ring-sky-200"><PauseCircle size={16} className="mt-0.5 shrink-0" />{T(`${f.n(st.stoppedMin)} মিনিট থেমে আছে (যানজট, ফেরি বা বিরতি হতে পারে)।`, `Stopped for ${f.n(st.stoppedMin)} min (traffic, a ferry or a break).`)}</p>}
          {st.mode === 'lost' && !st.arrived && <p className="flex items-start gap-2 rounded-lg bg-red-50 p-2 text-[13px] text-red-800 ring-1 ring-red-200"><SignalLow size={16} className="mt-0.5 shrink-0" />{T('চালকের ফোন থেকে ১০ মিনিটের বেশি অবস্থান আসেনি। নেটওয়ার্ক না থাকতে পারে; শেষ জানা জায়গা দেখানো হচ্ছে।', 'No position from the driver’s phone for over 10 minutes. There may be no network; the last known place is shown.')}</p>}
          {st.arrived && !coming && who === 'customer' && <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-2 text-[13px] text-emerald-900 ring-1 ring-emerald-200"><Flag size={16} className="mt-0.5 shrink-0" />{T('ট্রাক পৌঁছেছে। মাল দেখে তবেই ডেলিভারি কোড বলুন।', 'The truck has arrived. Check the crop, then give the delivery code.')}</p>}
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
              : real ? T('অবস্থান যায় শুধু এই ট্রিপের দুজনের মধ্যে, নিজে চালু করলে। ট্রিপ শেষ হলে বা ২৪ ঘণ্টা পরে মুছে যায়। দুই অবস্থানের মাঝের চলা অনুমান।', 'Positions go only between the two people on this trip, once each turns it on, and are deleted when it ends or after 24 hours. Movement between two positions is an estimate.')
              : T('ডেমো বুকিং: অবস্থান একই ব্রাউজারের ট্যাবের মধ্যে চলে। দুই ফোনে সরাসরি ম্যাপ চলে যাচাই করা অ্যাকাউন্টের ট্রিপে।', 'Demo booking: positions travel between tabs of one browser. The live map between two phones runs on trips between checked accounts.')}
            {' '}{T('পৌঁছানোর সময়: বাকি কিমি ÷ ট্রাকের নিজের গতি ও গড় ১৯ কিমি/ঘণ্টার মিশ্রণ (বিশ্বব্যাংক ২০২০), ±২৫%।', 'Arrival: km left ÷ a blend of the truck’s own speed and the 19 km/h average (World Bank 2020), ±25%.')}
            {trip.onRoad ? T(' দেয়াল, ছাদ ও গাছ আঁকা; রাস্তা ও বাড়ির নকশা ওপেনস্ট্রিটম্যাপের।', ' Walls, roofs and trees are drawn; roads and house outlines are OpenStreetMap’s.') : T(' মানচিত্রে এই দুই জায়গার মধ্যে রাস্তা পাওয়া যায়নি, তাই সোজা রেখা।', ' No road was found on the map between the two places, so a straight line is used.')}
          </p>
          <p className="sr-only" aria-live="polite">{st.arrived ? T('ট্রাক পৌঁছেছে', 'The truck has arrived') : st.mode === 'lost' && !st.arrived ? T('সংকেত নেই', 'Signal lost') : ''}</p>
        </div>
      </div>
    </div>
  );
}
