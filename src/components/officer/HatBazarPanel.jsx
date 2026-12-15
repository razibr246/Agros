// হাট-বাজার ও দর: every hat and bazar of an upazila, union by union, as the government portals list them, beside
// the farm-product prices the district's DAM office posted that day. Rules in engine/hatBazar.js; data from
// scripts/fetch/hat-bazars.mjs and dam-district-prices.mjs. What the officer adds (a market the portal misses, a
// price seen at a hat) is theirs: kept on this device only and tagged OWN.
import { useEffect, useMemo, useState } from 'react';
import { MapPin, Search, Store, ExternalLink, Plus, X, TrendingUp, TrendingDown, Minus, AlertTriangle, Landmark, NotebookPen, Trash2, CalendarDays, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Badge, Button, Input, Select, Note, Tags } from '../ui';
import { UPAZILAS } from '../../data/upazilas';
import { STORAGE_PREFIX } from '../../config/brand';
import { hatBazarsOf, farmPrices, matchesMarket, officeMarket, priceNote, HATS_RETRIEVED } from '../../engine/hatBazar';
import { weeklyPriceReport } from '../../engine/farmerHatBazar';
import { num, bnDigits, iso, todayDhaka } from '../../engine/dates';

const STATUS = {
  listed: { bn: 'পোর্টালে তালিকা আছে', en: 'Listed on its portal', tone: 'green' },
  empty: { bn: 'পোর্টালে তালিকা নেই', en: 'Portal lists none', tone: 'amber' },
  'no-portal': { bn: 'পোর্টাল পাওয়া যায়নি', en: 'No portal found', tone: 'slate' },
  unreachable: { bn: 'পোর্টাল খোলেনি', en: 'Portal did not open', tone: 'slate' },
  unverified: { bn: 'পোর্টাল মেলেনি', en: 'Portal not matched', tone: 'slate' },
};
const AGE = {
  fresh: { bn: 'আজকের/গতকালের', en: 'Current', tone: 'green' },
  old: { bn: 'কয়েক দিন আগের', en: 'A few days old', tone: 'amber' },
  stale: { bn: 'পুরনো তালিকা', en: 'Out of date', tone: 'red' },
  undated: { bn: 'তারিখ দেওয়া নেই', en: 'No date given', tone: 'amber' },
};
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or blocked */ } };
const host = (u) => { try { return new URL(u).host; } catch { return u; } };

