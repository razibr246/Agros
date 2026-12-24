// The truck driver's desk, like a ride app's driver side: register the truck, give the papers (NID, BRTA licence,
// registration, fitness, tax token, route permit, insurance, selfie), go online only once the upazila office has
// checked them, take or price nearby requests from farmers and buyers, move the trip on, and finish it with the
// receiver's delivery code, which releases the money held in escrow. Rules: engine/truckBooking.js, verification.js.
import { Fragment, useMemo, useState } from 'react';
import { Truck, Power, Star, Banknote, Route as RouteIcon, MapPin, ArrowRight, Handshake, CheckCircle2, KeyRound, PackageCheck, ShieldCheck, ShieldAlert, Navigation, CalendarClock, Undo2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Tags, StatCard, Note } from '../ui';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { matchDrivers, driverEarnings, vehicleOf, VEHICLES as VEHICLE_CLASS } from '../../engine/truckBooking';
import { canOperate } from '../../engine/verification';
import { STORE_CROPS } from '../../engine/himagar';
import { UNIONS } from '../../data/demo';
import { UPAZILAS, UPAZILA_IDS } from '../../data/upazilas';
import { PaperForm } from './Papers';
import { Timeline, placeLabel } from '../truck/BookTruck';
import ShareLocation from '../truck/ShareLocation';
import LiveTrack, { showsLive } from '../truck/LiveTrack';
import MapFrame from '../map/MapFrame';
import { FitTo } from '../truck/BookTruck';
import WayLine from '../truck/WayLine';
import RealDrivers from '../truck/RealDrivers';
import { PinMarker, VehicleMarker, ReachRing, MapLegend, hoursAt } from '../truck/truckMapKit';
import TripTalk from '../truck/TripTalk';

const NEXT_WORD = { paid: { bn: 'তোলার জায়গায় পৌঁছেছি', en: 'At the pickup' }, at_pickup: { bn: 'মাল তোলা হয়েছে', en: 'Loaded' }, loaded: { bn: 'রওনা দিলাম', en: 'On the road' } };
const VEHICLES = [
  { t: 0.5, cls: 'auto', bn: 'অটো / ভ্যান (৫০০ কেজি)', en: 'Auto / van (500 kg)' },
  { t: 1.5, cls: 'pickup', bn: 'পিকআপ (১.৫ টন)', en: 'Pickup (1.5 t)' }, { t: 3, bn: 'মিনি ট্রাক (৩ টন)', en: 'Mini truck (3 t)' },
  { t: 5, bn: 'মিনি ট্রাক (৫ টন)', en: 'Mini truck (5 t)' }, { t: 7, bn: 'ট্রাক (৭ টন)', en: 'Truck (7 t)' },
  { t: 10, bn: 'ট্রাক (১০ টন)', en: 'Truck (10 t)' }, { t: 7, cold: true, bn: 'ফ্রিজার ভ্যান (৭ টন)', en: 'Reefer van (7 t)' },
];

