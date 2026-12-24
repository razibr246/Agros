// The live trip of two real accounts, once both agreed on a truck request (accounts/ConnectPanel.jsx): the customer marks
// where to load and unload, the driver sets off and moves the trip on, and each sees the other move on the 3D map.
// Rules: engine/liveTrip.js. Server: api/_track.js. Nothing here is simulated.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Radio, RadioTower, MapPin, LocateFixed, ChevronRight, ShieldCheck, Navigation, Pencil } from 'lucide-react';
import { useMapEvents } from 'react-leaflet';
import { useStore } from '../../store';
import { Button, Note, Tags } from '../ui';
import MapFrame from '../map/MapFrame';
import { PinMarker } from './truckMapKit';
import { useLiveTrip } from '../../supply/useLiveTrip';
import { PHASES, PHASE_WORD, NEXT_WORD, nextPhase, mayDo, goalOf } from '../../engine/liveTrip';
import { emptyTrack, addPing, trackStatus } from '../../engine/truckTracking';
import { TripView, useRoadTrip, ahead } from './LiveTrack';

const Tap = ({ on }) => { useMapEvents({ click: (e) => on(e.latlng.lat, e.latlng.lng) }); return null; };
const arr = (p) => (p ? [p.lat, p.lon] : null);

export default function RealTrip({ request }) {
  const { T, L } = useStore();
  const trip = useLiveTrip(request.id), { d, err, share, setShare, mine, gpsErr } = trip;
  const [edit, setEdit] = useState(null), [busy, setBusy] = useState(false);
  if (!d) return <div className="mt-4">{err ? <Note tone="warn">{L(err)}</Note> : <div className="h-40 animate-pulse rounded-xl bg-black/[.04]" />}</div>;
  const driver = d.side === 'driver', both = d.pins.pickup && d.pins.drop, marking = !driver && mayDo('customer', 'pin', d.phase) && (edit ?? (!d.pins.pickup ? 'pickup' : !d.pins.drop ? 'drop' : null));
  const step = nextPhase(d.phase), goal = goalOf(d.phase, d.pins), at = PHASES.indexOf(d.phase);
  const GPS = { denied: T('ফোন অবস্থান দেওয়ার অনুমতি দেয়নি। ব্রাউজারের সেটিংসে অনুমতি দিন।', 'The phone refused location access. Allow it in the browser settings.'), timeout: T('জিপিএস সাড়া দিচ্ছে না। খোলা জায়গায় যান।', 'GPS is not answering. Move into the open.'), unavailable: T('এখন অবস্থান পাওয়া যাচ্ছে না।', 'No location available right now.'), 'no-gps': T('এই ব্রাউজারে জিপিএস নেই।', 'This browser has no GPS.') };
  return (
    <section className="mt-4 space-y-3 rounded-2xl bg-white p-3 ring-2 ring-amber-200" aria-label={T('সরাসরি ট্রিপ', 'Live trip')}>
      <div className="flex flex-wrap items-center gap-2"><h4 className="text-[18px] font-bold">{L(PHASE_WORD[d.phase])}</h4><Tags list={['OWN']} /></div>
      <ol className="flex gap-1.5" aria-hidden="true">{PHASES.map((p, i) => <li key={p} className={`h-1.5 flex-1 rounded-full ${i <= at ? 'bg-emerald-600' : 'bg-black/10'}`} />)}</ol>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" role="switch" aria-checked={share} onClick={() => setShare((v) => !v)} className={`inline-flex min-h-12 items-center gap-2 rounded-xl px-4 text-[15px] font-bold ring-1 transition ${share ? 'bg-emerald-600 text-white ring-emerald-600' : 'bg-white text-ink ring-border hover:bg-black/[.03]'}`}>{share ? <RadioTower size={18} /> : <Radio size={18} />}{share ? T('আমার অবস্থান যাচ্ছে · বন্ধ করুন', 'Sharing my location · stop') : T('আমার অবস্থান দেখান', 'Share my location')}</button>
        {driver && step && <Button className="!h-12" loading={busy} disabled={!both} onClick={async () => { setBusy(true); if (!share) setShare(true); await trip.next(step); setBusy(false); }}>{L(NEXT_WORD[d.phase])}<ChevronRight size={18} /></Button>}
        {driver && goal && <a className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-sky-700 px-4 text-[15px] font-bold text-white hover:bg-sky-800" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${goal.lat},${goal.lon}&travelmode=driving`}><Navigation size={17} />{T('গুগল ম্যাপে পথ', 'Directions in Google Maps')}</a>}
        {!driver && both && mayDo('customer', 'pin', d.phase) && !edit && <button type="button" onClick={() => setEdit('pickup')} className="inline-flex min-h-12 items-center gap-1.5 px-2 text-[14px] font-semibold text-primary-800"><Pencil size={15} />{T('জায়গা বদলান', 'Change the places')}</button>}
      </div>
      {gpsErr && <Note tone="warn">{GPS[gpsErr]}</Note>}
      {err && <Note tone="warn">{L(err)}</Note>}
      {marking ? <Mark key={marking} which={marking} pins={d.pins} request={request} mine={mine} onDone={async (lat, lon) => { const r = await trip.pin(marking, lat, lon); if (r.ok) setEdit(edit === 'pickup' ? 'drop' : null); }} onSkip={edit ? () => setEdit(null) : null} />
        : both ? <Way d={d} driver={driver} mine={mine} crop={request.details.goods} /> : <Note>{T('গ্রাহক ম্যাপে তোলা ও নামানোর জায়গা চিহ্নিত করলে পথ দেখা যাবে।', 'The way appears once the customer marks where to load and unload.')}</Note>}
      <p className="flex items-start gap-1.5 text-[13px] leading-5 text-muted"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-700" />{T('শুধু আপনারা দুজন দেখেন। বন্ধ করলে, ট্রিপ শেষ হলে বা ২৪ ঘণ্টা পরে অবস্থান মুছে যায়।', 'Only the two of you see this. Positions are deleted when you turn it off, when the trip ends, or after 24 hours.')}</p>
    </section>
  );
}

function Mark({ which, pins, request, mine, onDone, onSkip }) {
  const { T, upazila } = useStore();
  const [p, setP] = useState(arr(pins[which])), [busy, setBusy] = useState(false);
  const here = () => navigator.geolocation?.getCurrentPosition((g) => setP([g.coords.latitude, g.coords.longitude]), () => {}, { enableHighAccuracy: true, timeout: 15000 });
  const start = p ?? arr(pins.pickup) ?? arr(mine) ?? (upazila?.lat ? [upazila.lat, upazila.lon] : [23.8, 90.35]);
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-[16px] font-bold"><MapPin size={18} className={which === 'pickup' ? 'text-emerald-700' : 'text-red-700'} />{which === 'pickup' ? T('কোথা থেকে মাল উঠবে? ম্যাপে চাপ দিন।', 'Where should the truck load? Tap the map.') : T('কোথায় নামবে? ম্যাপে চাপ দিন।', 'Where should it unload? Tap the map.')}<span className="text-[14px] font-normal text-muted">{request.details[which]}</span></p>
      <div className="overflow-hidden rounded-xl ring-1 ring-border"><MapFrame center={start} zoom={p ? 15 : 11} height={360} label={T('জায়গা চিহ্নিত করুন', 'Mark the place')}><Tap on={(a, b) => setP([a, b])} />{p && <PinMarker at={p} kind={which} label={which === 'pickup' ? T('তোলা', 'Pick-up') : T('নামানো', 'Drop')} />}</MapFrame></div>
      <div className="flex flex-wrap gap-2"><Button variant="secondary" className="!h-12" onClick={here}><LocateFixed size={17} />{T('আমি যেখানে আছি', 'Where I am now')}</Button><Button className="!h-12" disabled={!p} loading={busy} onClick={async () => { setBusy(true); await onDone(...p); setBusy(false); }}>{T('এই জায়গা ঠিক আছে', 'This is the place')}</Button>{onSkip && <Button variant="ghost" className="!h-12" onClick={onSkip}>{T('থাক', 'Leave it')}</Button>}</div>
    </div>
  );
}

