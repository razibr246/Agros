// Book a truck the way a ride app works, for a farmer or a buyer: pick up and drop, the crop and its weight -> the road
// distance and a fare range from the cited truck rate -> nearby checked drivers -> book at the fare or offer your own
// -> a driver accepts or names a price -> pay (held in escrow, demo) -> the truck comes, loads, drives -> the receiver
// reads the delivery code to the driver -> the money is released -> rate the trip.
// Rules: engine/truckBooking.js (fare on engine/exchange.js's rate, escrow on engine/payments.js). Distances come from the
// OSM main-road graph (roads_bd.json, loaded only here); without it, the straight line × 1.3 is used and said so.
import { useEffect, useMemo, useState } from 'react';
import { Polyline, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { Truck, MapPin, Navigation, Route as RouteIcon, Clock3, Star, KeyRound, ShieldCheck, Wallet, XCircle, CheckCircle2, Handshake, AlertTriangle, PackageCheck, ArrowRight, CarFront, Bike, CalendarClock, CloudRain, Sun, CloudSun, Share2, Siren, Undo2, Timer } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Tags, Note } from '../ui';
import MapFrame from '../map/MapFrame';
import WayLine from './WayLine';
import { PinMarker, VehicleMarker, ReachRing, MapLegend, hoursAt } from './truckMapKit';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { UNIONS } from '../../data/demo';
import { UPAZILAS, UPAZILA_IDS } from '../../data/upazilas';
import { STORE_CROPS } from '../../engine/himagar';
import { estimateFare, matchDrivers, LIVE, MAX_ROUNDS, VEHICLES, suggestVehicle, BOOK_AHEAD_DAYS, vehicleOf } from '../../engine/truckBooking';
import { pickupWeather, freshness, shareText, headingYourWay, rankForTrip, SOS_NUMBER } from '../../engine/tripPlus';
import { fetchForecast } from '../../engine/forecast';
import { TRUCK_KMH } from '../../engine/exchange';
import { routeBetween, haversineKm } from '../../engine/exchange';
import { RAILS, railAllows } from '../../engine/payments';
import LiveTrack, { loadRoadGraph, showsLive } from './LiveTrack';
import TripTalk from './TripTalk';

const STEP_WORD = {
  requested: { bn: 'চালক খোঁজা হচ্ছে', en: 'Finding a driver' }, countered: { bn: 'চালক দাম বলেছেন', en: 'A driver named a price' },
  accepted: { bn: 'চালক রাজি — টাকা দিন', en: 'Driver agreed — pay' }, paid: { bn: 'টাকা এসক্রোতে, ট্রাক আসছে', en: 'Paid into escrow, truck coming' },
  at_pickup: { bn: 'ট্রাক পৌঁছেছে', en: 'Truck at the pickup' }, loaded: { bn: 'মাল তোলা হয়েছে', en: 'Loaded' }, on_road: { bn: 'পথে', en: 'On the road' },
  delivered: { bn: 'পৌঁছে গেছে', en: 'Delivered' }, cancelled: { bn: 'বাতিল', en: 'Cancelled' },
};
const TIMELINE = ['requested', 'accepted', 'paid', 'at_pickup', 'loaded', 'on_road', 'delivered'];

const loadGraph = loadRoadGraph;
// Crops a trip can carry: the cold-store list plus tomato, the one crop with a cited keeping time (exchange.js).
const TRIP_CROPS = { ...STORE_CROPS, tomato: { bn: 'টমেটো', en: 'Tomato' } };
const VEHICLE_ICON = { auto: Bike, pickup: CarFront, truck: Truck };
const WX = { dry: { icon: Sun, cls: 'bg-emerald-50 text-emerald-900 ring-emerald-200', bn: 'শুকনো দিন', en: 'Dry day' }, watch: { icon: CloudSun, cls: 'bg-amber-50 text-amber-900 ring-amber-200', bn: 'বৃষ্টির সম্ভাবনা — ত্রিপল রাখুন', en: 'Rain possible — keep a tarpaulin' }, wet: { icon: CloudRain, cls: 'bg-red-50 text-red-900 ring-red-200', bn: 'বৃষ্টি — ফসল ভিজতে পারে', en: 'Rain — the crop may get wet' }, unknown: { icon: CloudSun, cls: 'bg-black/[.03] text-muted ring-border', bn: 'পূর্বাভাস নেই', en: 'No forecast' } };
const localInput = (d) => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 60e3); return x.toISOString().slice(0, 16); };

