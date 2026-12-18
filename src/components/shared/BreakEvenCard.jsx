// Interactive Break-Even & Net Proceeds Calculator Card (for Farmer, Seller, Buyer & Banker).
// Inspired by KrishiBondhu AI; runs 100% offline in browser.
import { useMemo, useState } from 'react';
import { Calculator, TrendingUp, TrendingDown } from 'lucide-react';
import { useStore } from '../../store';
import { computeBreakEven } from '../../engine/breakEven';
import { num } from '../../engine/dates';

export default function BreakEvenCard({ roleLabel }) {
  const { s, T } = useStore();
  const lang = s.lang;
  const [qtyKg, setQtyKg] = useState(500);
  const [salePrice, setSalePrice] = useState(34);
  const [cultivation, setCultivation] = useState(9000);
  const [transport, setTransport] = useState(1200);
  const [fees, setFees] = useState(400);
  const [storage, setStorage] = useState(600);
  const [lossPct, setLossPct] = useState(5);

  const r = useMemo(
    () => computeBreakEven({ qtyKg, salePricePerKg: salePrice, cultivationCost: cultivation, transportCost: transport, sellingFees: fees, storageCost: storage, lossPct }),
    [qtyKg, salePrice, cultivation, transport, fees, storage, lossPct],
  );
  const fmt = (v) => `৳${num(Math.abs(v), lang, { dp: 0 })}`;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Calculator size={14} /> {T('ব্রেক-ইভেন ও নিট লাভ হিসাব', 'Break-Even & Net Proceeds')}
          </p>
          <h2 className="mt-1 text-[19px] font-bold text-ink">
            {T('কত দামে বেচলে আসল উঠবে ও নিট লাভ কত হবে?', 'Minimum break-even price & net proceeds')}
          </h2>
        </div>
        {roleLabel && <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-primary-900">{roleLabel}</span>}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <label className="text-[12.5px] font-semibold text-ink">{T('মোট পরিমাণ (কেজি)', 'Qty (kg)')}
          <input type="number" min="1" value={qtyKg} onChange={(e) => setQtyKg(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('বিক্রয় দর (৳/কেজি)', 'Sale price (৳/kg)')}
          <input type="number" min="0" step="0.5" value={salePrice} onChange={(e) => setSalePrice(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('চাষ খরচ (৳)', 'Cultivation (৳)')}
          <input type="number" min="0" value={cultivation} onChange={(e) => setCultivation(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('পরিবহন (৳)', 'Transport (৳)')}
          <input type="number" min="0" value={transport} onChange={(e) => setTransport(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('বাজার ফি (৳)', 'Fees (৳)')}
          <input type="number" min="0" value={fees} onChange={(e) => setFees(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('সংরক্ষণ খরচ (৳)', 'Storage (৳)')}
          <input type="number" min="0" value={storage} onChange={(e) => setStorage(Math.max(0, Number(e.target.value) || 0))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
        <label className="text-[12.5px] font-semibold text-ink">{T('সম্ভাব্য ক্ষতি (%)', 'Post-harvest loss (%)')}
          <input type="number" min="0" max="80" value={lossPct} onChange={(e) => setLossPct(Math.max(0, Math.min(80, Number(e.target.value) || 0)))} className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2 font-mono text-[13.5px]" />
        </label>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-white/90 p-3 ring-1 ring-line">
          <p className="text-[11px] font-bold uppercase text-muted">{T('ব্রেক-ইভেন দর', 'Break-even / kg')}</p>
          <p className="mt-0.5 font-mono text-[17px] font-bold text-primary-900">৳{num(r.breakEvenPerKg, lang, { dp: 2 })}</p>
        </div>
        <div className="rounded-xl bg-white/90 p-3 ring-1 ring-line">
          <p className="text-[11px] font-bold uppercase text-muted">{T('বিক্রয়যোগ্য ওজন', 'Sellable kg')}</p>
          <p className="mt-0.5 font-mono text-[17px] font-bold text-ink">{num(r.sellableKg, lang, { dp: 1 })} kg</p>
        </div>
        <div className="rounded-xl bg-white/90 p-3 ring-1 ring-line">
          <p className="text-[11px] font-bold uppercase text-muted">{T('মোট খরচ', 'Total cost')}</p>
          <p className="mt-0.5 font-mono text-[17px] font-bold text-ink">{fmt(r.totalCost)}</p>
        </div>
        <div className={`rounded-xl p-3 ring-1 ${r.profitable ? 'bg-emerald-50 ring-emerald-200' : 'bg-rose-50 ring-rose-200'}`}>
          <p className="text-[11px] font-bold uppercase text-muted">{r.profitable ? T('নিট লাভ', 'Net profit') : T('নিট ক্ষতি', 'Net loss')}</p>
          <p className={`mt-0.5 inline-flex items-center gap-1 font-mono text-[17px] font-bold ${r.profitable ? 'text-emerald-800' : 'text-rose-700'}`}>
            {r.profitable ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
            {r.profitable ? '' : '−'}{fmt(r.netProceeds)}
          </p>
        </div>
      </div>
    </section>
  );
}