function RegisterDriver({ me }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const [x, setX] = useState({ upazila: me.upazila && UPAZILAS[me.upazila] ? me.upazila : 'godagari', union: '', v: '4', reg: '' });
  const unions = UNIONS.filter((u) => u.upazila === x.upazila);
  const save = () => {
    const u = unions.find((v) => v.id === x.union) ?? unions[0];
    const v = VEHICLES[Number(x.v)];
    sup.registerDriver({ accountId: me.id, name: { bn: me.name, en: me.name }, upazila: x.upazila, union: u.id, loc: [u.lat, u.lon], capacityKg: v.t * 1000, vehicle: { bn: v.bn, en: v.en }, reefer: !!v.cold, vehicleClass: v.cls ?? 'truck', vehicleReg: x.reg.trim() });
  };
  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 text-[18px] font-bold"><Truck size={20} className="text-amber-600" />{T('আপনার ট্রাক নিবন্ধন করুন', 'Register your truck')}</h3>
      <p className="mt-1 text-[13.5px] text-muted">{T('কাগজ অফিস যাচাই করলে অনলাইনে যেতে পারবেন, তখন কাছের কৃষক ও ক্রেতা আপনাকে পাবেন।', 'Once the office has checked your papers you can go online, and nearby farmers and buyers will find you.')}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-[13px] font-semibold">{T('উপজেলা', 'Upazila')}<Select value={x.upazila} onChange={(e) => setX({ ...x, upazila: e.target.value, union: '' })}>{UPAZILA_IDS.map((id) => <option key={id} value={id}>{L(UPAZILAS[id].name)}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('যেখানে থাকেন (ইউনিয়ন)', 'Base (union)')}<Select value={x.union} onChange={(e) => setX({ ...x, union: e.target.value })}>{unions.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('গাড়ি', 'Vehicle')}<Select value={x.v} onChange={(e) => setX({ ...x, v: e.target.value })}>{VEHICLES.map((v, i) => <option key={v.en} value={i}>{L(v)}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('রেজিস্ট্রেশন নম্বর', 'Registration no.')}<Input placeholder="ঢাকা মেট্রো-ট ১১-২২৩৩" value={x.reg} onChange={(e) => setX({ ...x, reg: e.target.value })} /></label>
      </div>
      <div className="mt-4"><Button onClick={save} disabled={x.reg.trim().length < 5}><Truck size={16} />{T('নিবন্ধন করুন', 'Register')}</Button></div>
    </Card>
  );
}

