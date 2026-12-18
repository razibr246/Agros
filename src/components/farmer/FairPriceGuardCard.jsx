// Interactive Fair-Price Guard Card (offline-first Z-score + IQR outlier check).
// Inspired by agro-ai/Onkur's price anomaly checker, rebuilt in pure browser JS for Agros.
import { useMemo, useState } from 'react';
import { Scale, AlertTriangle, CheckCircle2, TrendingDown } from 'lucide-react';
import { useStore } from '../../store';
import { FAIR_PRICE_CROPS, analyzeFairPrice } from '../../engine/fairPriceGuard';
import { num } from '../../engine/dates';

const STATUS_UI = {
  fair: { box: 'border-emerald-200 bg-emerald-50/80', badge: 'bg-emerald-600 text-white', Icon: CheckCircle2, label: { bn: 'ন্যায্য দাম', en: 'Fair offer' }, bar: 'bg-emerald-500' },
  watch: { box: 'border-amber-200 bg-amber-50/70', badge: 'bg-amber-500 text-white', Icon: Scale, label: { bn: 'একটু কম', en: 'Slightly low' }, bar: 'bg-amber-500' },
  undercut: { box: 'border-orange-200 bg-orange-50/80', badge: 'bg-orange-600 text-white', Icon: TrendingDown, label: { bn: 'বাজারদরের নিচে', en: 'Below market' }, bar: 'bg-orange-500' },
  severe_undercut: { box: 'border-rose-200 bg-rose-50/80', badge: 'bg-rose-600 text-white', Icon: AlertTriangle, label: { bn: 'অনেক কম (সতর্কতা)', en: 'Severe undercut' }, bar: 'bg-rose-600' },
};

const VOL_LABEL = {
  low: { bn: 'কম', en: 'Low' },
  medium: { bn: 'মাঝারি', en: 'Medium' },
  high: { bn: 'বেশি', en: 'High' },
};

export default function FairPriceGuardCard({ defaultCrop = 'potato', localPrices = [] }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [cropId, setCropId] = useState(defaultCrop);
  const crop = FAIR_PRICE_CROPS.find((c) => c.id === cropId) || FAIR_PRICE_CROPS[0];
  const [offerInput, setOfferInput] = useState(String(Math.max(1, crop.benchmark - 5)));

  const localSamples = useMemo(() => {
    if (!Array.isArray(localPrices) || !localPrices.length) return null;
    const matched = localPrices
      .filter((p) => p && (!p.unit || p.unit === 'kg'))
      .filter((p) => {
        const name = String(p.crop || '').toLowerCase();
        return name.includes(crop.name.bn) || name.includes(crop.name.en.toLowerCase()) || name.includes(crop.id);
      })
      .map((p) => Number(p.priceTk))
      .filter((n) => Number.isFinite(n) && n > 0);
    return matched.length >= 3 ? matched : null;
  }, [localPrices, crop]);

  const res = useMemo(() => analyzeFairPrice({
    cropId,
    offeredPrice: offerInput,
    samples: localSamples || undefined,
    sourceLabel: localSamples
      ? { bn: `স্থানীয় হাট-বাজারে কৃষকের জানানো ${num(localSamples.length, lang)}টি দরের ভিত্তিতে`, en: `Based on ${localSamples.length} local farmer-reported prices` }
      : undefined,
  }), [cropId, offerInput, localSamples, lang]);
  const ui = res.valid ? STATUS_UI[res.status] : STATUS_UI.watch;
  const Icon = ui.Icon;

  const pctBar = res.valid ? Math.min(100, Math.max(8, Math.round((res.offeredPrice / Math.max(res.benchmark * 1.15, 1)) * 100))) : 0;
  const benchMarkPos = res.valid ? Math.min(95, Math.round((res.benchmark / Math.max(res.benchmark * 1.15, 1)) * 100)) : 80;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Scale size={14} /> {T('ন্যায্য দাম যাচাই (Z-score + IQR)', 'Fair-Price Guard (Z-score + IQR)')}
          </p>
          <h2 className="mt-1 text-[19px] font-bold text-ink">{T('পাইকার বা আড়তদারের দেওয়া দাম কি ন্যায্য?', 'Is the trader’s offer fair?')}</h2>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${res.isReferenceDemo ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>
          {res.isReferenceDemo ? T('রেফারেন্স নমুনা দর', 'Reference range') : T('স্থানীয় হাট-বাজার ডেটা', 'Local market data')}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-[13px] font-semibold text-ink">
          {T('ফসল বাছাই করুন', 'Select crop')}
          <select
            value={cropId}
            onChange={(e) => {
              const next = FAIR_PRICE_CROPS.find((c) => c.id === e.target.value) || FAIR_PRICE_CROPS[0];
              setCropId(next.id);
              setOfferInput(String(Math.max(1, next.benchmark - 4)));
            }}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] font-medium text-ink"
          >
            {FAIR_PRICE_CROPS.map((c) => (
              <option key={c.id} value={c.id}>{L(c.name)}</option>
            ))}
          </select>
        </label>

        <label className="block text-[13px] font-semibold text-ink">
          {T('প্রস্তাবিত দাম (টাকা / কেজি)', 'Offered price (BDT / kg)')}
          <input
            type="number"
            min="1"
            step="0.5"
            value={offerInput}
            onChange={(e) => setOfferInput(e.target.value)}
            placeholder={String(crop.benchmark)}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[14.5px] font-semibold text-ink"
          />
        </label>
      </div>

      {res.valid && (
        <div className={`mt-4 rounded-xl border p-4 ${ui.box}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12.5px] font-bold ${ui.badge}`}>
              <Icon size={14} /> {L(ui.label)}
            </span>
            <span className="font-mono text-[13px] font-bold text-ink">
              {res.undercutPct > 0
                ? T(`রেফারেন্সের চেয়ে ${num(res.undercutPct, lang, { dp: 1 })}% কম`, `${num(res.undercutPct, lang, { dp: 1 })}% below benchmark`)
                : T('রেফারেন্স দরের সমান বা বেশি', 'At or above benchmark')}
            </span>
          </div>

          <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-white/90 ring-1 ring-black/5">
            <div className={`h-full rounded-full transition-all duration-300 ${ui.bar}`} style={{ width: `${pctBar}%` }} />
            <div className="absolute inset-y-0 w-0.5 bg-primary-950" style={{ left: `${benchMarkPos}%` }} title={T('রেফারেন্স দর', 'Benchmark')} />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-muted">
            <span>{T('প্রস্তাবিত:', 'Offer:')} ৳{num(res.offeredPrice, lang, { dp: 1 })}</span>
            <span>{T('রেফারেন্স:', 'Benchmark:')} ৳{num(res.benchmark, lang, { dp: 1 })}</span>
          </div>

          <p className="mt-2.5 text-[13px] leading-relaxed text-ink">{L(res.advice)}</p>

          <div className="mt-3 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-ink ring-1 ring-black/5">Z: {num(res.zScore, lang, { dp: 2 })}</span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 font-mono text-ink ring-1 ring-black/5">{T('গড়:', 'Mean:')} ৳{num(res.mean, lang, { dp: 1 })}</span>
            <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-ink ring-1 ring-black/5">{T('অস্থিরতা:', 'Volatility:')} {L(VOL_LABEL[res.volatility])}</span>
          </div>
          <p className="mt-2 text-[11px] text-muted">{L(res.sourceLabel)}</p>
        </div>
      )}
    </section>
  );
}
