import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag, ShoppingCart, ShieldCheck, Clock, MapPin, Search,
  Warehouse, Filter, ArrowRight, Award, Users, CalendarClock, Bell,
} from 'lucide-react';
import { useStore } from '../../store';
import { usePostHarvest } from '../../context/PostHarvestContext';
import { useAccounts } from '../../accounts/AccountsProvider';
import { num } from '../../engine/dates';
import { cropImageFor } from '../../data/cropMedia';
import CropPicture from '../../components/CropPicture';
import { Card, Badge, Button } from '../../components/ui';
import { HatBazarShedArt } from '../../components/art/AgrosArt';
import MarketAuthModal from '../../components/market/MarketAuthModal';

function PriceSparkline({ farmGate, retail }) {
  const pts = [
    retail * 0.94,
    retail * 0.98,
    retail * 0.95,
    (retail + farmGate) / 2 + 2,
    farmGate * 1.08,
    farmGate * 1.03,
    farmGate,
  ];
  const min = Math.min(...pts) - 1;
  const max = Math.max(...pts) + 1;
  const w = 96;
  const h = 24;
  const d = pts
    .map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (pts.length - 1)) * w).toFixed(1)},${(h - ((v - min) / (max - min)) * h).toFixed(1)}`)
    .join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible" aria-hidden="true">
      <path d={d} fill="none" stroke="#047857" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={w} cy={h - ((farmGate - min) / (max - min)) * h} r="3" fill="#047857" />
    </svg>
  );
}

function poolFillPct(lot) {
  const seed = lot.id.split('').reduce((a, ch) => a + ch.charCodeAt(0), 0);
  return 42 + (seed % 47);
}

export default function Marketplace() {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const navigate = useNavigate();
  const { lots } = usePostHarvest();
  const { me } = useAccounts();

  const [cropFilter, setCropFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('featured');
  const [freshOnly, setFreshOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [authModal, setAuthModal] = useState({ open: false, action: 'buy', lot: null });

  const crops = useMemo(() => {
    const seen = new Map();
    for (const l of lots) {
      if (l.quantityKg > 0 && !seen.has(l.cropId)) {
        seen.set(l.cropId, l.crop);
      }
    }
    return [...seen.entries()];
  }, [lots]);

  const marketStats = useMemo(() => {
    const active = lots.filter((l) => l.quantityKg > 0);
    const totalKg = active.reduce((sum, l) => sum + l.quantityKg, 0);
    const safeCount = active.filter((l) => l.pesticideSafe).length;
    const withRetail = active.filter((l) => l.traditionalRetailPriceTk > l.farmGatePriceTk);
    const avgSavePct = withRetail.length
      ? Math.round(withRetail.reduce((sum, l) => sum + ((l.traditionalRetailPriceTk - l.farmGatePriceTk) / l.traditionalRetailPriceTk) * 100, 0) / withRetail.length)
      : 0;
    return { count: active.length, totalKg, safeCount, avgSavePct };
  }, [lots]);

  const filteredLots = useMemo(() => {
    const list = lots.filter((l) => {
      if (l.quantityKg <= 0) return false;
      if (cropFilter !== 'all' && l.cropId !== cropFilter) return false;
      if (gradeFilter !== 'all' && l.grade !== gradeFilter) return false;
      if (freshOnly && l.shelfLifeHours > 72) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${l.crop.en} ${l.crop.bn} ${l.upazila.en} ${l.upazila.bn} ${l.district.en} ${l.district.bn}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (sortBy === 'price-asc') return [...list].sort((a, b) => a.farmGatePriceTk - b.farmGatePriceTk);
    if (sortBy === 'stock-desc') return [...list].sort((a, b) => b.quantityKg - a.quantityKg);
    if (sortBy === 'fresh') return [...list].sort((a, b) => a.shelfLifeHours - b.shelfLifeHours);
    return list;
  }, [lots, cropFilter, gradeFilter, freshOnly, searchQuery, sortBy]);

  const handleCartOrBuy = (action, lot = null) => {
    if (me && me.role === 'buyer') {
      navigate('/buyer/lots');
      return;
    }
    setAuthModal({ open: true, action, lot });
  };

  return (
    <div className="page-shell pb-24 pt-[calc(var(--ag-bar-h,0px)+100px)] sm:pt-[calc(var(--ag-bar-h,0px)+118px)] space-y-8">
      {/* Header — Pure product showcase, NO account switcher or sample accounts */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-6">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="glass-pill font-mono-label inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-primary-800">
              <ShoppingBag size={14} className="text-primary-600" />
              {T('অ্যাগ্রোস মার্কেটপ্লেস · শুধু পণ্য তালিকা', 'AGROS MARKETPLACE · LIVE PRODUCT CATALOG')}
            </span>
          </div>
          <h1 className="mt-3 text-[28px] font-bold leading-tight sm:text-[38px] text-ink">
            {T('কী কী ফসল এখন ', 'See what is ')}
            <span className="em-accent ag-em-grad">{T('বিক্রি হচ্ছে', 'on sale now')}</span>
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-muted">
            {T(
              'বাংলাদেশের বিভিন্ন উপজেলা থেকে যাচাইকৃত ফসলের লট ও দাম দেখুন। কার্টে রাখতে বা কিনতে ক্লিক করলে লগ ইন বা নতুন অ্যাকাউন্ট খোলার পপআপ আসবে।',
              'Browse verified farm-gate crop lots and prices across Bangladesh. Click Cart or Buy anytime to log in or create your account.',
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <HatBazarShedArt className="hidden h-24 w-48 shrink-0 lg:block" />
          <button
            type="button"
            onClick={() => handleCartOrBuy('cart')}
            className="inline-flex h-12 items-center gap-2.5 rounded-2xl border border-primary-300 bg-white px-5 text-[14px] font-bold text-primary-900 shadow-xs transition hover:border-primary-500 hover:bg-primary-50 active:scale-[0.98] cursor-pointer"
          >
            <ShoppingCart size={18} className="text-primary-700" />
            <span>{T('কার্ট', 'Cart')}</span>
          </button>
        </div>
      </div>

      {/* Live Market Snapshot */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          [num(marketStats.count, lang), T('বিক্রিযোগ্য লট', 'Active lots')],
          [`${num(Math.round(marketStats.totalKg / 1000), lang)} t`, T('মোট মজুদ ফসল', 'Total stock')],
          [`${num(marketStats.avgSavePct, lang)}%`, T('গড় সাশ্রয় (খুচরার চেয়ে)', 'Avg savings vs retail')],
          [num(marketStats.safeCount, lang), T('নিরাপদ যাচাইকৃত লট', 'Verified safe lots')],
        ].map(([val, label]) => (
          <Card key={label} className="bg-white p-4 border border-border/80">
            <p className="font-display text-[24px] font-bold leading-none text-primary-900 tabular">{val}</p>
            <p className="mt-1 text-[12.5px] font-medium text-muted">{label}</p>
          </Card>
        ))}
      </div>

      {/* 14-Day Forward Harvest Calendar (DeHaat / Cropin / Tridge pattern) */}
      <Card className="p-4 bg-white border border-border/80 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[15px] font-bold text-ink">
            <CalendarClock size={17} className="text-primary-700" />
            {T('আগামী ১৪ দিনের সম্ভাব্য ফসল (আগাম তালিকা)', 'Next 14-day forward harvest calendar')}
          </h2>
          <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-bold text-primary-800">
            {T('নমুনা পূর্বাভাস · DEMO', 'Forecast · DEMO')}
          </span>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {[
            { crop: T('শীতের টমেটো', 'Winter Tomato'), where: T('গোদাগাড়ী, রাজশাহী', 'Godagari, Rajshahi'), days: 4, est: '1,200 kg' },
            { crop: T('ডায়মন্ড আলু', 'Diamant Potato'), where: T('মিঠাপুকুর, রংপুর', 'Mithapukur, Rangpur'), days: 8, est: '3,500 kg' },
            { crop: T('বারি সরিষা-১৪', 'BARI Mustard-14'), where: T('শেরপুর, বগুড়া', 'Sherpur, Bogura'), days: 12, est: '1,800 kg' },
          ].map((h) => (
            <div key={h.crop} className="flex items-center justify-between gap-2 rounded-xl border border-border bg-canvas/60 px-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-bold text-ink">{h.crop}</p>
                <p className="truncate text-[12px] text-muted">{h.where} · ~{h.est}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCartOrBuy('cart')}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-primary-800 ring-1 ring-border transition hover:bg-primary-50 cursor-pointer"
              >
                <Bell size={12} />
                {T(`${num(h.days, lang)} দিন`, `${num(h.days, lang)}d`)}
              </button>
            </div>
          ))}
        </div>
      </Card>

      {/* Filters */}
      <Card className="p-4 bg-white border border-border/80 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={T('ফসল বা উপজেলা খুঁজুন...', 'Search crop or upazila...')}
              className="h-10 w-full rounded-xl border border-border bg-canvas pl-9 pr-3 text-[13.5px] font-medium text-ink outline-none focus:border-primary-500"
            />
          </div>
          <select
            aria-label={T('ফসল বাছুন', 'Filter by crop')}
            value={cropFilter}
            onChange={(e) => setCropFilter(e.target.value)}
            className="h-10 rounded-xl border border-border bg-canvas px-3 text-[13.5px] font-semibold text-ink outline-none focus:border-primary-500"
          >
            <option value="all">{T('সব ফসল', 'All crops')}</option>
            {crops.map(([id, label]) => (
              <option key={id} value={id}>{L(label)}</option>
            ))}
          </select>
          <select
            aria-label={T('সাজান', 'Sort products')}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="h-10 rounded-xl border border-border bg-canvas px-3 text-[13.5px] font-semibold text-ink outline-none focus:border-primary-500"
          >
            <option value="featured">{T('সাজান: নির্বাচিত', 'Sort: Featured')}</option>
            <option value="price-asc">{T('দাম: কম থেকে বেশি', 'Price: Low to high')}</option>
            <option value="stock-desc">{T('মজুদ: বেশি থেকে কম', 'Stock: Highest first')}</option>
            <option value="fresh">{T('দ্রুত পচনশীল আগে', 'Freshest / Express first')}</option>
          </select>
          <button
            type="button"
            onClick={() => setFreshOnly((v) => !v)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-bold transition cursor-pointer ${
              freshOnly ? 'border-amber-400 bg-amber-50 text-amber-950' : 'border-border bg-canvas text-ink/80 hover:bg-primary-50'
            }`}
          >
            <Filter size={14} />
            {T('দ্রুত ডেলিভারি (৭২ ঘণ্টা)', 'Express (≤72h)')}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
          {['all', 'A', 'B'].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGradeFilter(g)}
              className={`rounded-full px-3 py-1 text-[12px] font-bold transition cursor-pointer ${
                gradeFilter === g ? 'bg-primary-700 text-white' : 'bg-canvas text-ink/75 hover:bg-primary-50'
              }`}
            >
              {g === 'all' ? T('সব গ্রেড', 'All grades') : T(`গ্রেড ${g}`, `Grade ${g}`)}
            </button>
          ))}
          <span className="ml-auto text-[13px] font-semibold text-muted">
            {T(`${num(filteredLots.length, lang)}টি পণ্য পাওয়া গেছে`, `${num(filteredLots.length, lang)} products available`)}
          </span>
        </div>
      </Card>

      {/* Product Grid */}
      {filteredLots.length === 0 ? (
        <Card className="p-10 text-center bg-white">
          <p className="text-[17px] font-bold text-ink">{T('কোনো পণ্য পাওয়া যায়নি', 'No products match your filter')}</p>
          <p className="mt-1 text-[14px] text-muted">{T('অন্য ফসল বা নাম দিয়ে খুঁজে দেখুন।', 'Try clearing your search or crop filter.')}</p>
          <Button
            type="button"
            variant="secondary"
            className="mt-4"
            onClick={() => { setCropFilter('all'); setFreshOnly(false); setSearchQuery(''); }}
          >
            {T('সব পণ্য দেখুন', 'Show all products')}
          </Button>
        </Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredLots.map((lot) => {
            const express = lot.shelfLifeHours <= 72;
            return (
              <Card key={lot.id} className="flex flex-col justify-between bg-white p-5 transition hover:border-primary-300 hover:shadow-md">
                <div className="space-y-3">
                  <CropPicture
                    crop={lot.cropId}
                    alt={L(lot.crop)}
                    className="h-36 w-full rounded-xl border border-border/60"
                    sizes="340px"
                    fallback={<img src={cropImageFor(lot.cropId, L(lot.crop))} alt={L(lot.crop)} className="h-36 w-full rounded-xl object-cover border border-border/60" />}
                  />
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-mono text-[11px] font-bold text-primary-700">{lot.id}</span>
                      <h2 className="truncate text-[18px] font-bold text-ink">{L(lot.crop)}</h2>
                      <p className="mt-0.5 flex items-center gap-1 text-[13px] font-medium text-muted">
                        <MapPin size={13} className="shrink-0 text-primary-600" />
                        <span className="truncate">{L(lot.upazila)}, {L(lot.district)}</span>
                      </p>
                    </div>
                    <Badge tone="green">{T(`গ্রেড ${lot.grade}`, `Grade ${lot.grade}`)}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-900">
                      <Users size={11} />
                      {T(`${num(3 + (poolFillPct(lot) % 8), lang)} জন কৃষকের পুল`, `${num(3 + (poolFillPct(lot) % 8), lang)} farmers pooled`)}
                    </span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${express ? 'bg-amber-100 text-amber-950' : 'bg-emerald-50 text-emerald-900'}`}>
                      <Clock size={12} />
                      {express
                        ? T(`${num(lot.shelfLifeHours, lang)} ঘণ্টা বাকি`, `${num(lot.shelfLifeHours, lang)}h left`)
                        : T(`${num(Math.round(lot.shelfLifeHours / 24), lang)}+ দিন`, `${num(Math.round(lot.shelfLifeHours / 24), lang)}+ days`)}
                    </span>
                    {lot.storageType === 'cold-storage' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-900">
                        <Warehouse size={11} />
                        {T(`হিমাগার ${num(lot.storageTempC ?? 4, lang)}°সে`, `Cold ${num(lot.storageTempC ?? 4, lang)}°C`)}
                      </span>
                    )}
                    {lot.pesticideSafe && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                        <ShieldCheck size={11} />
                        {T('নিরাপদ', 'Safe')}
                      </span>
                    )}
                  </div>

                  {/* P3: Hub Quality Certificate + Price Sparkline */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/70 bg-emerald-50/45 px-3 py-2 text-[11.5px]">
                    <div className="min-w-0">
                      <p className="inline-flex items-center gap-1 font-bold text-emerald-900">
                        <Award size={13} className="shrink-0 text-emerald-700" />
                        {T('হাব মান সনদ · যাচাইকৃত', 'Hub Quality Certificate')}
                      </p>
                      <p className="text-emerald-800/80">
                        {lot.moisturePct != null
                          ? T(`আর্দ্রতা ${num(lot.moisturePct, lang)}% · গ্রেড ${lot.grade}`, `Moisture ${num(lot.moisturePct, lang)}% · Grade ${lot.grade}`)
                          : T(`গ্রেড ${lot.grade} · মাঠ থেকে যাচাইকৃত`, `Grade ${lot.grade} · Field checked`)}
                      </p>
                    </div>
                    <PriceSparkline farmGate={lot.farmGatePriceTk} retail={lot.traditionalRetailPriceTk || lot.farmGatePriceTk + 10} />
                  </div>

                  {/* P4: Community Group-Buy Pool ("একসাথে কিনুন") */}
                  {(() => {
                    const pct = poolFillPct(lot);
                    const joined = Math.max(2, Math.round((pct / 100) * 14));
                    return (
                      <div className="rounded-xl bg-amber-50/60 px-3 py-2 ring-1 ring-amber-200/70 text-[11.5px]">
                        <div className="flex items-center justify-between font-bold text-amber-950 mb-1">
                          <span className="inline-flex items-center gap-1">
                            <Users size={12} className="text-amber-700" />
                            {T('একসাথে কিনুন (গ্রুপ পুল)', 'Group-buy pool')}
                          </span>
                          <span>{num(pct, lang)}% · {num(joined, lang)} {T('জন', 'buyers')}</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-white ring-1 ring-amber-200/60">
                          <div className="h-full rounded-full bg-amber-500 transition-all duration-500" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })()}

                  <dl className="grid grid-cols-2 gap-2 rounded-xl bg-canvas p-3 text-[13px]">
                    <div>
                      <dt className="text-muted">{T('খামার দর', 'Farm-Gate')}</dt>
                      <dd className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-[16px] font-extrabold text-primary-900">৳{num(lot.farmGatePriceTk, lang)}/kg</span>
                        {lot.traditionalRetailPriceTk > lot.farmGatePriceTk && (
                          <span className="text-[11.5px] font-bold text-emerald-700">
                            -{num(Math.round(((lot.traditionalRetailPriceTk - lot.farmGatePriceTk) / lot.traditionalRetailPriceTk) * 100), lang)}%
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">{T('মজুদ পরিমাণ', 'Available')}</dt>
                      <dd className="font-bold text-ink">
                        {num(lot.quantityKg, lang)} kg
                        {lot.traditionalRetailPriceTk > lot.farmGatePriceTk && (
                          <span className="block text-[11px] font-normal text-muted line-through">৳{num(lot.traditionalRetailPriceTk, lang)}/kg</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 flex gap-2 border-t border-border/60 pt-3">
                  <button
                    type="button"
                    onClick={() => handleCartOrBuy('cart', lot)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary-300 bg-primary-50/70 px-3 text-[13px] font-bold text-primary-900 transition hover:bg-primary-100 active:scale-[0.98] cursor-pointer"
                  >
                    <ShoppingCart size={15} />
                    {T('কার্ট', 'Add to cart')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCartOrBuy('buy', lot)}
                    className="btn-gloss inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-[13px] font-bold text-white shadow-xs transition hover:scale-[1.01] active:scale-[0.98] cursor-pointer"
                  >
                    <span>{T('কিনুন', 'Buy now')}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <MarketAuthModal
        open={authModal.open}
        action={authModal.action}
        lot={authModal.lot}
        onClose={() => setAuthModal({ open: false, action: 'buy', lot: null })}
      />
    </div>
  );
}
