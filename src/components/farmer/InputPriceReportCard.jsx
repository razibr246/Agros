// Crowdsourced Agri-Input & Medicine Price Reporter (localStorage-backed, Bangla/English digits).
// Adapted from agro-ai/Onkur's MedicinePriceReport.jsx for Agros.
import { useEffect, useMemo, useState } from 'react';
import { Tag, CheckCircle2, Plus } from 'lucide-react';
import { useStore } from '../../store';
import { STORAGE_PREFIX } from '../../config/brand';
import { normalizeInputPriceReport, summarizeInputPrices } from '../../engine/inputPriceReport';
import { num } from '../../engine/dates';

const COMMON_INPUTS = [
  { id: 'urea', bn: 'ইউরিয়া সার (৫০ কেজি)', en: 'Urea (50 kg bag)', pack: '50 kg' },
  { id: 'tsp', bn: 'টিএসপি সার (৫০ কেজি)', en: 'TSP (50 kg bag)', pack: '50 kg' },
  { id: 'mop', bn: 'এমওপি সার (৫০ কেজি)', en: 'MOP (50 kg bag)', pack: '50 kg' },
  { id: 'gypsum', bn: 'জিপসাম সার (৫০ কেজি)', en: 'Gypsum (50 kg bag)', pack: '50 kg' },
  { id: 'mancozeb', bn: 'ম্যানকোজেব (১০০ গ্রাম)', en: 'Mancozeb (100 g pack)', pack: '100 g' },
];

const readReports = (key) => {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch { return []; }
};

export default function InputPriceReportCard() {
  const { s, T, L, upazila } = useStore();
  const lang = s.lang;
  const key = `${STORAGE_PREFIX}:input-prices:${upazila?.id || 'bd'}`;

  const [reports, setReports] = useState(() => readReports(key));
  useEffect(() => {
    const sync = () => setReports(readReports(key));
    sync();
    window.addEventListener('agros:input-prices-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('agros:input-prices-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, [key]);
  const [itemId, setItemId] = useState(COMMON_INPUTS[0].id);
  const [price, setPrice] = useState('');
  const [saved, setSaved] = useState(false);

  const selected = COMMON_INPUTS.find((i) => i.id === itemId) || COMMON_INPUTS[0];
  const summary = useMemo(() => summarizeInputPrices(reports, selected.en), [reports, selected.en]);

  const submit = (e) => {
    e.preventDefault();
    const res = normalizeInputPriceReport({
      itemName: selected.en,
      packSize: selected.pack,
      priceInput: price,
      upazila: upazila?.name?.en || '',
    });
    if (!res.valid) return;
    const next = [res.record, ...reports].slice(0, 100);
    setReports(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('agros:input-prices-updated', { detail: { key } }));
    } catch { /* ignore */ }
    setPrice('');
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <Tag size={14} /> {T('কৃষকের জানানো উপকরণের দাম', 'Farmer-Reported Input Prices')}
          </p>
          <h2 className="mt-1 text-[19px] font-bold text-ink">{T('সার বা ওষুধ কত দামে কিনলেন?', 'What did you pay for inputs?')}</h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {T('বাংলা (১২৫০) বা ইংরেজি (1250) অঙ্কে লিখুন। ৩০ দিনে ৩টি+ রিপোর্ট হলে মধ্যক (median) দাম দেখানো হয়।', 'Type Bangla or English digits. A 30-day median shows once 3+ reports are logged.')}
          </p>
        </div>
        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
          {T('স্থানীয় ব্রাউজারে সংরক্ষিত', 'Saved locally')}
        </span>
      </div>

      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_1fr_auto] sm:items-end">
        <label className="block text-[13px] font-semibold text-ink">
          {T('উপকরণ', 'Input item')}
          <select
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] font-medium text-ink"
          >
            {COMMON_INPUTS.map((i) => (
              <option key={i.id} value={i.id}>{L(i)}</option>
            ))}
          </select>
        </label>

        <label className="block text-[13px] font-semibold text-ink">
          {T('দাম (টাকা)', 'Price (BDT)')}
          <input
            type="text"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9০-৯.]/g, ''))}
            placeholder={lang === 'bn' ? 'যেমন: ১৩৫০' : 'e.g. 1350'}
            className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 font-mono text-[14px] font-semibold text-ink"
          />
        </label>

        <button
          type="submit"
          disabled={!price.trim()}
          className="btn-primary !rounded-xl px-4 py-2.5 text-[14px] disabled:opacity-50"
        >
          <Plus size={15} /> {T('জানান', 'Log price')}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary-900/10 bg-white/85 px-3.5 py-2.5 text-[12.5px]">
        {summary.count === 0 ? (
          <span className="text-muted">{T(`${L(selected)}-এর জন্য এখনো কোনো দাম জানানো হয়নি।`, `No farmer-reported prices logged yet for ${selected.en}.`)}</span>
        ) : (
          <span className="font-semibold text-ink">
            {summary.isReliable
              ? T(`৩০ দিনের মধ্যক দাম: ৳${num(summary.median, lang, { dp: 0 })} (${num(summary.count, lang)}টি রিপোর্ট)`, `30-day median: ৳${num(summary.median, lang, { dp: 0 })} (${summary.count} reports)`)
              : T(`এখনো ${num(summary.count, lang)}টি রিপোর্ট (সর্বশেষ: ৳${num(summary.median, lang, { dp: 0 })}) — মধ্যক নির্ভরযোগ্য হতে ৩টি প্রয়োজন।`, `${summary.count} report(s) so far (latest: ৳${num(summary.median, lang, { dp: 0 })}) — 3 needed for median.`)}
          </span>
        )}
        {saved && (
          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
            <CheckCircle2 size={14} /> {T('সংরক্ষিত হয়েছে', 'Saved')}
          </span>
        )}
      </div>
    </section>
  );
}
