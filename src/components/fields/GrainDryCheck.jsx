// "Will the paddy dry this week?" The live hourly forecast read against the published rough rice EMC table
// (engine/grainDrying.js): each day's daylight drying hours and rain chance, and the first window of usable days to cut,
// thresh and dry. Idea from AgriPulse AI's ShoshyoShield (harvest before rain), rebuilt on a cited moisture table.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sun, RefreshCw, Loader2 } from 'lucide-react';
import { useStore } from '../../store';
import { Tags, Note } from '../ui';
import { fetchForecast, dayLong } from '../../engine/forecast';
import { dryingPlan } from '../../engine/grainDrying';
import { SOURCE } from '../../data/harvest/rice_emc';
import { num } from '../../engine/dates';

const LEVEL = {
  good: { cls: 'bg-primary-600 text-white', bn: 'ভালো', en: 'Good' },
  fair: { cls: 'bg-amber-300 text-amber-950', bn: 'চলবে', en: 'Fair' },
  poor: { cls: 'bg-slate-200 text-slate-700', bn: 'শুকাবে না', en: 'Will not dry' },
};

export default function GrainDryCheck({ lat, lon }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [st, setSt] = useState({ status: 'loading', fc: null });
  const load = useCallback(() => {
    setSt((p) => ({ ...p, status: 'loading' }));
    fetchForecast(lat, lon).then((fc) => setSt({ status: 'ok', fc }), () => setSt((p) => ({ ...p, status: p.fc ? 'ok' : 'error' })));
  }, [lat, lon]);
  useEffect(() => { load(); }, [load]);
  const plan = useMemo(() => (st.fc ? dryingPlan(st.fc.hours, { fromTime: st.fc.current.time }) : null), [st.fc]);
  const days = plan?.days.slice(0, 7) ?? [];
  const day = (d) => (d === st.fc?.days[0]?.date ? T('আজ', 'Today') : d === st.fc?.days[1]?.date ? T('কাল', 'Tomorrow') : dayLong(d, lang));

  return (
    <section aria-labelledby="dry-h" className="rounded-[20px] bg-white/85 p-4 ring-1 ring-border sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="dry-h" className="flex items-center gap-2 text-[16.5px] font-bold"><Sun size={18} className="text-paddy-700" aria-hidden="true" />{T('কাটা ধান কি এই সপ্তাহে শুকাবে?', 'Will cut paddy dry this week?')}</h3>
        <span className="flex items-center gap-2"><Tags list={['MODEL', 'RULE']} />
          <button type="button" onClick={load} disabled={st.status === 'loading'} className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-primary-700 ring-1 ring-primary-200 hover:bg-primary-50 disabled:opacity-60">
            {st.status === 'loading' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}{T('আবার দেখুন', 'Check again')}
          </button>
        </span>
      </div>
      {st.status === 'error' && <p className="mt-2 text-[14px] text-muted">{T('পূর্বাভাস আনা যায়নি। মেঘলা বা স্যাঁতসেঁতে দিনে কাটা ধান স্তূপ করে রাখবেন না।', 'Could not fetch the forecast. Do not heap cut paddy on cloudy, damp days.')}</p>}
      {st.status === 'loading' && !plan && <p className="mt-2 text-[14px] text-muted">{T('পূর্বাভাস আনা হচ্ছে…', 'Fetching the forecast…')}</p>}
      {plan && (
        <div aria-live="polite">
          {plan.window
            ? <Note tone="ok" className="mt-3">{plan.window.waitDays === 0
                ? T(`${day(plan.window.start)} থেকে ${day(plan.window.end)} পর্যন্ত রোদে ধান ${num(plan.target, 'bn')}% আর্দ্রতায় নামার মতো শুকনো বাতাস। এই সময়ে কেটে মাড়াই করে শুকান।`, `From ${day(plan.window.start)} to ${day(plan.window.end)} the air is dry enough to bring paddy down to ${plan.target}% in the sun. Cut, thresh and dry in this window.`)
                : T(`সবচেয়ে কাছের শুকানোর সুযোগ ${day(plan.window.start)} থেকে ${day(plan.window.end)}। পাকা ধান হলে এর আগের দিন কাটুন, ভেজা অবস্থায় স্তূপ করবেন না।`, `The nearest drying window is ${day(plan.window.start)} to ${day(plan.window.end)}. If the crop is ripe, cut the day before; do not heap it wet.`)}</Note>
            : <Note tone="warn" className="mt-3">{T(`আগামী দিনগুলোতে বাতাস এত ভেজা যে রোদে ধান ${num(plan.target, 'bn')}%-এ নামবে না। পাকা ধান কাটলে ঢেকে রাখুন, সম্ভব হলে ড্রায়ার ব্যবহার করুন।`, `The coming days are too humid for sun-drying to reach ${plan.target}%. If you cut ripe paddy, keep it covered and use a dryer if you can.`)}</Note>}
          {plan.wetSoon.length > 0 && <p className="mt-2 text-[13.5px] text-amber-800">{T(`বৃষ্টির ঝুঁকি বেশি: ${plan.wetSoon.map(day).join(', ')}। খোলা মাঠে ধান ফেলে রাখবেন না।`, `High rain chance: ${plan.wetSoon.map(day).join(', ')}. Do not leave paddy out in the field.`)}</p>}
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {days.map((d) => (
              <li key={d.date} className="rounded-xl bg-canvas p-2.5 text-center">
                <p className="text-[12.5px] font-semibold text-ink/80">{day(d.date)}</p>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-bold ${LEVEL[d.level].cls}`}>{L(LEVEL[d.level])}</span>
                <p className="mt-1 text-[12px] text-muted">{T(`${num(d.dryHours, 'bn')} ঘণ্টা শুকাবে`, `${d.dryHours} h drying`)}</p>
                <p className="text-[12px] text-muted">{d.lowEmc != null ? T(`সর্বনিম্ন ${num(d.lowEmc, 'bn', { dp: 1 })}%`, `Low ${d.lowEmc}%`) : T('খুব ভেজা', 'Very humid')}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] leading-5 text-muted">
            {T('সকাল ৯টা থেকে বিকেল ৫টার প্রতি ঘণ্টার তাপ ও আর্দ্রতা থেকে ধানের ভারসাম্য আর্দ্রতা (EMC) বের করা হয়েছে; বৃষ্টির সম্ভাবনা ৩০% বা বেশি হলে সেই ঘণ্টা গোনা হয় না। টেবিলটি যুক্তরাষ্ট্রের লম্বা দানার ধানের, বাংলাদেশের জাতে মাপা নয়; তাই এটা আন্দাজ। আর্দ্রতা মিটারে মাপাই নিশ্চিত।', 'Each hour from 9 am to 5 pm is read for the paddy’s equilibrium moisture (EMC) from its temperature and humidity; an hour with a 30% or higher chance of rain does not count. The table is for US long-grain rice, not measured on Bangladeshi varieties, so this is an estimate; a moisture meter is the sure check.')}{' '}
            <a className="underline" href={SOURCE.url} target="_blank" rel="noreferrer">{T('উৎস: আরকানসাস বিশ্ববিদ্যালয় FSA-1074', 'Source: University of Arkansas FSA-1074')}</a>
          </p>
        </div>
      )}
    </section>
  );
}