// section: 'all' or one feature page of the truck driver app: overview, requests, trips, earnings.
export default function DriverDesk({ sampleId, me, section = 'all' }) {
  const on = (k) => section === 'all' || section === k;
  const solo = section !== 'all';
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const d = sampleId ? sup.st.drivers[sampleId] : me ? sup.st.drivers[`DRV-own-${me.id}`] : null;
  const [price, setPrice] = useState({});
  const [code, setCode] = useState({});
  const papers = d ? sup.driverPapers(d) : me ? sup.st.papers[me.id]?.papers ?? {} : {};
  const ok = d ? sup.driverOk(d) && (d.sample || me?.status === 'active') : false;
  const incoming = useMemo(() => {
    if (!d) return [];
    const fit = (b) => matchDrivers([{ ...d, online: true, canOperate: true }], { pickup: b.from.loc, kg: b.kg, near: 80, vehicle: b.vehicle ?? 'truck' })[0];
    return sup.bookings.filter((b) => b.state === 'requested').filter(fit).map((b) => ({ b, dist: fit(b) }));
  }, [sup.bookings, d]);
  if (!d) {
    if (sampleId) return <Note tone="warn">{T('এই নমুনা চালক পাওয়া যায়নি।', 'This sample driver was not found.')}</Note>;
    return <div className="space-y-4">{['trips', 'requests'].includes(section) && <RealDrivers role="driver" />}<RegisterDriver me={me} /><PaperForm accountId={me.id} role="driver" papers={papers} /></div>;
  }
  const tag = d.sample ? 'DEMO' : 'OWN';
  const mine = sup.bookings.filter((b) => b.driverId === d.id).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const active = mine.filter((b) => ['accepted', 'countered', 'paid', 'at_pickup', 'loaded', 'on_road'].includes(b.state));
  const earn = driverEarnings(sup.bookings, d.id);
  const c = canOperate('driver', papers);
  const me4 = { id: d.id, name: L(d.name), vehicleReg: d.vehicleReg };
  return (
    <div className="space-y-4">
      {d.sample && <Note tone="gold">{T('এটি নমুনা চালক (DEMO)। নমুনা চালক নিজে থেকেও ট্রিপ নেন — সিমুলেশন। এখানে যা করবেন তা শুধু এই ব্রাউজারে।', 'This is a sample driver (DEMO). Sample drivers also take trips by themselves — simulated. What you do here stays in this browser.')}</Note>}
      {solo && section !== 'overview' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-amber-200">
          <Truck size={18} className="text-amber-600" /><span className="text-[14.5px] font-bold">{L(d.name)}</span><span className="font-mono text-[12.5px] text-muted">{d.vehicleReg}</span>
          <button type="button" disabled={!ok} onClick={() => sup.setOnline(d.id, !d.online)} className={`ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold transition disabled:opacity-50 ${d.online && ok ? 'bg-emerald-600 text-white' : 'bg-black/[.06] text-ink'}`}><Power size={14} />{d.online && ok ? T('অনলাইন', 'Online') : T('অফলাইন', 'Offline')}</button>
        </div>
      )}
      {on('overview') && <Card className="overflow-hidden">
        <div className="relative bg-gradient-to-br from-amber-600 via-orange-600 to-rose-600 p-5 text-white">
          <div aria-hidden className="pointer-events-none absolute -right-8 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/75">{vehicleOf(d) === 'truck' ? T('ট্রাক চালক', 'Truck driver') : T(`${VEHICLE_CLASS[vehicleOf(d)].bn} চালক`, `${VEHICLE_CLASS[vehicleOf(d)].en} driver`)} · {L(UPAZILAS[d.upazila]?.name ?? { bn: d.upazila, en: d.upazila })}</p>
              <h2 className="mt-0.5 text-[22px] font-bold">{L(d.name)}</h2>
              <p className="text-[14px] text-white/85">{L(d.vehicle)} · <span className="font-mono">{d.vehicleReg}</span>{d.rating ? ` · ★ ${f.n(d.rating, 1)}` : ''}</p>
            </div>
            <button type="button" disabled={!ok} onClick={() => sup.setOnline(d.id, !d.online)}
              className={`group inline-flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold shadow-md transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-60 ${d.online && ok ? 'bg-white text-emerald-700' : 'bg-black/25 text-white'}`}>
              <span className={`relative grid h-3 w-3 place-items-center`}>{d.online && ok && <span className="absolute h-3 w-3 animate-ping rounded-full bg-emerald-400 motion-reduce:animate-none" />}<span className={`h-2.5 w-2.5 rounded-full ${d.online && ok ? 'bg-emerald-500' : 'bg-white/70'}`} /></span>
              <Power size={16} />{d.online && ok ? T('অনলাইন', 'Online') : T('অফলাইন', 'Offline')}
            </button>
          </div>
          <div className="relative mt-3 flex items-center gap-2 text-[13px]">{c.ok ? <><ShieldCheck size={16} />{T('সব কাগজ অফিস যাচাই করেছে', 'Every paper checked by the office')}{c.expiring.length > 0 && <span className="rounded bg-amber-300/90 px-1.5 py-0.5 text-[11.5px] font-bold text-amber-950">{T(`${f.n(c.expiring.length)}টির মেয়াদ শীঘ্রই শেষ`, `${f.n(c.expiring.length)} ending soon`)}</span>}</> : <><ShieldAlert size={16} />{T('কাগজ যাচাই বাকি — অনলাইনে যাওয়া যাবে না', 'Papers not yet checked — you cannot go online')}</>}</div>
          {ok && <label className="relative mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-white/15 px-3 py-2 text-[13px] backdrop-blur">
            <Undo2 size={15} />{T('ফিরতি পথে খালি যাচ্ছি:', 'Heading back empty to:')}
            <select value={d.returnTo ?? ''} onChange={(e) => sup.setReturnTo(d.id, e.target.value)} className="rounded-lg bg-white/90 px-2 py-1 text-[13px] font-semibold text-ink">
              <option value="">{T('না', 'No')}</option>
              {UPAZILA_IDS.filter((u) => u !== d.upazila).map((u) => <option key={u} value={u}>{L(UPAZILAS[u].name)}</option>)}
            </select>
            <span className="text-white/75">{T('ওই দিকের অনুরোধে আপনাকে আগে দেখানো হবে।', 'Requests going that way show you first.')}</span>
          </label>}
        </div>
      </Card>}

      {(on('overview') || on('earnings')) && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Banknote} label={T('আয় (ছাড়া হয়েছে)', 'Earned (released)')} value={f.tk(earn.earnedBdt)} tag={tag} />
        <StatCard icon={Banknote} tone="amber" label={T('এসক্রোতে আটকে', 'Held in escrow')} value={f.tk(earn.heldBdt)} tag={tag} />
        <StatCard icon={Truck} tone="blue" label={T('ট্রিপ শেষ', 'Trips done')} value={f.n(earn.trips)} note={`${f.n(earn.km)} km`} tag={tag} />
        <StatCard icon={Star} tone="violet" label={T('রেটিং', 'Rating')} value={earn.rating ? `★ ${f.n(earn.rating, 1)}` : '—'} tag={tag} />
      </div>}

      {on('requests') && <Card className="p-5">
        <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Navigation size={18} className="text-amber-600" />{T('কাছের অনুরোধ (৮০ কিমির মধ্যে)', 'Requests nearby (within 80 km)')}</h3><Tags list={['RULE']} /></div>
        {!ok ? <p className="mt-3 text-[14px] text-muted">{T('কাগজ যাচাই হলে অনুরোধ দেখা যাবে।', 'Requests show once your papers are checked.')}</p> : !d.online ? <p className="mt-3 text-[14px] text-muted">{T('অনুরোধ পেতে অনলাইনে যান।', 'Go online to get requests.')}</p> : !incoming.length ? <><p className="mt-3 rounded-xl bg-black/[.03] p-4 text-center text-[14px] text-muted">{T('এখন কাছে কোনো অনুরোধ নেই।', 'No request nearby right now.')}</p><DriverJobsMap d={d} jobs={[]} /></> : (
          <>
          <DriverJobsMap d={d} jobs={incoming} />
          <ul className="mt-3 space-y-2.5">
            {incoming.map(({ b, dist }) => (
              <li key={b.id} className="rounded-xl bg-white p-3 ring-1 ring-amber-200 transition hover:shadow-md">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-1.5 text-[14.5px] font-bold"><MapPin size={14} className="text-emerald-700" />{placeLabel(b.from, L)}<ArrowRight size={14} className="text-muted" />{placeLabel(b.to, L)}</span><span className="block text-[12.5px] text-muted">{b.customer.name} ({b.customer.role === 'buyer' ? T('ক্রেতা', 'buyer') : T('কৃষক', 'farmer')}) · {L(STORE_CROPS[b.crop] ?? { bn: b.crop, en: b.crop })} {f.tonnes(b.kg)} · {f.n(b.km, 1)} km · {T('আপনার থেকে', 'from you')} {f.n(dist.distKm, 1)} km</span></span>
                  <span className="text-right"><span className="block font-display text-[20px] font-bold tabular">৳{f.n(b.fareBdt)}</span><span className="text-[11.5px] text-muted">{b.estimate?.rangeBdt ? <>{T('সীমা', 'range')} ৳{f.n(b.estimate.rangeBdt[0])}–{f.n(b.estimate.rangeBdt[1])}</> : T('গ্রাহকের দাম (উদ্ধৃত হার নেই)', 'customer’s price (no cited rate)')}</span></span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-900 ring-1 ring-amber-200">{L(VEHICLE_CLASS[b.vehicle ?? 'truck'])}</span>
                  {b.pickupAt && <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-sky-900 ring-1 ring-sky-200"><CalendarClock size={12} />{new Date(b.pickupAt).toLocaleString(T('bn-BD', 'en-GB'), { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>}
                  {b.pinHash && <span className="rounded-full bg-black/[.05] px-2 py-0.5 text-muted">{T('তোলার সময় পিন লাগবে', 'Pickup PIN needed')}</span>}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button className="!h-9 text-[13px]" onClick={() => sup.ops.accept(b.id, me4)}><CheckCircle2 size={15} />{T('এই দামে নেব', 'Take at this price')}</Button>
                  <Input className="!h-9 !w-28 text-[13px]" type="number" placeholder="৳" value={price[b.id] ?? ''} onChange={(e) => setPrice({ ...price, [b.id]: e.target.value })} />
                  <Button variant="secondary" className="!h-9 text-[13px]" disabled={!(Number(price[b.id]) > 0)} onClick={() => sup.ops.counter(b.id, me4, Number(price[b.id]))}><Handshake size={15} />{T('আমার দাম', 'My price')}</Button>
                </div>
              </li>
            ))}
          </ul>
          </>
        )}
      </Card>}

      {(section === 'trips' || section === 'requests') && !d.sample && <RealDrivers role="driver" />}
      {section === 'trips' && !active.length && <Card className="p-6 text-center text-[14px] text-muted">{T('এখন কোনো চলতি ট্রিপ নেই। অনুরোধ পাতায় ট্রিপ নিন।', 'No trip under way. Take one on the Requests page.')}</Card>}
      {on('trips') && active.length > 0 && (
        <Card className="p-5">
          <h3 className="flex items-center gap-2 text-[16px] font-bold"><RouteIcon size={18} className="text-amber-600" />{T('চলতি ট্রিপ', 'Current trips')}</h3>
          <ul className="mt-3 space-y-3">
            {active.map((b) => (
              <li key={b.id} className="rounded-xl bg-white p-3 ring-1 ring-border">
                <p className="flex flex-wrap items-center gap-1.5 text-[14.5px] font-bold">{placeLabel(b.from, L)}<ArrowRight size={14} className="text-muted" />{placeLabel(b.to, L)}<span className="ml-auto font-display tabular">৳{f.n(b.fareBdt)}</span></p>
                <p className="text-[12.5px] text-muted">{b.customer.name} · {f.tonnes(b.kg)} · {b.escrow ? T(`এসক্রো: ${b.escrow.state}`, `Escrow: ${b.escrow.state}`) : T('এখনো টাকা দেওয়া হয়নি', 'Not paid yet')}</p>
                {showsLive(b) && <div className="mt-2"><LiveTrack b={b} sample={!!d.sample} who="driver" driverLoc={d.loc} /></div>}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {b.state === 'countered' && <span className="text-[13px] text-amber-800">{T('গ্রাহকের উত্তরের অপেক্ষা', 'Waiting for the customer')}</span>}
                  {b.state === 'accepted' && <span className="text-[13px] text-amber-800">{T('গ্রাহক টাকা দিলে রওনা দিন', 'Set off once the customer has paid')}</span>}
                  {b.state === 'at_pickup' && b.pinHash && <><KeyRound size={16} className="text-sky-700" /><Input aria-label={T('তোলার পিন', 'Pickup PIN')} className="!h-12 !w-28 font-mono text-[18px] tracking-widest" inputMode="numeric" maxLength={4} placeholder={T('পিন', 'PIN')} value={code[`pin-${b.id}`] ?? ''} onChange={(e) => setCode({ ...code, [`pin-${b.id}`]: e.target.value.replace(/\D/g, '') })} /></>}
                  {NEXT_WORD[b.state] && <Button className="!h-12 !px-6 text-[16px]" disabled={b.state === 'at_pickup' && b.pinHash && (code[`pin-${b.id}`] ?? '').length !== 4} onClick={() => sup.ops.advance(b.id, d.id, code[`pin-${b.id}`])}>{L(NEXT_WORD[b.state])}</Button>}
                  {b.state === 'on_road' && <><KeyRound size={16} className="text-amber-700" /><Input aria-label={T('ডেলিভারি কোড', 'Delivery code')} className="!h-12 !w-36 font-mono text-[18px] tracking-widest" inputMode="numeric" maxLength={6} placeholder="000000" value={code[b.id] ?? ''} onChange={(e) => setCode({ ...code, [b.id]: e.target.value.replace(/\D/g, '') })} /><Button className="!h-12 !px-6 text-[16px]" disabled={(code[b.id] ?? '').length !== 6} onClick={() => sup.ops.deliver(b.id, d.id, code[b.id])}><PackageCheck size={15} />{T('ডেলিভারি দিলাম', 'Delivered')}</Button></>}
                </div>
                <div className="mt-2"><ShareLocation b={b} /></div>
                <div className="mt-2"><TripTalk b={b} me="driver" meId={d.id} otherName={b.customer.name} /></div>
                <div className="mt-2"><Timeline b={b} /></div>
              </li>
            ))}
          </ul>
          {sup.error && <p className="mt-2 text-[13px] text-red-700">{sup.error}</p>}
        </Card>
      )}

      {(on('earnings') || on('trips')) && section !== 'trips' && mine.filter((b) => b.state === 'delivered').length > 0 && (
        <Card className="p-5">
          <h3 className="text-[16px] font-bold">{T('শেষ হওয়া ট্রিপ', 'Finished trips')}</h3>
          <ul className="mt-2 divide-y divide-border/60">{mine.filter((b) => b.state === 'delivered').slice(0, 10).map((b) => <li key={b.id} className="flex flex-wrap justify-between gap-2 py-2 text-[13.5px]"><span>{placeLabel(b.from, L)} → {placeLabel(b.to, L)}</span><span className="tabular text-muted">{f.date(b.deliveredAt)} · ৳{f.n(b.escrow?.releasedBdt ?? 0)}{b.rating ? ` · ★${f.n(b.rating.stars)}` : ''}</span></li>)}</ul>
        </Card>
      )}

      {section === 'all' && (d.sample ? <PaperForm accountId={d.id} role="driver" papers={papers} readOnly />
        : me && <PaperForm accountId={me.id} role="driver" papers={papers} />)}
    </div>
  );
}