function Way({ d, driver, mine, crop }) {
  const { T } = useStore();
  const coming = PHASES.indexOf(d.phase) < 3, first = useRef({}), last = d.truck.at(-1), from = coming ? (first.current[d.phase] ??= last && arr(last)) : arr(d.pins.pickup);
  const goal = arr(coming ? d.pins.pickup : d.pins.drop), way = useRoadTrip(from ?? arr(d.pins.pickup), from ? goal : arr(d.pins.drop), coming ? { pickup: goal } : { pickup: arr(d.pins.pickup), drop: goal });
  const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const idx = useMemo(() => way && { path: way.path, cum: way.cum, total: way.km }, [way]);
  const track = useMemo(() => (idx && from ? d.truck.reduce((t, f) => addPing(t, idx, { ...f, source: 'gps' }).track, emptyTrack()) : emptyTrack()), [idx, d.truck.length, last?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!way) return <div className="h-[420px] animate-pulse rounded-xl bg-black/[.04]" />;
  const st = trackStatus(track, idx, new Date().toISOString());
  return <TripView real trip={way} st={st} pings={track.pings} who={driver ? 'driver' : 'customer'} leg={coming ? 'approach' : 'trip'} standing={d.phase === 'at_pickup' ? 'at_pickup' : null} crop={/টমেটো|tomato/i.test(crop ?? '') ? 'tomato' : 'potato'} person={driver ? d.customer : mine}
    drive={() => ({ ...ahead(st, track), empty: coming })} key={T('bn', 'en')} />;
}
