// Farmer Hat-Bazar: local markets from the Officer's upazila/union portals, daily farm-product price updates
// (syncing automatically to Officer Bazar Trade & 7-day weekly summary), DAM district reference prices,
// market complaints (synced to Officer Bazar Trade & Officer Requests), and marginal-farmer links.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Store, MapPin, TrendingUp, AlertTriangle, CheckCircle2, CalendarDays,
  Snowflake, Truck, ShoppingBag, LifeBuoy, Send, Search, ArrowRight,
} from 'lucide-react';
import { useStore } from '../../store';
import { Card, Badge, Button, Input, Select, Note, PageHeader, Tags } from '../../components/ui';
import { STORAGE_PREFIX } from '../../config/brand';
import { hatBazarsOf, farmPrices, matchesMarket } from '../../engine/hatBazar';
import {
  COMMON_FARM_ITEMS,
  COMPLAINT_TYPES,
  normalizeFarmerPrice,
  weeklyPriceReport,
  normalizeMarketComplaint,
  compareWithDam,
} from '../../engine/farmerHatBazar';
import { num, bnDigits, iso, todayDhaka } from '../../engine/dates';
import FairPriceGuardCard from '../../components/farmer/FairPriceGuardCard';
import InputPriceReportCard from '../../components/farmer/InputPriceReportCard';
import BreakEvenCard from '../../components/shared/BreakEvenCard';

const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    window.dispatchEvent(new CustomEvent('agros:hats-updated', { detail: { key: k } }));
  } catch { /* ignore */ }
};