// The driver's map of jobs nearby: where the driver is, the 80 km the app searches, and each request's pick-up (A) and
// drop (B) with its fare, joined along the real roads (a dashed straight line until they are read).
function DriverJobsMap({ d, jobs }) {
  const { T } = useStore();
  const f = useFmt();
  if (!d?.loc) return null;
  const pts = [d.loc, ...jobs.flatMap(({ b }) => [b.from.loc, b.to?.loc].filter(Boolean))];
  return (
    <div className="mt-3 overflow-hidden rounded-xl ring-1 ring-border">
      <MapFrame center={d.loc} zoom={9} height={320} label={T('কাছের কাজের মানচিত্র', 'Map of jobs nearby')}
        overlay={<MapLegend items={[['truck', T('আপনি', 'You')], ['pickup', T('তোলা', 'Pick-up')], ['drop', T('নামানো', 'Drop')], ['ring', T('৮০ কিমি', '80 km')]]} />}>
        <FitTo points={pts} />
        <ReachRing at={d.loc} km={80} />
        {jobs.map(({ b, dist }) => (
          <Fragment key={b.id}>
            {b.to?.loc && <WayLine from={b.from.loc} to={b.to.loc} label={`৳${f.n(b.fareBdt)} · ${f.n(b.km, 0)} km`} />}
            <PinMarker at={b.from.loc} kind="pickup" label={`${f.n(dist?.distKm ?? 0, 1)} km · ~${f.n(Math.max(1, Math.round(hoursAt((dist?.distKm ?? 0) * 1.3) * 60)))} ${T('মি', 'min')}`} />
            {b.to?.loc && <PinMarker at={b.to.loc} kind="drop" />}
          </Fragment>
        ))}
        <VehicleMarker at={d.loc} vehicle={d.vehicleClass || 'truck'} live={!!d.online} chip={T('আপনি', 'You')} />
      </MapFrame>
    </div>
  );
}