export default function HatBazarPanel() {
  const { s, T, L } = useStore(); const lang = s.lang;
  const [upz, setUpz] = useState(() => (UPAZILAS[s.officerUpazila] ? s.officerUpazila : 'dhamrai'));
  const [q, setQ] = useState('');
  const [pick, setPick] = useState(null); // market id
  const [adding, setAdding] = useState(false);
  const KEY = `${STORAGE_PREFIX}:hats:${upz}`;
  const [own, setOwn] = useState(() => load(KEY, { markets: [], prices: [], complaints: [] }));
  useEffect(() => {
    const sync = () => setOwn(load(KEY, { markets: [], prices: [], complaints: [] }));
    sync();
    setPick(null);
    setQ('');
    window.addEventListener('agros:hats-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('agros:hats-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [KEY]);
  const keep = (next) => {
    const normalized = { markets: [], prices: [], complaints: [], ...next };
    setOwn(normalized);
    save(KEY, normalized);
    try { window.dispatchEvent(new CustomEvent('agros:hats-updated', { detail: { key: KEY } })); } catch { /* ignore */ }
  };

  const data = useMemo(() => hatBazarsOf(upz), [upz]);
  const prices = useMemo(() => farmPrices(upz), [upz]);
  const farmerWeekly = useMemo(() => weeklyPriceReport(own.prices || [], iso(todayDhaka())), [own.prices]);
  const farmerComplaints = own.complaints || [];
  const n = (x) => num(x, lang);
  if (!data) return null;

  const ownBy = (unionId) => own.markets.filter((m) => (m.unionId ?? null) === unionId);
  const all = [...data.unions.flatMap((u) => u.markets), ...data.unplaced, ...own.markets];
  const picked = all.find((m) => m.id === pick) ?? null;
  const mine = upz === s.officerUpazila ? s.officerUnion : null;
  const unionsShown = [...data.unions].sort((a, b) => (b.id === mine) - (a.id === mine))
    .map((u) => ({ ...u, list: [...u.markets, ...ownBy(u.id)].filter((m) => matchesMarket(m, q) || (q && matchesMarket({ name: u.name.bn }, q))) }))
    .filter((u) => !q || u.list.length);
  const unplaced = [...data.unplaced, ...ownBy(null)].filter((m) => matchesMarket(m, q));
  const listed = data.unions.filter((u) => u.markets.length).length;
  const place = UPAZILAS[upz];

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-primary-900 via-primary-800 to-primary-700 p-5 text-white sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[12.5px] font-bold uppercase tracking-wider text-primary-200">{T('হাট-বাজার ও দর', 'Hats, bazars and prices')}</p>
              <h2 className="mt-1 font-display text-[24px] font-extrabold leading-tight sm:text-[28px]">{T(`${place.name.bnOf} হাট-বাজার, ইউনিয়ন অনুযায়ী`, `${place.name.en}’s markets, union by union`)}</h2>
              <p className="mt-1.5 max-w-2xl text-[14px] text-primary-100">{T('নাম উপজেলা ও ইউনিয়ন পোর্টাল যেমন লিখেছে তেমন; কোন ইউনিয়নে, তা শুধু উৎস বললেই। দর জেলার কৃষি বিপণন অফিসের আজকের তালিকা থেকে।', 'Names as the upazila and union portals write them; a union only where the source says so. Prices from the district agricultural marketing office’s daily list.')}</p>
            </div>
            <label className="min-w-[200px]">
              <span className="mb-1 block text-[12.5px] font-semibold text-primary-100">{T('উপজেলা', 'Upazila')}</span>
              <Select value={upz} onChange={(e) => setUpz(e.target.value)} aria-label={T('উপজেলা বাছুন', 'Choose upazila')}>
                {Object.values(UPAZILAS).map((u) => <option key={u.id} value={u.id}>{L(u.name)} · {L(u.district)}</option>)}
              </Select>
            </label>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              [n(data.total), T('হাট-বাজার', 'markets')],
              [n(data.hats), T('নামে "হাট"', 'named “hat”')],
              [`${n(listed)}/${n(data.unions.length)}`, T('ইউনিয়নে তালিকা পাওয়া গেছে', 'unions with a list')],
              [prices ? n(prices.count) : '–', T('পণ্যের জেলা দর', 'district prices')],
            ].map(([v, l]) => (
              <div key={l} className="rounded-2xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/15">
                <p className="font-display text-[22px] font-extrabold tabular-nums">{v}</p>
                <p className="text-[12.5px] text-primary-100">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('হাট, বাজার বা ইউনিয়ন খুঁজুন', 'Search a hat, bazar or union')} className="pl-10" />
            </div>
            <Button variant="secondary" onClick={() => setAdding((v) => !v)}><Plus size={16} />{T('পোর্টালে নেই এমন বাজার যোগ করুন', 'Add a market the portal misses')}</Button>
          </div>
          {adding && <AddMarket upz={upz} own={own} onAdd={(m) => { keep({ ...own, markets: [...own.markets, m] }); setAdding(false); setPick(m.id); }} onClose={() => setAdding(false)} />}
          {data.keptFrom && <Note tone="gold">{T(`আজ পোর্টাল ঠিকমতো খোলেনি; তালিকা ${bnDigits(data.keptFrom)} তারিখে পড়া।`, `The portals did not open properly today; this list was read on ${data.keptFrom}.`)}</Note>}

          <div className="grid gap-3 sm:grid-cols-2">
            {unionsShown.map((u) => (
              <Card key={u.id} className={`p-4 ${u.id === mine ? 'ring-2 ring-primary-400' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 font-display text-[17px] font-bold text-ink"><MapPin size={16} className="text-primary-600" />{T(`${u.name.bn} ইউনিয়ন`, `${u.name.en} union`)}</h3>
                    <p className="mt-0.5 text-[12.5px] text-muted">{u.id === mine && <b className="text-primary-700">{T('আপনার ইউনিয়ন · ', 'Your union · ')}</b>}{u.list.length ? T(`${n(u.list.length)}টি হাট-বাজার`, `${u.list.length} market${u.list.length === 1 ? '' : 's'}`) : T('এখানে কোনো নাম নেই', 'No names here')}</p>
                  </div>
                  <Badge tone={u.markets.length ? 'green' : (STATUS[u.status]?.tone ?? 'slate')}>{L(u.markets.length ? STATUS.listed : (STATUS[u.status] ?? STATUS['no-portal']))}</Badge>
                </div>
                {u.list.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {u.list.map((m) => <Chip key={m.id} m={m} on={pick === m.id} onClick={() => setPick(pick === m.id ? null : m.id)} obs={own.prices.filter((p) => p.marketId === m.id).length} />)}
                  </div>
                )}
                {!u.markets.length && u.portal && <a href={`https://${u.portal}/`} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary-700 hover:underline">{u.portal}<ExternalLink size={12} /></a>}
              </Card>
            ))}
          </div>

          {unplaced.length > 0 && (
            <Card className="p-4">
              <h3 className="font-display text-[16px] font-bold text-ink">{T('ইউনিয়ন উল্লেখ নেই', 'Union not stated')}</h3>
              <p className="mt-0.5 text-[12.5px] text-muted">{T('উপজেলার তালিকায় আছে, কিন্তু কোন ইউনিয়নে তা লেখা নেই; অনুমানে বসানো হয়নি।', 'On the upazila’s list without a union; not placed by guesswork.')}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">{unplaced.map((m) => <Chip key={m.id} m={m} on={pick === m.id} onClick={() => setPick(pick === m.id ? null : m.id)} obs={own.prices.filter((p) => p.marketId === m.id).length} />)}</div>
            </Card>
          )}
          {q && !unionsShown.length && !unplaced.length && <Note>{T('এই নামে কিছু মেলেনি। পোর্টালে না থাকলে উপরের বোতাম দিয়ে যোগ করুন।', 'Nothing matches. If the portal misses it, add it with the button above.')}</Note>}

          <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
            <Landmark size={14} />{T(`উৎস: ${data.portal} ও ইউনিয়ন পোর্টাল; পড়া হয়েছে ${bnDigits(HATS_RETRIEVED)}`, `Source: ${data.portal} and union portals; read ${HATS_RETRIEVED}`)} <Tags list={['RECORD']} />
          </p>
        </div>

        <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {picked && <MarketCard m={picked} upz={upz} own={own} keep={keep} onClose={() => setPick(null)} unionName={data.unions.find((u) => u.id === picked.unionId)?.name} />}
          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 font-display text-[17px] font-bold text-ink">
                <CalendarDays size={16} className="text-sky-600" />
                {T('কৃষকের সাপ্তাহিক দর রিপোর্ট', 'Farmer Weekly Price Report')}
              </h3>
              <Badge tone="green">{T(`${n(farmerWeekly.length)} পণ্য`, `${farmerWeekly.length} items`)}</Badge>
            </div>
            <p className="mt-1 text-[12px] text-muted">{T('কৃষক পাতা থেকে ডেইলি দর দিলে এখানে স্বয়ংক্রিয়ভাবে ৭ দিনের রিপোর্ট তৈরি হয়।', 'Auto-updated weekly summary from farmer daily price submissions.')}</p>
            {farmerWeekly.length === 0 ? (
              <p className="mt-2.5 text-[12.5px] text-muted">{T('এই সপ্তাহে এখনো কোনো কৃষক-প্রদত্ত দর আসেনি।', 'No farmer price submissions this week yet.')}</p>
            ) : (
              <div className="mt-2.5 space-y-1.5">
                {farmerWeekly.map((w) => (
                  <div key={`${w.crop}-${w.unit}`} className="flex items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-1.5 text-[12.5px] ring-1 ring-border">
                    <span className="font-semibold text-ink">{w.crop} <span className="text-[11px] font-normal text-muted">({n(w.count)})</span></span>
                    <span className="font-bold tabular text-primary-800">৳{n(w.minTk)}–{n(w.maxTk)} · {T('গড়', 'avg')} ৳{n(w.avgTk)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 font-display text-[17px] font-bold text-ink">
                <AlertTriangle size={16} className="text-coral-500" />
                {T('কৃষকের বাজার অভিযোগ', 'Farmer Market Complaints')}
              </h3>
              <Badge tone={farmerComplaints.some((c) => c.status !== 'resolved') ? 'amber' : 'green'}>
                {n(farmerComplaints.filter((c) => c.status !== 'resolved').length)} {T('খোলা', 'open')}
              </Badge>
            </div>
            {farmerComplaints.length === 0 ? (
              <p className="mt-2 text-[12.5px] text-muted">{T('কোনো বাজার অভিযোগ জমা নেই।', 'No market complaints submitted.')}</p>
            ) : (
              <div className="mt-2.5 max-h-60 space-y-2 overflow-y-auto pr-1">
                {farmerComplaints.map((c) => (
                  <div key={c.id} className="rounded-xl bg-white/80 p-2.5 text-[12.5px] ring-1 ring-border">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-bold text-ink">{c.marketName} · {T(c.typeBn, c.typeEn)}</span>
                      {c.status === 'resolved' ? (
                        <Badge tone="green"><CheckCircle2 size={11} className="mr-1 inline" />{T('সমাধান', 'Resolved')}</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() => keep({ ...own, complaints: farmerComplaints.map((x) => (x.id === c.id ? { ...x, status: 'resolved' } : x)) })}
                          className="rounded-full bg-primary-700 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-primary-800 cursor-pointer"
                        >
                          {T('সমাধান করুন', 'Resolve')}
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-muted">{c.detail}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{c.farmerName} · {bnDigits(c.date)}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <PricesCard prices={prices} />
        </div>
      </div>
    </div>
  );
}

function Chip({ m, on, onClick, obs }) {
  const hat = /হাট/u.test(m.name);
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[13.5px] font-semibold ring-1 transition ${on ? 'bg-primary-700 text-white ring-primary-700' : m.own ? 'bg-lime-50 text-lime-900 ring-lime-300 hover:bg-lime-100' : hat ? 'bg-amber-50 text-amber-900 ring-amber-200 hover:bg-amber-100' : 'bg-white text-ink ring-border hover:bg-primary-50'}`}>
      <Store size={12} className="opacity-70" />{m.name}{obs > 0 && <span className={`ml-0.5 rounded-full px-1.5 text-[11px] ${on ? 'bg-white/20' : 'bg-primary-100 text-primary-800'}`}>{obs}</span>}
    </button>
  );
}

function AddMarket({ upz, own, onAdd, onClose }) {
  const { T } = useStore();
  const [f, setF] = useState({ name: '', unionId: '', days: '' });
  const [why, setWhy] = useState(null);
  const WHY = { name: T('নাম লিখুন', 'Write the name'), union: T('ইউনিয়ন মেলেনি', 'Unknown union'), duplicate: T('এই নাম এই ইউনিয়নে আগেই আছে', 'Already listed in this union') };
  const submit = (e) => { e.preventDefault(); const r = officeMarket(f, upz, own.markets); if (!r.ok) { setWhy(r.why); return; } onAdd(r.market); };
  return (
    <Card className="p-4 ring-2 ring-lime-300">
      <form onSubmit={submit} className="grid gap-2.5 sm:grid-cols-[1.3fr_1fr_1fr_auto] sm:items-end">
        <label><span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('হাট বা বাজারের নাম', 'Name of the hat or bazar')}</span><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={T('যেমন: ওয়াশি বাজার', 'e.g. Washi bazar')} autoFocus /></label>
        <label><span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('ইউনিয়ন', 'Union')}</span>
          <Select value={f.unionId} onChange={(e) => setF({ ...f, unionId: e.target.value })}>
            <option value="">{T('জানা নেই', 'Not known')}</option>
            {hatBazarsOf(upz).unions.map((u) => <option key={u.id} value={u.id}>{T(u.name.bn, u.name.en)}</option>)}
          </Select></label>
        <label><span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('হাটবার (ঐচ্ছিক)', 'Hat days (optional)')}</span><Input value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} placeholder={T('যেমন: শনি ও মঙ্গল', 'e.g. Sat and Tue')} /></label>
        <div className="flex gap-2"><Button type="submit"><Plus size={16} />{T('যোগ', 'Add')}</Button><Button variant="ghost" onClick={onClose} aria-label={T('বন্ধ', 'Close')}><X size={16} /></Button></div>
      </form>
      {why && <p className="mt-2 text-[13px] font-semibold text-red-700">{WHY[why]}</p>}
      <p className="mt-2 text-[12.5px] text-muted">{T('শুধু এই ডিভাইসে থাকে, অফিসের লেখা হিসেবে দেখায়; পোর্টালের তালিকা বদলায় না।', 'Kept on this device only and shown as the office’s entry; the portal list is not changed.')} <Tags list={['OWN']} /></p>
    </Card>
  );
}

function MarketCard({ m, upz, own, keep, onClose, unionName }) {
  const { s, T, L } = useStore(); const lang = s.lang;
  const [f, setF] = useState({ item: '', low: '', high: '', unit: 'প্রতি কেজি' });
  const [why, setWhy] = useState(null);
  const notes = own.prices.filter((p) => p.marketId === m.id).sort((a, b) => b.date.localeCompare(a.date));
  const add = (e) => { e.preventDefault(); const r = priceNote({ ...f, marketId: m.id }); if (!r.ok) { setWhy(r.why); return; } keep({ ...own, prices: [...own.prices, r.obs] }); setF({ ...f, item: '', low: '', high: '' }); setWhy(null); };
  const facts = [
    [T('ইউনিয়ন', 'Union'), unionName ? T(`${unionName.bn} ইউনিয়ন`, `${unionName.en} union`) : (m.unionText || T('উল্লেখ নেই', 'Not stated'))],
    [T('ঠিকানা', 'Address'), m.address], [T('ইজারা মূল্য (টাকা)', 'Lease value (taka)'), m.lease], [T('আয়তন', 'Area'), m.area],
    [T('পরিচালনা', 'Managed by'), m.managedBy], [T('চান্দিনা ভিটি', 'Stall plots'), m.stalls], [T('হাটবার', 'Hat days'), m.days],
  ].filter(([, v]) => v && String(v).trim() && v !== '0');
  return (
    <Card className="p-4 ring-2 ring-primary-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-bold uppercase tracking-wider text-primary-700">{/হাট/u.test(m.name) ? T('হাট', 'Hat') : T('বাজার', 'Bazar')}{m.own && ` · ${T('অফিসের যোগ', 'Added by the office')}`}</p>
          <h3 className="font-display text-[20px] font-extrabold text-ink">{m.name}</h3>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted hover:bg-black/5" aria-label={T('বন্ধ', 'Close')}><X size={18} /></button>
      </div>
      <dl className="mt-2 space-y-1 text-[13.5px]">
        {facts.map(([k, v]) => <div key={k} className="flex gap-2"><dt className="w-28 shrink-0 text-muted">{k}</dt><dd className="font-medium text-ink">{v}</dd></div>)}
      </dl>
      {m.sources?.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px]">
          {m.sources.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline">{host(u)}<ExternalLink size={11} /></a>)}
          <Tags list={['RECORD']} />
        </div>
      )}
      {m.own && <button type="button" onClick={() => { keep({ markets: own.markets.filter((x) => x.id !== m.id), prices: own.prices.filter((p) => p.marketId !== m.id) }); onClose(); }} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-red-700 hover:underline"><Trash2 size={13} />{T('মুছুন', 'Remove')}</button>}

      <div className="mt-4 border-t border-border pt-3">
        <h4 className="flex items-center gap-1.5 text-[14px] font-bold text-ink"><NotebookPen size={15} />{T('এই হাটে দেখা দর', 'Prices seen at this market')}</h4>
        <form onSubmit={add} className="mt-2 grid grid-cols-[1.4fr_.8fr_.8fr] gap-1.5">
          <Input value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} placeholder={T('পণ্য (যেমন আলু)', 'Product (e.g. potato)')} className="h-10 text-[14px]" />
          <Input value={f.low} onChange={(e) => setF({ ...f, low: e.target.value })} inputMode="decimal" placeholder={T('সর্বনিম্ন ৳', 'Low ৳')} className="h-10 text-[14px]" />
          <Input value={f.high} onChange={(e) => setF({ ...f, high: e.target.value })} inputMode="decimal" placeholder={T('সর্বোচ্চ ৳', 'High ৳')} className="h-10 text-[14px]" />
          <Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} className="col-span-2 h-10 text-[14px]">
            {['প্রতি কেজি', 'প্রতি মণ', 'প্রতি হালি', 'প্রতিটি', 'প্রতি লিটার'].map((u) => <option key={u}>{u}</option>)}
          </Select>
          <Button type="submit" className="h-10"><Plus size={15} />{T('রাখুন', 'Save')}</Button>
        </form>
        {why && <p className="mt-1.5 text-[12.5px] font-semibold text-red-700">{why === 'price' ? T('দর ঠিক নেই (সর্বনিম্ন ≤ সর্বোচ্চ)', 'Check the price (low ≤ high)') : T('পণ্যের নাম লিখুন', 'Write the product')}</p>}
        {notes.length > 0 && (
          <ul className="mt-2 divide-y divide-border text-[13.5px]">
            {notes.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                <span><b>{p.item}</b> · ৳{num(p.low, lang)}{p.high !== p.low && `–${num(p.high, lang)}`} <span className="text-muted">{p.unit}</span></span>
                <span className="flex items-center gap-1.5 text-[12px] text-muted">{bnDigits(p.date)}<button type="button" onClick={() => keep({ ...own, prices: own.prices.filter((x) => x.id !== p.id) })} aria-label={T('মুছুন', 'Remove')} className="rounded p-0.5 hover:bg-black/5"><Trash2 size={13} /></button></span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1.5 text-[12px] text-muted">{T('অফিসের নিজের লেখা, এই ডিভাইসে থাকে।', 'The office’s own notes, kept on this device.')} <Tags list={['OWN']} /></p>
      </div>
    </Card>
  );
}

function PricesCard({ prices }) {
  const { s, T, L } = useStore(); const lang = s.lang;
  const [open, setOpen] = useState('rice');
  if (!prices) return <Note>{T('এই জেলার দর পাওয়া যায়নি।', 'No prices for this district.')}</Note>;
  const age = AGE[prices.age.level];
  const arrow = (t) => (t === '▲' ? <TrendingUp size={13} className="text-red-600" /> : t === '▼' ? <TrendingDown size={13} className="text-emerald-600" /> : t === '≃' ? <Minus size={13} className="text-muted" /> : null);
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-display text-[17px] font-bold text-ink">{T('কৃষিপণ্যের খুচরা দর, জেলা', 'Farm product retail prices, district')}</h3>
          <p className="text-[12.5px] text-muted">{prices.date ? T(`${bnDigits(prices.date)} তারিখের তালিকা`, `List of ${prices.date}`) : T('অফিস তারিখ দেয়নি', 'The office gave no date')}{prices.age.days != null && ` · ${T(`${num(prices.age.days, lang)} দিন আগে`, `${prices.age.days} day${prices.age.days === 1 ? '' : 's'} ago`)}`}</p>
        </div>
        <Badge tone={age.tone}>{L(age)}</Badge>
      </div>
      {prices.age.level === 'stale' && <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-red-50 p-2 text-[12.5px] text-red-800"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{T('জেলা অফিস এক সপ্তাহের বেশি তালিকা হালনাগাদ করেনি; আজকের দর ধরে নেবেন না।', 'The district office has not updated its list for over a week; do not take these as today’s prices.')}</p>}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {prices.groups.map((g) => (
          <button key={g.id} type="button" onClick={() => setOpen(g.id)} aria-pressed={open === g.id}
            className={`rounded-full px-2.5 py-1 text-[12.5px] font-bold ring-1 ${open === g.id ? 'bg-primary-700 text-white ring-primary-700' : 'bg-white text-ink ring-border hover:bg-primary-50'}`}>{L(g.label)} <span className="opacity-70">{num(g.items.length, lang)}</span></button>
        ))}
      </div>
      <ul className="mt-2 divide-y divide-border">
        {(prices.groups.find((g) => g.id === open) ?? prices.groups[0]).items.map((it) => (
          <li key={it.said} className="flex items-center justify-between gap-3 py-1.5 text-[13.5px]" title={it.said}>
            <span className="min-w-0 text-ink">{it.name.replace(/\s*\((প্রতি|১|৪|প্র)[^)]*\)\s*$/u, '').replace(/\s*-\s*$/u, '')}</span>
            <span className="flex shrink-0 items-center gap-1 font-bold tabular-nums text-ink">৳{num(it.low, lang)}{it.high !== it.low && `–${num(it.high, lang)}`}<span className="text-[11.5px] font-medium text-muted">{it.unit ?? ''}</span>{arrow(it.trend)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[12px] text-muted">{T('জেলার দর, কোনো একটি হাটের নয়; নাম ও সংখ্যা অফিস যেমন লিখেছে। ▲ বেড়েছে ▼ কমেছে।', 'District prices, not one hat’s; names and numbers as the office wrote them. ▲ up ▼ down.')}</p>
      <a href={prices.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-primary-700 hover:underline">{prices.office}<ExternalLink size={12} /></a> <Tags list={['RECORD']} />
    </Card>
  );
}
