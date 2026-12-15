// "Find your agriculture officer": the nearest upazila agriculture offices with their head officer and phone, as the
// DAE upazila pages publish them, a map, Call and Directions, and the Krishi Call Centre 16123 always beside them.
// Rules in engine/agriOffices.js. The phone's location is used only on the phone, to sort by distance; it is not sent.
import { useMemo, useState } from 'react';
import { Phone, Navigation, LocateFixed, Search, ExternalLink, MapPin, Loader2, Building2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Input, Note, Tags, Badge } from '../ui';
import MapView from '../map/MapView';
import FieldHero from '../brand/FieldHero';
import { nearestOffices, findOffices, officesData, directionsUrl, km, CALL_CENTRE } from '../../engine/agriOffices';
import { UPAZILAS } from '../../data/upazilas';
import { num, bnDigits } from '../../engine/dates';

const DATA = officesData();
// The office of an app upazila (godagari ...) in the national list (rajshahi-godagari ...).
const homeOffice = (upz) => DATA.offices.find((o) => o.name.en === UPAZILAS[upz]?.name.en && o.district.en === UPAZILAS[upz]?.district.en) ?? null;

export default function OfficerFinder({ upazila, compact = false }) {
  const { s, T, L } = useStore(); const lang = s.lang;
  const [q, setQ] = useState('');
  const [here, setHere] = useState(null); // [lat, lon] from the phone, kept in memory only
  const [locating, setLocating] = useState(false);
  const [why, setWhy] = useState(null);
  const home = homeOffice(upazila);

  const list = useMemo(() => {
    if (q.trim().length >= 2) return findOffices(q).map((o) => (here ? { ...o, km: km(here, o.at) } : o));
    if (here) return nearestOffices(here, 3);
    return home ? [home, ...nearestOffices(home.at, 3).filter((o) => o.id !== home.id).slice(0, 2)] : [];
  }, [q, here, home]);

  const locate = () => {
    if (!navigator.geolocation) { setWhy('none'); return; }
    setLocating(true); setWhy(null);
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere([p.coords.latitude, p.coords.longitude]); setQ(''); setLocating(false); },
      () => { setWhy('denied'); setLocating(false); },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 600000 },
    );
  };

  const top = list[0];
  const pts = [
    ...list.map((o, i) => ({ id: o.id, lat: o.at[0], lon: o.at[1], color: i === 0 ? '#166534' : '#65a30d', r: i === 0 ? 9 : 7, label: `${L(o.name)} · ${L(o.district)}` })),
    ...(here ? [{ id: 'me', lat: here[0], lon: here[1], color: '#2563eb', ring: '#bfdbfe', r: 7, label: T('আপনি এখানে', 'You are here') }] : []),
  ];
  const lats = pts.map((p) => p.lat); const lons = pts.map((p) => p.lon);
  const bounds = pts.length > 1 ? [[Math.min(...lats) - 0.04, Math.min(...lons) - 0.04], [Math.max(...lats) + 0.04, Math.max(...lons) + 0.04]] : undefined;

  return (
    <div className="space-y-4">
      <FieldHero id="officer" level={2} title={T('আপনার কৃষি কর্মকর্তা খুঁজুন', 'Find your agriculture officer')}
        sub={T('কাছের উপজেলা কৃষি অফিস, কর্মকর্তা ও ফোন, আর যাওয়ার পথ। অ্যাপ নিশ্চিত না হলে এঁদেরই জিজ্ঞেস করুন।', 'The nearest upazila agriculture office, its officer and phone, and the way there. When the app is not sure, ask them.')}>
        <a href={`tel:${CALL_CENTRE.phone}`} className="fh-btn fh-btn-gold">
          <Phone size={17} />{T('১৬১২৩ এ ফোন', 'Call 16123')}<small>{T('বিনা খরচে, প্রতিদিন', 'free, every day')}</small>
        </a>
        <button type="button" onClick={locate} disabled={locating} className="fh-btn fh-btn-line">
          {locating ? <Loader2 size={16} className="animate-spin" /> : <LocateFixed size={16} />}{T('আমার কাছের অফিস', 'Nearest to me')}
        </button>
      </FieldHero>
    <Card className="p-5 sm:p-6">
      <div className="relative">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('উপজেলা বা জেলা লিখুন, যেমন ত্রিশাল', 'Upazila or district, e.g. Trishal')} className="pl-10" aria-label={T('উপজেলা বা জেলা খুঁজুন', 'Search an upazila or district')} />
      </div>
      <p className="mt-1.5 text-[12px] text-muted">{T('আপনার অবস্থান শুধু এই ফোনে দূরত্ব মাপতে ব্যবহার হয়; কোথাও পাঠানো হয় না।', 'Your location is used only on this phone to measure distance; it is sent nowhere.')}</p>
      {why && <Note tone="gold" className="mt-2">{why === 'denied' ? T('অবস্থান পাওয়া যায়নি। উপজেলার নাম লিখে খুঁজুন।', 'Could not get your location. Search by upazila name instead.') : T('এই ফোনে অবস্থান নেই। নাম লিখে খুঁজুন।', 'This phone has no location. Search by name.')}</Note>}

      <div className={`mt-4 grid gap-4 ${compact ? '' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]'}`}>
        <ul className="space-y-2.5">
          {list.length === 0 && <li className="text-[14px] text-muted">{T('কিছু মেলেনি। অন্য বানানে চেষ্টা করুন।', 'Nothing matches. Try another spelling.')}</li>}
          {list.map((o, i) => <OfficeRow key={o.id} o={o} first={i === 0 && !q.trim()} here={here} />)}
        </ul>
        {!compact && top && <MapView center={top.at} zoom={10} bounds={bounds} upazila={false} points={pts} height={340} className="rounded-2xl" />}
      </div>

      <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
        <Building2 size={13} />{T(`কর্মকর্তা ও ফোন: কৃষি সম্প্রসারণ অধিদপ্তরের উপজেলা পাতা যেমন প্রকাশ করেছে (${bnDigits(DATA.provenance.retrieved)} পড়া)। অফিসের বিন্দু উপজেলা সদর, আনুমানিক। দূরত্ব সোজা রেখায়; রাস্তায় বেশি।`, `Officer and phone as the DAE upazila page publishes them (read ${DATA.provenance.retrieved}). The office point is the upazila headquarters, approximate. Distance is a straight line; by road it is longer.`)}
        <Tags list={['RECORD']} />
      </p>
    </Card>
    </div>
  );
}