// Keep the route in view when the places change (the map's own centre is only read once).
export function FitTo({ points }) {
  const map = useMap();
  const key = points.map((p) => p.join(',')).join(';');
  useEffect(() => {
    if (!points.length) return;
    try { if (points.length === 1) map.setView(points[0], 11); else map.fitBounds(points, { padding: [60, 60], maxZoom: 12 }); } catch { /* map gone */ }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function PlacePick({ label, value, onChange, icon: Icon }) {
  const { L } = useStore();
  const unions = UNIONS.filter((u) => u.upazila === value.upazila);
  return (
    <fieldset className="rounded-xl bg-white p-3 ring-1 ring-border">
      <legend className="flex items-center gap-1.5 px-1 text-[13px] font-bold text-primary-800"><Icon size={15} />{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Select value={value.upazila} onChange={(e) => onChange({ upazila: e.target.value, union: UNIONS.find((u) => u.upazila === e.target.value)?.id })}>{UPAZILA_IDS.map((id) => <option key={id} value={id}>{L(UPAZILAS[id].name)}</option>)}</Select>
        <Select value={value.union} onChange={(e) => onChange({ ...value, union: e.target.value })}>{unions.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select>
      </div>
    </fieldset>
  );
}

// A trip end's name in the page's language (the booking keeps the label it was made with).
export const placeLabel = (p, L) => { const u = UNIONS.find((x) => x.id === p?.union); return u && UPAZILAS[p.upazila] ? `${L(u)}, ${L(UPAZILAS[p.upazila].name)}` : p?.label ?? ''; };

const placeOf = (p, L) => { const u = UNIONS.find((x) => x.id === p.union); return { upazila: p.upazila, union: p.union, label: u ? `${L(u)}, ${L(UPAZILAS[p.upazila].name)}` : p.upazila, loc: u ? [u.lat, u.lon] : UPAZILAS[p.upazila].center }; };

// customer: { id, role: 'farmer'|'buyer', name }; start: { upazila, union }
export default function BookTruck({ customer, start }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const first = start?.union ? start : { upazila: start?.upazila ?? 'godagari', union: UNIONS.find((u) => u.upazila === (start?.upazila ?? 'godagari'))?.id };
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState({ upazila: 'dhamrai', union: UNIONS.find((u) => u.upazila === 'dhamrai')?.id });
  const [crop, setCrop] = useState('potato');
  const [kg, setKg] = useState('3000');
  const [shared, setShared] = useState(false);
  const [offer, setOffer] = useState('');
  const [vehicle, setVehicle] = useState('truck');
  const [picked, setPicked] = useState(false); // the person chose a vehicle; until then it follows the weight
  const [when, setWhen] = useState('now');
  const [at, setAt] = useState(() => { const d = new Date(Date.now() + 864e5); d.setHours(7, 0, 0, 0); return localInput(d); });
  const [days, setDays] = useState(null);
  const [graph, setGraph] = useState(null);
  const [graphFailed, setGraphFailed] = useState(false);
  const [now, setNow] = useState(() => new Date().toISOString());
  useEffect(() => { let gone = false; loadGraph().then((g) => !gone && setGraph(g), () => !gone && setGraphFailed(true)); return () => { gone = true; }; }, []);
  useEffect(() => { const t = setInterval(() => setNow(new Date().toISOString()), 1000); return () => clearInterval(t); }, []);

  const A = placeOf(from, L), B = placeOf(to, L);
  useEffect(() => { if (!picked && Number(kg) > 0) setVehicle(suggestVehicle(kg)); }, [kg, picked]);
  // The pickup place's 16-day forecast (Open-Meteo), for the rain check on the pickup day.
  useEffect(() => { let gone = false; setDays(null); fetchForecast(A.loc[0], A.loc[1]).then((fc) => !gone && setDays(fc.days), () => !gone && setDays([])); return () => { gone = true; }; }, [from.upazila]); // eslint-disable-line react-hooks/exhaustive-deps
  const same = from.union === to.union;
  const route = useMemo(() => {
    if (same) return null;
    const r = graph ? routeBetween(graph, A.loc, B.loc) : null;
    if (r) return { km: r.km, path: r.path, how: 'road' };
    return { km: Math.round(haversineKm(A.loc, B.loc) * 1.3 * 10) / 10, path: [A.loc, B.loc], how: 'line' };
  }, [graph, from.union, to.union]); // eslint-disable-line react-hooks/exhaustive-deps
  const rated = VEHICLES[vehicle].rated;
  const est = useMemo(() => { try { return route && Number(kg) > 0 ? estimateFare({ km: Math.max(1, route.km), kg: Number(kg) }) : null; } catch { return null; } }, [route, kg]);
  const pickupIso = when === 'later' ? new Date(at).toISOString() : null;
  const wx = useMemo(() => (days ? pickupWeather(days, when === 'later' ? at : null, localInput(new Date()).slice(0, 10)) : null), [days, when, at]);
  const fresh = useMemo(() => (route ? freshness({ crop, km: route.km }) : null), [route, crop]);
  const near = useMemo(() => rankForTrip(matchDrivers(sup.drivers.map((d) => ({ ...d, canOperate: sup.driverOk(d) })), { pickup: A.loc, kg: Number(kg) || 1, near: 80, vehicle }), to.upazila), [sup.drivers, from.union, kg, vehicle, to.upazila]); // eslint-disable-line react-hooks/exhaustive-deps
  const fare = est && rated ? (shared ? est.sharedFareBdt : est.fareBdt) : 0;
  const myBookings = sup.bookings.filter((b) => b.customer?.id === customer.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const live = myBookings.filter((b) => LIVE.has(b.state));
  const book = () => {
    const r = sup.book({ customer, from: A, to: B, crop, kg: Number(kg), km: Math.max(1, route.km), offerBdt: Number(offer) || fare || undefined, shared: rated && shared, vehicle, pickupAt: pickupIso, withPin: true });
    if (r.ok) setOffer('');
  };

  const onlineNear = near.filter((d) => d.online);
  const nearestEtaMin = onlineNear.length
    ? Math.max(1, Math.round(hoursAt(onlineNear[0].distKm * 1.3) * 60))
    : near.length
      ? Math.max(1, Math.round(hoursAt(near[0].distKm * 1.3) * 60))
      : null;
  const clockLabel = new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-[13px] text-emerald-950">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-200 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
            </span>
            {T('রিয়েল-টাইম', 'Live')}
          </span>
          <span className="font-semibold">
            {T(
              `${f.n(onlineNear.length)} জন চালক এখন অনলাইনে (৮০ কিমি)`,
              `${f.n(onlineNear.length)} drivers online nearby (80 km)`,
            )}
          </span>
          {nearestEtaMin != null && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-bold text-primary-900 ring-1 ring-emerald-200">
              <Clock3 size={13} className="text-emerald-700" />
              {T(`নিকটতম ~${f.n(nearestEtaMin)} মিনিট`, `Nearest ETA ~${f.n(nearestEtaMin)} min`)}
            </span>
          )}
        </div>
        <span className="font-mono text-[12px] font-bold text-emerald-900 tabular">{clockLabel}</span>
      </div>
      <Card className="overflow-hidden">
        <div className="grid lg:grid-cols-5">
          <div className="space-y-3 p-4 sm:p-5 lg:col-span-2">
            <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[18px] font-bold"><Truck size={20} className="text-amber-600" />{T('ট্রাক ডাকুন', 'Book a truck')}</h3><Tags list={['RULE', 'DEMO']} /></div>
            <PlacePick label={T('কোথা থেকে', 'Pick up')} icon={MapPin} value={from} onChange={setFrom} />
            <PlacePick label={T('কোথায়', 'Drop')} icon={Navigation} value={to} onChange={setTo} />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[13px] font-semibold">{T('ফসল', 'Crop')}<Select value={crop} onChange={(e) => setCrop(e.target.value)}>{Object.entries(TRIP_CROPS).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</Select></label>
              <label className="text-[13px] font-semibold">{T('ওজন (কেজি)', 'Weight (kg)')}<Input type="number" min="50" step="50" value={kg} onChange={(e) => setKg(e.target.value)} /></label>
            </div>
            <div role="radiogroup" aria-label={T('গাড়ি', 'Vehicle')} className="grid grid-cols-3 gap-2">
              {Object.entries(VEHICLES).map(([k, v]) => { const Icon = VEHICLE_ICON[k]; const on = vehicle === k; return (
                <button key={k} type="button" role="radio" aria-checked={on} onClick={() => { setVehicle(k); setPicked(true); }}
                  className={`group relative flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-center ring-1 transition-all duration-300 motion-reduce:transition-none ${on ? 'bg-amber-50 ring-2 ring-amber-500 shadow-md -translate-y-0.5' : 'bg-white ring-border hover:ring-amber-300'}`}>
                  <Icon size={24} className={`transition-transform duration-500 motion-reduce:transition-none ${on ? 'translate-x-1 text-amber-600' : 'text-muted group-hover:translate-x-0.5'}`} />
                  <span className="text-[13px] font-bold leading-tight">{L(v)}</span>
                  <span className="text-[11px] text-muted">{T(`~${f.n(v.upToKg)} কেজি পর্যন্ত`, `up to ~${f.n(v.upToKg)} kg`)}</span>
                  {suggestVehicle(kg) === k && <span className="absolute -top-2 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[9.5px] font-bold text-white">{T('মানানসই', 'Fits')}</span>}
                </button>); })}
            </div>
            {!rated && <p className="rounded-lg bg-sky-50 px-2.5 py-1.5 text-[12.5px] text-sky-900 ring-1 ring-sky-100">{T('এই গাড়ির কোনো উদ্ধৃত ভাড়ার হার আমাদের কাছে নেই, তাই অ্যাপ ভাড়া বলে না: আপনি দাম বলুন, চালক রাজি হবেন বা পাল্টা দাম বলবেন।', 'We have no cited fare rate for this vehicle, so the app names no fare: you name a price, and the driver takes it or names another.')}</p>}
            <div className="rounded-xl bg-white p-2.5 ring-1 ring-border">
              <div className="flex gap-1.5">{[['now', T('এখনই', 'Now')], ['later', T('পরে (সময় ঠিক করুন)', 'Later (set a time)')]].map(([k, lab]) => <button key={k} type="button" onClick={() => setWhen(k)} className={`flex-1 rounded-lg px-2 py-1.5 text-[13px] font-bold transition ${when === k ? 'bg-primary-800 text-white' : 'bg-black/[.04] text-ink hover:bg-black/[.07]'}`}>{k === 'later' && <CalendarClock size={13} className="mr-1 inline" />}{lab}</button>)}</div>
              {when === 'later' && <Input className="mt-2" type="datetime-local" value={at} min={localInput(new Date())} max={localInput(new Date(Date.now() + BOOK_AHEAD_DAYS * 864e5))} onChange={(e) => setAt(e.target.value)} />}
              {wx && (() => { const w = WX[wx.level]; const Icon = w.icon; return (
                <div className={`mt-2 flex flex-wrap items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] ring-1 ${w.cls}`}>
                  <Icon size={15} /><span className="font-bold">{L(w)}</span>
                  {wx.pop != null && <span className="tabular">{T(`বৃষ্টির সম্ভাবনা ${f.n(wx.pop)}% · ${f.n(wx.rain, 1)} মিমি`, `${f.n(wx.pop)}% chance · ${f.n(wx.rain, 1)} mm`)}</span>}
                  {wx.level !== 'dry' && wx.driest && wx.driest.date !== wx.date && <button type="button" className="ml-auto rounded-full bg-white px-2 py-0.5 font-bold underline-offset-2 ring-1 ring-current/20 hover:underline" onClick={() => { setWhen('later'); setAt(`${wx.driest.date}T07:00`); }}>{T(`শুকনো দিন: ${new Date(wx.driest.date).toLocaleDateString('bn-BD', { weekday: 'short', day: 'numeric', month: 'short' })}`, `Driest: ${new Date(wx.driest.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`)}</button>}
                  <Tags list={['MODEL', 'RULE']} />
                </div>); })()}
              {days === null && <p className="mt-2 text-[12px] text-muted">{T('তোলার জায়গার পূর্বাভাস আসছে…', 'Loading the pickup place’s forecast…')}</p>}
            </div>
            {fresh?.known && (
              <div className="rounded-xl bg-white p-2.5 ring-1 ring-border">
                <p className="flex items-center gap-1.5 text-[12.5px] font-bold"><Timer size={14} className={fresh.ok ? 'text-emerald-700' : 'text-red-700'} />{T('তাজা থাকার ঘড়ি', 'Freshness clock')}<span className="ml-auto"><Tags list={['RECORD', 'RULE']} /></span></p>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/[.06]"><div className={`h-full rounded-full transition-all duration-700 motion-reduce:transition-none ${fresh.ok ? 'bg-emerald-500' : 'bg-red-500'}`} style={{ width: `${Math.min(100, (fresh.share ?? 1) * 100)}%` }} /></div>
                <p className="mt-1 text-[12px] text-muted">{T(`পথে ~${f.n(fresh.driveHours, 1)} ঘণ্টা, ফসল ভালো থাকে ~${f.n(fresh.leftHours)} ঘণ্টা। নিয়ম: যাত্রা থাকার সময়ের অর্ধেকের বেশি নয়, যাতে পৌঁছে বিক্রির সময় থাকে।`, `~${f.n(fresh.driveHours, 1)} h on the road; the crop keeps ~${f.n(fresh.leftHours)} h. Rule: the trip may use at most half of that, so there is time to sell on arrival.`)}</p>
              </div>
            )}
            {rated && <label className="flex items-start gap-2 rounded-xl bg-primary-50/60 p-2.5 text-[13.5px] ring-1 ring-primary-100"><input type="checkbox" className="mt-1 h-4 w-4 accent-primary-700" checked={shared} onChange={(e) => setShared(e.target.checked)} /><span>{T('ট্রাক ভাগ করব: শুধু আমার ওজনের ভাড়া (চালক একই পথে অন্যের মালও নিতে পারেন)', 'Share the truck: pay only for my weight (the driver may carry others’ crop the same way)')}</span></label>}
          </div>
          <div className="relative min-h-[300px] lg:col-span-3">
            <MapFrame center={[(A.loc[0] + B.loc[0]) / 2, (A.loc[1] + B.loc[1]) / 2]} zoom={same ? 11 : 7} height={420} basemap="map" label={T('পথ', 'Route')}
              overlay={<MapLegend items={[['pickup', T('তোলা', 'Pick-up')], ['drop', T('নামানো', 'Drop')], ['route', T('রাস্তার পথ', 'Road route')], ['truck', T('কাছের গাড়ি', 'Vehicles nearby')], ['ring', T('৮০ কিমির মধ্যে খোঁজা', 'Searched within 80 km')]]} />}>
              <FitTo points={[A.loc, ...(route ? [B.loc] : []), ...near.slice(0, 6).map((d) => d.loc)]} />
              <ReachRing at={A.loc} km={80} />
              {route && <WayLine from={A.loc} to={B.loc} path={route.path} how={route.how} label={`${f.n(route.km, 1)} km · ~${f.n(hoursAt(route.km), 1)} ${T('ঘণ্টা', 'h')}${route.how === 'road' ? '' : T(' (আনুমানিক)', ' (approx.)')}`} />}
              {near.slice(0, 8).map((d) => (
                <VehicleMarker key={d.id} at={d.loc} vehicle={vehicleOf(d)} live={!!d.online} chip={`${f.n(d.distKm, 1)} km · ${f.n(Math.max(1, Math.round(hoursAt(d.distKm * 1.3) * 60)))} ${T('মি', 'min')}`}>
                  <Tooltip direction="top">{L(d.name)} · {L(VEHICLES[vehicleOf(d)])} · {T('তোলার জায়গায় পৌঁছাতে প্রায়', 'about')} {f.n(Math.max(1, Math.round(hoursAt(d.distKm * 1.3) * 60)))} {T('মিনিট', 'min to the pick-up')}</Tooltip>
                </VehicleMarker>
              ))}
              <PinMarker at={A.loc} kind="pickup" label={`${T('তোলা', 'Pick-up')}: ${A.label}`} />
              {!same && <PinMarker at={B.loc} kind="drop" label={`${T('নামানো', 'Drop')}: ${B.label}`} />}
            </MapFrame>
          </div>
        </div>
        <div className="border-t border-border/70 bg-gradient-to-r from-amber-50/70 via-white to-white p-4 sm:p-5">
          {same ? <Note tone="gold">{T('তোলা ও নামানোর জায়গা আলাদা দিন।', 'Pick-up and drop need to be different places.')}</Note> : !est ? <p className="text-[14px] text-muted">{T('ওজন দিন।', 'Give the weight.')}</p> : (
            <div className="grid gap-4 lg:grid-cols-3">
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{rated ? T('আনুমানিক ভাড়া', 'Estimated fare') : T('ভাড়া', 'Fare')}</p>
                {rated ? <>
                  <p className="font-display text-[30px] font-bold leading-tight tabular text-ink">৳{f.n(fare)}</p>
                  <p className="text-[13px] text-muted">{T('সীমা', 'Range')} ৳{f.n(est.rangeBdt[0])}–{f.n(est.rangeBdt[1])} · {shared ? T('ওজনের ভাগ', 'your share by weight') : T(`${f.n(est.trucks)}টি পুরো ট্রাক`, `${f.n(est.trucks)} whole truck(s)`)}</p>
                </> : <p className="font-display text-[20px] font-bold leading-tight text-ink">{T('আপনি দাম বলুন', 'You name the price')}</p>}
                <p className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-muted"><span className="inline-flex items-center gap-1"><RouteIcon size={14} />{f.n(est.km, 1)} km {route.how === 'road' ? T('সড়কপথে', 'by road') : T('(সোজা দূরত্ব × ১.৩)', '(straight line × 1.3)')}</span><span className="inline-flex items-center gap-1"><Clock3 size={14} />~{f.n(est.hours, 1)} {T('ঘণ্টা', 'h')}</span></p>
                <p className="mt-1 text-[12px] text-muted">{T(`হার ৳${f.n(est.tkPerTonKm, 2)}/টন-কিমি (উদ্ধৃত হার, নিয়ম)। ${!graph && !graphFailed ? 'সড়ক মানচিত্র আসছে…' : ''}`, `Rate ৳${f.n(est.tkPerTonKm, 2)}/ton-km (cited rate, rule). ${!graph && !graphFailed ? 'Road map loading…' : ''}`)}</p>
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{T('কাছের যাচাই করা চালক', 'Checked drivers nearby')}</p>
                {Number(kg) > VEHICLES[vehicle].upToKg ? (
                  <div className="mt-1 text-[13.5px] text-amber-800">
                    <p>{T(`${f.n(kg)} কেজি ${VEHICLES[vehicle].bn}-এর সাধারণ ভারের (~${f.n(VEHICLES[vehicle].upToKg)} কেজি) বেশি।`, `${f.n(kg)} kg is more than ${vehicle === 'auto' ? 'an' : 'a'} ${VEHICLES[vehicle].en.toLowerCase()} usually carries (~${f.n(VEHICLES[vehicle].upToKg)} kg).`)}</p>
                    <button type="button" onClick={() => { setVehicle(suggestVehicle(kg)); }} className="mt-1 rounded-full bg-amber-100 px-2.5 py-1 text-[12.5px] font-bold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-200">{T(`${VEHICLES[suggestVehicle(kg)].bn} নিন`, `Use a ${VEHICLES[suggestVehicle(kg)].en.toLowerCase()}`)}</button>
                  </div>
                ) : !near.length ? <p className="mt-1 text-[13.5px] text-amber-800">{T('৮০ কিমির মধ্যে অনলাইনে কেউ নেই। তবু অনুরোধ রাখা যায়।', 'No one online within 80 km. You can still post the request.')}</p> : (
                  <ul className="mt-1 space-y-1">{near.slice(0, 3).map((d) => <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-[13px] ring-1 ring-border"><span className="flex min-w-0 items-center gap-1.5 truncate font-semibold">{L(d.name)}{headingYourWay(d, to.upazila) && <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10.5px] font-bold text-emerald-800"><Undo2 size={11} />{T('ফিরতি, আপনার দিকে', 'Returning your way')}</span>}</span><span className="shrink-0 tabular text-muted">{f.n(d.distKm, 1)} km · ~{f.n(d.etaMin)} {T('মিনিট', 'min')}{d.rating ? ` · ★${f.n(d.rating, 1)}` : ''}</span></li>)}</ul>
                )}
              </div>
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-muted">{rated ? T('আপনার প্রস্তাব (ইচ্ছা হলে)', 'Your offer (optional)') : T('আপনার দাম (৳)', 'Your price (৳)')}</p>
                <Input type="number" min="1" placeholder={rated ? f.n(fare) : '৳'} value={offer} onChange={(e) => setOffer(e.target.value)} />
                {rated && Number(offer) > 0 && Number(offer) < est.rangeBdt[0] && <p className="mt-1 text-[12.5px] text-amber-800">{T('সীমার নিচে: চালক পাল্টা দাম বলতে পারেন।', 'Below the range: a driver may name a higher price.')}</p>}
                <Button className="mt-2 w-full" onClick={book} disabled={!est || (!graph && !graphFailed) || (!rated && !(Number(offer) > 0))} loading={!graph && !graphFailed}><Truck size={16} />{Number(offer) > 0 ? T('এই দামে প্রস্তাব দিন', 'Offer this price') : T('এই ভাড়ায় ট্রাক ডাকুন', 'Book at this fare')}</Button>
                <p className="mt-1.5 text-[11.5px] text-muted">{when === 'later' ? T('সময়মতো চালক আসবেন; বুকিংয়ের পর তোলার পিন পাবেন।', 'The driver comes at the set time; you get a pickup PIN after booking.') : T('বুকিংয়ের পর তোলার পিন পাবেন: সঠিক গাড়িতে মাল উঠছে কিনা নিশ্চিত হতে।', 'After booking you get a pickup PIN, so the crop goes on the right vehicle.')}</p>
              </div>
            </div>
          )}
          {sup.error && <p className="mt-2 text-[13px] text-red-700">{sup.error}</p>}
        </div>
      </Card>

      {myBookings.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-[17px] font-bold">{T('আমার ট্রিপ', 'My trips')}{live.length > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-900">{f.n(live.length)} {T('চলছে', 'live')}</span>}</h3>
          {myBookings.slice(0, 8).map((b) => <TripCard key={b.id} b={b} now={now} customer={customer} />)}
        </div>
      )}
    </div>
  );
}

export function Timeline({ b }) {
  const { L } = useStore();
  const at = TIMELINE.indexOf(b.state === 'countered' ? 'requested' : b.state);
  return (
    <ol className="flex items-center gap-1 overflow-x-auto py-1">
      {TIMELINE.map((s, i) => (
        <li key={s} className="flex min-w-0 shrink-0 items-center gap-1">
          <span title={L(STEP_WORD[s])} className={`grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold transition-all duration-500 motion-reduce:transition-none ${b.state === 'cancelled' ? 'bg-black/[.06] text-muted' : i < at ? 'bg-emerald-600 text-white' : i === at ? 'scale-110 bg-amber-500 text-white ring-4 ring-amber-200' : 'bg-black/[.06] text-muted'}`}>{i < at ? '✓' : i + 1}</span>
          {i < TIMELINE.length - 1 && <span className={`h-0.5 w-5 rounded transition-colors duration-500 sm:w-8 ${i < at ? 'bg-emerald-500' : 'bg-black/[.08]'}`} />}
        </li>
      ))}
    </ol>
  );
}

function TripCard({ b, now, customer }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const [rail, setRail] = useState('bkash');
  const [counter, setCounter] = useState('');
  const [why, setWhy] = useState('');
  const [showDispute, setShowDispute] = useState(false);
  const code = sup.codeFor(b.id);
  const drv = b.driverId ? sup.st.drivers[b.driverId] : null;
  const rails = Object.keys(RAILS).filter((r) => railAllows(r, b.fareBdt).ok);
  const dn = drv ? L(drv.name) : b.driver?.name;
  const cust = b.offers.filter((o) => o.by === 'customer').at(-1);
  const pin = sup.pinFor?.(b.id);
  const [shared, setShared] = useState(false);
  const leftAt = b.log?.find((x) => x.to === 'on_road')?.at;
  const eta = leftAt ? new Date(Date.parse(leftAt) + (b.km / TRUCK_KMH) * 3600e3).toLocaleTimeString(T('bn-BD', 'en-GB'), { hour: 'numeric', minute: '2-digit' }) : null;
  const share = async () => {
    const text = shareText(b, { from: placeLabel(b.from, L), to: placeLabel(b.to, L), driver: dn, eta }, T('bn', 'en'));
    try { if (navigator.share) await navigator.share({ title: 'Agros', text }); else await navigator.clipboard.writeText(text); setShared(true); setTimeout(() => setShared(false), 2500); } catch { /* the person closed the share sheet */ }
  };
  return (
    <Card className={`overflow-hidden transition-shadow ${LIVE.has(b.state) ? 'ring-2 ring-amber-200' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-[15px] font-bold">{placeLabel(b.from, L)}<ArrowRight size={15} className="text-muted" />{placeLabel(b.to, L)}</p>
          <p className="mt-0.5 flex flex-wrap gap-1.5 text-[11.5px] font-semibold"><span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 ring-1 ring-amber-200">{L(VEHICLES[b.vehicle ?? 'truck'])}</span>{b.pickupAt && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-sky-900 ring-1 ring-sky-200"><CalendarClock size={12} />{new Date(b.pickupAt).toLocaleString(T('bn-BD', 'en-GB'), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>}</p>
          <p className="text-[13px] text-muted">{L(TRIP_CROPS[b.crop] ?? { bn: b.crop, en: b.crop })} · {f.tonnes(b.kg)} · {f.n(b.km, 1)} km · {f.ago(b.createdAt)} · <span className="font-mono">{b.id}</span></p>
        </div>
        <div className="text-right">
          <p className="font-display text-[22px] font-bold tabular">৳{f.n(b.fareBdt)}</p>
          <p className={`text-[12.5px] font-bold ${b.state === 'delivered' ? 'text-emerald-700' : b.state === 'cancelled' ? 'text-muted' : 'text-amber-700'}`}>{L(STEP_WORD[b.state] ?? { bn: b.state, en: b.state })}</p>
        </div>
      </div>
      <div className="border-t border-border/60 px-4 py-2"><Timeline b={b} /></div>
      <div className="space-y-3 border-t border-border/60 bg-black/[.015] p-4 text-[14px]">
        {b.state === 'requested' && <p className="flex items-center gap-3 text-muted"><span aria-hidden className="relative grid h-9 w-9 shrink-0 place-items-center"><span className="absolute inset-0 animate-ping rounded-full bg-amber-400/40 motion-reduce:animate-none" /><span className="absolute inset-1.5 animate-ping rounded-full bg-amber-400/50 [animation-delay:400ms] motion-reduce:animate-none" /><Truck size={16} className="relative text-amber-700" /></span>{T(`আপনার প্রস্তাব ৳${f.n(cust?.bdt ?? b.fareBdt)}; কাছের চালকদের দেখানো হচ্ছে… (নমুনা চালক নিজে থেকে উত্তর দেন — সিমুলেশন)`, `Your offer ৳${f.n(cust?.bdt ?? b.fareBdt)}; shown to nearby drivers… (sample drivers answer by themselves — simulated)`)}</p>}
        {b.state === 'countered' && (
          <div className="flex flex-wrap items-end gap-2">
            <p className="w-full"><Handshake size={16} className="mr-1 inline text-amber-700" />{T(`${dn} ৳${f.n(b.fareBdt)} চাইছেন (আপনি বলেছিলেন ৳${f.n(cust?.bdt ?? 0)})।`, `${dn} asks ৳${f.n(b.fareBdt)} (you said ৳${f.n(cust?.bdt ?? 0)}).`)}</p>
            <Button onClick={() => sup.ops.customerAccept(b.id)}><CheckCircle2 size={16} />{T('রাজি', 'Agree')}</Button>
            {b.offers.length < MAX_ROUNDS && <><Input className="!w-32" type="number" placeholder="৳" value={counter} onChange={(e) => setCounter(e.target.value)} /><Button variant="secondary" disabled={!(Number(counter) > 0)} onClick={() => { sup.ops.customerCounter(b.id, Number(counter)); setCounter(''); }}>{T('পাল্টা প্রস্তাব', 'Counter-offer')}</Button></>}
          </div>
        )}
        {b.driver && b.state !== 'requested' && <p className="flex flex-wrap items-center gap-2"><Truck size={16} className="text-amber-700" /><span className="font-semibold">{drv ? L(drv.name) : b.driver.name}</span>{b.driver.vehicleReg && <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] ring-1 ring-border">{b.driver.vehicleReg}</span>}{drv && <span className="text-[12.5px] text-emerald-700"><ShieldCheck size={13} className="mr-0.5 inline" />{T('কাগজ অফিস যাচাই করেছে', 'papers checked by the office')}</span>}{drv?.sample && <Tags list={['DEMO']} />}</p>}
        {b.state === 'accepted' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[13px] font-semibold">{T('কীভাবে দেবেন', 'Pay with')}<Select value={rail} onChange={(e) => setRail(e.target.value)}>{rails.map((r) => <option key={r} value={r}>{L(RAILS[r])}</option>)}</Select></label>
            <Button onClick={() => sup.ops.pay(b.id, rail)}><Wallet size={16} />{T(`৳${f.n(b.fareBdt)} এসক্রোতে রাখুন`, `Hold ৳${f.n(b.fareBdt)} in escrow`)}</Button>
            <p className="w-full text-[12.5px] text-muted">{T('টাকা ডেলিভারি কোড পর্যন্ত আটকে থাকে, তারপর চালক পান। ডেমো: কোনো আসল টাকা যায় না।', 'The money stays held until the delivery code, then goes to the driver. Demo: no real money moves.')}</p>
          </div>
        )}
        {['paid', 'at_pickup'].includes(b.state) && pin && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sky-50 p-3 ring-1 ring-sky-200">
            <KeyRound size={20} className="text-sky-700" />
            <div className="min-w-0 flex-1"><p className="text-[12.5px] font-semibold text-sky-900">{T('তোলার পিন — চালক এলে তাঁকে বলুন, তবেই মাল উঠবে', 'Pickup PIN — tell the driver when they arrive; only then is the crop loaded')}</p><p className="font-mono text-[26px] font-bold tracking-[0.4em] text-ink">{pin}</p></div>
            {b.state === 'at_pickup' && drv?.sample && <Button variant="secondary" onClick={() => sup.ops.advance(b.id, b.driverId, pin)}><CheckCircle2 size={16} />{T('পিন বললাম (ডেমো)', 'Gave the PIN (demo)')}</Button>}
          </div>
        )}
        {b.state === 'paid' && b.pickupAt && Date.parse(b.pickupAt) - Date.now() > 3600e3 && <p className="flex items-center gap-2 text-[13px] text-sky-900"><CalendarClock size={15} />{T('বুক করা সময়ে চালক রওনা দেবেন।', 'The driver sets off at the booked time.')}</p>}
        {['paid', 'at_pickup', 'loaded', 'on_road'].includes(b.state) && code && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-amber-200">
            <KeyRound size={20} className="text-amber-700" />
            <div className="min-w-0 flex-1"><p className="text-[12.5px] font-semibold text-muted">{T('ডেলিভারি কোড — মাল পেলে তবেই চালককে বলবেন', 'Delivery code — tell the driver only when the crop arrives')}</p><p className="font-mono text-[26px] font-bold tracking-[0.3em] text-ink">{code}</p></div>
            {b.state === 'on_road' && drv?.sample && <Button variant="secondary" onClick={() => sup.ops.deliver(b.id, b.driverId, code)}><PackageCheck size={16} />{T('মাল পেয়েছি, কোড দিলাম (ডেমো)', 'Got it, gave the code (demo)')}</Button>}
          </div>
        )}
        {showsLive(b) && <LiveTrack b={b} sample={!!drv?.sample} who="customer" driverLoc={drv?.loc} />}
        {b.driverId && <TripTalk b={b} me="customer" meId={customer.id} sampleDriver={!!drv?.sample} otherName={dn} />}
        {b.state === 'delivered' && (
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 size={18} className="text-emerald-600" /><span className="font-semibold">{T(`পৌঁছেছে ${f.ago(b.deliveredAt)}; ৳${f.n(b.escrow?.releasedBdt ?? b.fareBdt)} চালককে ছাড়া হয়েছে।`, `Delivered ${f.ago(b.deliveredAt)}; ৳${f.n(b.escrow?.releasedBdt ?? b.fareBdt)} released to the driver.`)}</span>
            <span className="ml-auto inline-flex items-center gap-0.5">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n}`} disabled={!!b.rating} onClick={() => sup.ops.rate(b.id, n)} className="transition-transform hover:scale-125 disabled:hover:scale-100"><Star size={20} className={(b.rating?.stars ?? 0) >= n ? 'fill-amber-400 text-amber-400' : 'text-black/20'} /></button>)}</span>
          </div>
        )}
        {b.escrow?.state === 'disputed' && <Note tone="warn">{T('বিরোধ: টাকা আটকে আছে, উপজেলা অফিস দেখবে।', 'Disputed: the money is frozen for the upazila office.')} {b.dispute?.note}</Note>}
        {['paid', 'at_pickup', 'loaded', 'on_road'].includes(b.state) && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" className="!h-9 text-[13px]" onClick={share}><Share2 size={15} />{shared ? T('কপি/পাঠানো হয়েছে', 'Shared') : T('পরিবারকে ট্রিপ পাঠান', 'Share trip with family')}</Button>
            <a href={`tel:${SOS_NUMBER}`} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-[13px] font-bold text-white shadow-sm transition hover:bg-red-700"><Siren size={15} />{T(`জরুরি ${SOS_NUMBER}`, `Emergency ${SOS_NUMBER}`)}</a>
            <span className="text-[11.5px] text-muted">{T('পাঠানো লেখায় কোড বা পিন থাকে না।', 'The shared text never carries the code or PIN.')}</span>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {['requested', 'countered', 'accepted'].includes(b.state) && <Button variant="ghost" className="!h-9 text-[13px]" onClick={() => sup.ops.cancel(b.id, customer.id)}><XCircle size={15} />{T('বাতিল', 'Cancel')}</Button>}
          {b.escrow?.state === 'held' && !showDispute && <Button variant="ghost" className="!h-9 text-[13px]" onClick={() => setShowDispute(true)}><AlertTriangle size={15} />{T('সমস্যা জানান', 'Report a problem')}</Button>}
          {showDispute && <span className="flex flex-wrap gap-2"><Input className="!h-9 max-w-xs text-[13px]" placeholder={T('কী হয়েছে', 'What went wrong')} value={why} onChange={(e) => setWhy(e.target.value)} /><Button variant="danger" className="!h-9 text-[13px]" onClick={() => { if (sup.ops.dispute(b.id, customer.id, why).ok) setShowDispute(false); }}>{T('অফিসে পাঠান', 'Send to the office')}</Button></span>}
        </div>
      </div>
    </Card>
  );
}