export default function FarmerHatBazar() {
  const { s, dispatch, T, L, farmer, upazila, union, toast } = useStore();
  const lang = s.lang;
  const upz = upazila.id;
  const KEY = `${STORAGE_PREFIX}:hats:${upz}`;
  const todayIso = iso(todayDhaka());

  const [own, setOwn] = useState(() => load(KEY, { markets: [], prices: [], complaints: [] }));
  useEffect(() => {
    const refresh = () => setOwn(load(KEY, { markets: [], prices: [], complaints: [] }));
    refresh();
    const onEvt = () => refresh();
    window.addEventListener('agros:hats-updated', onEvt);
    window.addEventListener('storage', onEvt);
    return () => {
      window.removeEventListener('agros:hats-updated', onEvt);
      window.removeEventListener('storage', onEvt);
    };
  }, [KEY]);

  const keep = (next) => {
    const normalized = { markets: [], prices: [], complaints: [], ...next };
    setOwn(normalized);
    save(KEY, normalized);
  };

  const data = useMemo(() => hatBazarsOf(upz), [upz]);
  const dam = useMemo(() => farmPrices(upz), [upz]);

  const allMarkets = useMemo(() => {
    if (!data) return own.markets || [];
    return [...data.unions.flatMap((u) => u.markets), ...data.unplaced, ...(own.markets || [])];
  }, [data, own.markets]);

  const myUnionMarkets = useMemo(() => {
    if (!data) return [];
    const u = data.unions.find((x) => x.id === union.id);
    const ownInUnion = (own.markets || []).filter((m) => m.unionId === union.id);
    return [...(u?.markets || []), ...ownInUnion];
  }, [data, union.id, own.markets]);

  const [q, setQ] = useState('');
  const defaultMarket = myUnionMarkets[0] || allMarkets[0] || null;
  const [marketName, setMarketName] = useState(() => defaultMarket?.name || '');
  useEffect(() => {
    if (!marketName && defaultMarket?.name) setMarketName(defaultMarket.name);
  }, [defaultMarket?.name, marketName]);

  const [crop, setCrop] = useState(COMMON_FARM_ITEMS[0].bn);
  const [unit, setUnit] = useState('kg');
  const [priceTk, setPriceTk] = useState('');
  const [priceErr, setPriceErr] = useState(null);

  const [compType, setCompType] = useState(COMPLAINT_TYPES[0].id);
  const [compMarket, setCompMarket] = useState(() => defaultMarket?.name || '');
  const [compDetail, setCompDetail] = useState('');
  const [compErr, setCompErr] = useState(null);

  const weekly = useMemo(() => weeklyPriceReport(own.prices || [], todayIso), [own.prices, todayIso]);
  const damMatch = useMemo(() => compareWithDam(priceTk, dam, crop), [priceTk, dam, crop]);
  const n = (x) => num(x, lang);

  const submitPrice = (e) => {
    e.preventDefault();
    const m = allMarkets.find((x) => x.name === marketName);
    const res = normalizeFarmerPrice(
      { crop, priceTk, unit, marketId: m?.id || null, marketName, unionId: m?.unionId || union.id },
      upz,
      farmer,
      todayIso,
    );
    if (!res.ok) {
      setPriceErr(res.why);
      return;
    }
    setPriceErr(null);
    keep({ ...own, prices: [res.entry, ...(own.prices || [])] });
    setPriceTk('');
    toast?.(T('আজকের দাম যুক্ত হয়েছে ও অফিসারের হাট-বাজারে পাঠানো হয়েছে।', 'Today’s price saved and synced to the officer’s Bazar desk.'));
  };

  const submitComplaint = (e) => {
    e.preventDefault();
    const res = normalizeMarketComplaint(
      { marketName: compMarket || marketName, typeId: compType, detail: compDetail, unionId: union.id },
      upz,
      farmer,
      todayIso,
    );
    if (!res.ok) {
      setCompErr(res.why);
      return;
    }
    setCompErr(null);
    keep({ ...own, complaints: [res.complaint, ...(own.complaints || [])] });
    dispatch({ type: 'addRequest', req: res.request });
    setCompDetail('');
    toast?.(T('আপনার বাজার অভিযোগ অফিসারের কাছে পাঠানো হয়েছে।', 'Your market complaint has been sent to the agriculture officer.'));
  };

  const filteredUnions = useMemo(() => {
    if (!data) return [];
    const mineFirst = [...data.unions].sort((a, b) => (b.id === union.id) - (a.id === union.id));
    return mineFirst
      .map((u) => ({
        ...u,
        list: [...u.markets, ...(own.markets || []).filter((m) => m.unionId === u.id)].filter((m) => matchesMarket(m, q) || (q && matchesMarket({ name: u.name.bn }, q))),
      }))
      .filter((u) => !q || u.list.length);
  }, [data, union.id, own.markets, q]);

  const farmerRecentPrices = (own.prices || []).filter((p) => p.source === 'FARMER').slice(0, 8);
  const myComplaints = (own.complaints || []).slice(0, 6);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={T('প্রান্তিক কৃষকের বাজার · অফিসারের সাথে যুক্ত', 'Farmer Hat-Bazar · Synced with Officer')}
        title={T(`${L(upazila.name)} হাট-বাজার ও আজকের দর`, `${L(upazila.name)} Hat-Bazar & Daily Prices`)}
        subtitle={T('আপনার ইউনিয়নের সব হাট-বাজার, জেলার সরকারি দর, আজকের ফসলের দাম আপডেট (অফিসারের কাছে সাপ্তাহিক রিপোর্টসহ) এবং বাজার অভিযোগ—সব এক জায়গায়।', 'Your union markets, district DAM reference prices, daily crop price updates (with automatic weekly reports to your officer), and market complaints.')}
        tags={['RECORD', 'OWN']}
      />

      {/* Quick Marginal Farmer Actions */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/desk/coldstore" className="surface-card lift rounded-2xl p-4 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-700"><Snowflake size={19} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-ink">{T('হিমাগারে জায়গা', 'Cold Storage')}</div>
            <div className="text-[12px] text-muted">{T('ন্যায্য দাম না পেলে রাখুন', 'Store if market price dips')}</div>
          </div>
          <ArrowRight size={15} className="text-muted" />
        </Link>
        <Link to="/desk/driver" className="surface-card lift rounded-2xl p-4 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-paddy-100 text-paddy-700"><Truck size={19} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-ink">{T('যৌথ ট্রাক বুকিং', 'Pooled Truck')}</div>
            <div className="text-[12px] text-muted">{T('কম খরচে বড় হাটে পাঠান', 'Share freight to big hats')}</div>
          </div>
          <ArrowRight size={15} className="text-muted" />
        </Link>
        <Link to="/buyer" className="surface-card lift rounded-2xl p-4 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-100 text-primary-800"><ShoppingBag size={19} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-ink">{T('সরাসরি ক্রেতা বাজার', 'Direct Buyer Market')}</div>
            <div className="text-[12px] text-muted">{T('মধ্যস্বত্বভোগী ছাড়া বিক্রি', 'Sell without middlemen')}</div>
          </div>
          <ArrowRight size={15} className="text-muted" />
        </Link>
        <Link to="/farmer/help" className="surface-card lift rounded-2xl p-4 flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-coral-100 text-coral-600"><LifeBuoy size={19} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-ink">{T('কৃষি অফিসারের সহায়তা', 'Officer Help')}</div>
            <div className="text-[12px] text-muted">{T('সরাসরি কল বা বার্তা', 'Direct call or message')}</div>
          </div>
          <ArrowRight size={15} className="text-muted" />
        </Link>
      </div>

      {/* Main 2-Column Workspace: Daily Price Update + Complaint | Weekly Officer Report + DAM Prices */}
      <div className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <div className="space-y-5">
          {/* 1. Daily Price Update */}
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[18px] font-bold">
              <TrendingUp size={19} className="text-primary-700" aria-hidden />
              {T('আজকের বাজার দর আপডেট করুন', 'Update Today’s Hat-Bazar Price')}
              <Tags list={['OWN']} />
            </h2>
            <p className="mt-1 text-[13.5px] text-muted">
              {T('আজ হাটে আম, পিঁয়াজ, আলু বা ধান কত দরে বিক্রি হচ্ছে লিখুন—এটি সরাসরি উপজেলা অফিসারের হাট-বাজার ও সাপ্তাহিক রিপোর্টে যোগ হবে।', 'Log today’s selling price (Mango, Onion, Potato, Paddy, etc.)—this syncs directly to your officer’s Bazar desk & weekly report.')}
            </p>

            {/* Quick Crop Chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {COMMON_FARM_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setCrop(T(item.bn, item.en)); setUnit(item.unitEn === 'maund' ? 'maund' : 'kg'); }}
                  className={`rounded-full px-3 py-1 text-[12.5px] font-semibold ring-1 transition cursor-pointer ${crop === item.bn || crop === item.en ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white text-ink ring-border hover:bg-primary-50'}`}
                >
                  {T(item.bn, item.en)}
                </button>
              ))}
            </div>

            <form onSubmit={submitPrice} className="mt-4 grid gap-3 sm:grid-cols-2">
              <label>
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('হাট বা বাজার', 'Hat or bazar')}</span>
                <Select value={marketName} onChange={(e) => setMarketName(e.target.value)}>
                  {allMarkets.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
                  <option value={T('স্থানীয় হাট', 'Local hat')}>{T('অন্য স্থানীয় হাট', 'Other local hat')}</option>
                </Select>
              </label>
              <label>
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('ফসল / পণ্য', 'Crop / product')}</span>
                <Input value={crop} onChange={(e) => setCrop(e.target.value)} placeholder={T('যেমন: আম, পিঁয়াজ', 'e.g. Mango, Onion')} />
              </label>
              <label>
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('আজকের দর (টাকা)', 'Today’s price (Tk)')}</span>
                <Input type="number" min="1" step="1" value={priceTk} onChange={(e) => setPriceTk(e.target.value)} placeholder="120" />
              </label>
              <label>
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('একক', 'Unit')}</span>
                <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
                  <option value="kg">{T('প্রতি কেজি (৳/কেজি)', 'Per kg (Tk/kg)')}</option>
                  <option value="maund">{T('প্রতি মণ (৳/মণ)', 'Per maund (Tk/maund)')}</option>
                </Select>
              </label>
              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
                {priceErr && <span className="text-[13px] font-semibold text-red-600">{T('সঠিক ফসল, হাট ও দাম লিখুন।', 'Please enter a valid crop, market and price.')}</span>}
                <Button type="submit" className="ml-auto">
                  <Send size={15} />
                  {T('আজকের দর পাঠান', 'Submit Today’s Price')}
                </Button>
              </div>
            </form>

            {damMatch && (
              <Note tone={damMatch.verdict === 'below' ? 'warn' : damMatch.verdict === 'above' ? 'ok' : 'info'} className="mt-3">
                {damMatch.verdict === 'below'
                  ? T(`সতর্কতা: জেলার সরকারি গড় দরের (৳${n(damMatch.damMid)}) চেয়ে আপনার দামে ${n(Math.abs(damMatch.diffPct))}% কম পাওয়া যাচ্ছে। সরাসরি ক্রেতা বাজার বা হিমাগার দেখুন।`, `Alert: Your price is ${Math.abs(damMatch.diffPct)}% below the district DAM average (Tk ${damMatch.damMid}). Consider Direct Buyer Market or Cold Storage.`)
                  : T(`জেলার সরকারি গড় দর (৳${n(damMatch.damMid)}) অনুযায়ী দাম স্বাভাবিক/ভালো আছে (${damMatch.diffPct >= 0 ? '+' : ''}${n(damMatch.diffPct)}%)।`, `Compared to district DAM average (Tk ${damMatch.damMid}), this price looks healthy (${damMatch.diffPct >= 0 ? '+' : ''}${damMatch.diffPct}%).`)}
              </Note>
            )}

            {farmerRecentPrices.length > 0 && (
              <div className="mt-4 border-t border-border pt-3">
                <div className="text-[12px] font-bold uppercase tracking-wider text-muted">{T('সাম্প্রতিক আপনার পাঠানো দর (অফিসারের সাথে সিঙ্কড)', 'Your recent price updates (synced to officer)')}</div>
                <div className="mt-2 space-y-1.5">
                  {farmerRecentPrices.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/80 px-3 py-2 text-[13px] ring-1 ring-border">
                      <span><b>{p.crop}</b> · {p.marketName}</span>
                      <span className="flex items-center gap-2">
                        <Badge tone="green">৳{n(p.priceTk)}/{p.unit === 'maund' ? T('মণ', 'maund') : T('কেজি', 'kg')}</Badge>
                        <span className="text-[11.5px] text-muted">{bnDigits(p.date)}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* 2. Market Complaint Box */}
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[18px] font-bold">
              <AlertTriangle size={19} className="text-coral-500" aria-hidden />
              {T('হাট-বাজার অভিযোগ জানান', 'Report a Market Complaint')}
            </h2>
            <p className="mt-1 text-[13.5px] text-muted">
              {T('অতিরিক্ত খাজনা/হাসিল, ওজনে কম দেওয়া, সিন্ডিকেট বা বকেয়া টাকা না পেলে এখানে লিখুন—এটি সরাসরি উপজেলা কৃষি অফিসারের কাছে পৌঁছে যাবে।', 'Report excess toll (khajna), weight tampering, syndicates or unpaid dues—sent directly to your upazila officer.')}
            </p>
            <form onSubmit={submitComplaint} className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('কোন হাট/বাজার', 'Which market')}</span>
                  <Select value={compMarket} onChange={(e) => setCompMarket(e.target.value)}>
                    {allMarkets.map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
                    <option value={T('স্থানীয় হাট', 'Local hat')}>{T('অন্য স্থানীয় হাট', 'Other local hat')}</option>
                  </Select>
                </label>
                <label>
                  <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('অভিযোগের ধরন', 'Complaint type')}</span>
                  <Select value={compType} onChange={(e) => setCompType(e.target.value)}>
                    {COMPLAINT_TYPES.map((c) => <option key={c.id} value={c.id}>{T(c.bn, c.en)}</option>)}
                  </Select>
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-muted">{T('বিস্তারিত লিখুন', 'Details')}</span>
                <textarea
                  rows={3}
                  value={compDetail}
                  onChange={(e) => setCompDetail(e.target.value)}
                  placeholder={T('যেমন: আম বিক্রির সময় মণপ্রতি অতিরিক্ত খাজনা নেওয়া হচ্ছে…', 'e.g. Excess toll charged per maund during mango sale…')}
                  className="w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-[14px] text-ink"
                />
              </label>
              {compErr && <p className="text-[13px] font-semibold text-red-600">{T('কমপক্ষে ৫ অক্ষরের বিস্তারিত লিখুন।', 'Please write at least 5 characters explaining the issue.')}</p>}
              <Button type="submit" variant="secondary">
                <Send size={15} />
                {T('অফিসারকে অভিযোগ পাঠান', 'Send Complaint to Officer')}
              </Button>
            </form>

            {myComplaints.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-border pt-3">
                {myComplaints.map((c) => (
                  <div key={c.id} className="rounded-xl bg-white/80 p-3 text-[13px] ring-1 ring-border">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-ink">{c.marketName} · {T(c.typeBn, c.typeEn)}</span>
                      <Badge tone={c.status === 'resolved' ? 'green' : 'amber'}>
                        {c.status === 'resolved' ? T('সমাধান হয়েছে', 'Resolved') : T('অফিসারে পাঠানো', 'Sent to officer')}
                      </Badge>
                    </div>
                    <p className="mt-1 text-muted">{c.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          {/* 3. Weekly Price Report synced to Officer */}
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[18px] font-bold">
              <CalendarDays size={19} className="text-sky-600" aria-hidden />
              {T('সাপ্তাহিক বাজার দর রিপোর্ট (৭ দিন)', 'Weekly Price Report (7 Days)')}
            </h2>
            <p className="mt-1 text-[13px] text-muted">
              {T('প্রতিদিন কৃষকের দেওয়া দর থেকে স্বয়ংক্রিয়ভাবে সাপ্তাহিক সারাংশ তৈরি হয়ে অফিসারের হাট-বাজার ডেস্কে যায়।', 'Automatically aggregated from daily farmer updates and synced to the officer’s Bazar Trade desk.')}
            </p>
            {weekly.length === 0 ? (
              <Note tone="info" className="mt-3">
                {T('এখনো এই সপ্তাহের কোনো দর দেওয়া হয়নি। বাম পাশ থেকে আজকের দাম দিলে এখানে ও অফিসারের পাতায় সাপ্তাহিক রিপোর্ট দেখাবে।', 'No farmer price updates this week yet. Submit today’s price on the left to generate the live weekly report for your officer.')}
              </Note>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-left text-muted">
                      <th className="py-1.5 font-semibold">{T('পণ্য', 'Crop')}</th>
                      <th className="py-1.5 text-right font-semibold">{T('সর্বশেষ', 'Latest')}</th>
                      <th className="py-1.5 text-right font-semibold">{T('৭ দিনের গড়', '7d Avg')}</th>
                      <th className="py-1.5 text-right font-semibold">{T('তথ্য', 'Logs')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weekly.map((w) => (
                      <tr key={`${w.crop}-${w.unit}`} className="border-b border-border/50">
                        <td className="py-2 font-semibold text-ink">{w.crop} <span className="text-[11px] font-normal text-muted">({w.unit === 'maund' ? T('মণ', 'maund') : T('কেজি', 'kg')})</span></td>
                        <td className="py-2 text-right font-bold tabular">৳{n(w.latestTk)}</td>
                        <td className="py-2 text-right tabular text-muted">৳{n(w.avgTk)}</td>
                        <td className="py-2 text-right tabular">{n(w.count)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* 4. District DAM Prices */}
          {dam && (
            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[17px] font-bold">{T('জেলার সরকারি বাজার দর (DAM)', 'District DAM Reference Prices')}</h2>
                <Badge tone="green">{bnDigits(dam.date)}</Badge>
              </div>
              <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {(dam.groups?.flatMap((g) => g.items || []) || []).slice(0, 14).map((it, idx) => (
                  <div key={`${it.name}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl bg-white/75 px-3 py-1.5 text-[13px] ring-1 ring-border/70">
                    <span className="truncate font-medium text-ink">{it.name}</span>
                    <span className="shrink-0 font-bold tabular text-primary-800">৳{n(it.low)}–{n(it.high)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* 5. Local Union Markets from Officer Portal */}
          {data && (
            <Card className="p-5">
              <h2 className="flex items-center gap-2 text-[17px] font-bold">
                <MapPin size={18} className="text-primary-700" aria-hidden />
                {T(`${L(upazila.name)}-এর হাট-বাজার (${n(data.total)}টি)`, `${L(upazila.name)} Markets (${n(data.total)})`)}
              </h2>
              <div className="relative mt-2.5">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={T('হাট বা ইউনিয়ন খুঁজুন', 'Search hat or union')} className="pl-9" />
              </div>
              <div className="mt-3 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {filteredUnions.map((u) => (
                  <div key={u.id} className={`rounded-xl border p-2.5 ${u.id === union.id ? 'border-primary-300 bg-primary-50/50' : 'border-border bg-white/70'}`}>
                    <div className="text-[12.5px] font-bold text-ink">{T(`${u.name.bn} ইউনিয়ন`, `${u.name.en} union`)} {u.id === union.id && <span className="text-primary-700">· {T('আপনার', 'Yours')}</span>}</div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {u.list.length > 0 ? u.list.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => { setMarketName(m.name); setCompMarket(m.name); }}
                          className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[12px] font-medium text-ink ring-1 ring-border hover:bg-primary-50 cursor-pointer"
                        >
                          <Store size={11} className="text-primary-700" />
                          {m.name}
                        </button>
                      )) : <span className="text-[11.5px] text-muted">{T('তালিকা নেই', 'None listed')}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <FairPriceGuardCard localPrices={own.prices || []} />
        <InputPriceReportCard />
      </div>
      <div className="mt-5">
        <BreakEvenCard roleLabel={T('কৃষকের হিসাব', 'Farmer economics')} />
      </div>
    </div>
  );
}