function OfficeRow({ o, first, here }) {
  const { s, T, L } = useStore(); const lang = s.lang;
  const off = o.officer;
  const phones = [...new Set([off?.mobile, o.officePhone].filter(Boolean))];
  return (
    <li className={`rounded-2xl border p-3.5 ${first ? 'border-primary-300 bg-primary-50/60' : 'border-border bg-white'}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-bold text-ink"><MapPin size={15} className="shrink-0 text-primary-700" />{T(`${o.name.bn} উপজেলা কৃষি অফিস`, `${o.name.en} upazila agriculture office`)}</p>
          <p className="text-[12.5px] text-muted">{L(o.district)}{typeof o.km === 'number' && ` · ${T(`${num(o.km, lang, { dp: o.km < 10 ? 1 : 0 })} কিমি দূরে`, `${num(o.km, lang, { dp: o.km < 10 ? 1 : 0 })} km away`)}`}</p>
        </div>
        {first && <Badge tone="green">{here ? T('সবচেয়ে কাছে', 'Nearest') : T('আপনার উপজেলা', 'Your upazila')}</Badge>}
      </div>
      {off?.name ? (
        <p className="mt-2 text-[14px]"><b>{off.name}</b> <span className="text-muted">· {off.title}</span></p>
      ) : (
        <p className="mt-2 text-[13px] text-muted">{o.source ? T('পাতায় উপজেলা কৃষি অফিসারের নাম নেই।', 'The page does not name the Upazila Agriculture Officer.') : T('এই অফিসের পাতা খোলা যায়নি; ১৬১২৩ এ ফোন করুন।', 'This office’s page could not be opened; call 16123.')}</p>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {phones.map((p) => (
          <a key={p} href={`tel:${p}`} className="inline-flex items-center gap-1.5 rounded-full bg-primary-700 px-3.5 py-1.5 text-[13.5px] font-bold text-white hover:bg-primary-800">
            <Phone size={14} />{lang === 'bn' ? bnDigits(p) : p}
          </a>
        ))}
        <a href={directionsUrl(o.at, here)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3.5 py-1.5 text-[13.5px] font-bold text-ink hover:bg-primary-50">
          <Navigation size={14} />{T('যাওয়ার পথ', 'Directions')}
        </a>
        {o.source && <a href={o.source} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-1 py-1.5 text-[12.5px] font-semibold text-primary-700 hover:underline">{T('উৎস', 'Source')}<ExternalLink size={12} /></a>}
      </div>
    </li>
  );
}
