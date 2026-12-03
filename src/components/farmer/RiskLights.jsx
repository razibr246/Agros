// Risk lights for the active field: one per hazard the app checks (engine/hazards.js via engine/farmerHome.js).
// Red high, amber medium, green checked and clear, grey not checked (no input for it, which is not the same as clear).
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import { riskLights } from '../../engine/farmerHome';
import { bnDigits } from '../../engine/dates';

const LOOK = {
  high: { dot: 'bg-red-500 ring-red-200', text: 'text-red-800', bg: 'bg-red-50', bn: 'বেশি', en: 'High' },
  medium: { dot: 'bg-amber-500 ring-amber-200', text: 'text-amber-900', bg: 'bg-amber-50', bn: 'মাঝারি', en: 'Medium' },
  clear: { dot: 'bg-emerald-500 ring-emerald-200', text: 'text-emerald-900', bg: 'bg-emerald-50/60', bn: 'নেই', en: 'Clear' },
  unchecked: { dot: 'bg-slate-300 ring-slate-100', text: 'text-slate-600', bg: 'bg-slate-50', bn: 'দেখা হয়নি', en: 'Not checked' },
};

export default function RiskLights() {
  const { s, T, L, hazards } = useStore();
  const lights = useMemo(() => riskLights(hazards), [hazards]);
  const found = lights.filter((l) => l.state === 'high' || l.state === 'medium').length;
  const when = (h) => (h?.daysAhead == null ? null : h.daysAhead <= 0 ? T('আজ', 'today') : T(`${bnDigits(h.daysAhead)} দিন পরে`, `in ${h.daysAhead} days`));
  return (
    <Card className="p-4 sm:p-5" data-tour="risk-lights" aria-labelledby="risk-lights-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="risk-lights-h" className="text-[18px] font-bold">{T('আপনার জমির ঝুঁকি', 'Risks to your field')}</h2>
        <div className="flex flex-wrap items-center gap-2"><Tags list={['MODEL', 'RULE']} /></div>
      </div>
      <p className="mt-0.5 text-[13px] text-muted">
        {s.live === null ? T('পূর্বাভাস আনা হচ্ছে…', 'Fetching the forecast…')
          : s.live === false ? T('পূর্বাভাস আনা যায়নি আর ফোনে সংরক্ষিত কপিও নেই; আবহাওয়ার ঝুঁকিগুলো তাই দেখা হয়নি।', 'Could not fetch the forecast and there is no saved copy on this phone, so the weather risks are not checked.')
          : found ? T(`${bnDigits(found)}টি ঝুঁকি পাওয়া গেছে, আগামী ১৬ দিনের পূর্বাভাস আর জমির হিসাব থেকে।`, `${found} found, from the next 16 days of forecast and your field’s numbers.`)
            : T('আগামী ১৬ দিনের পূর্বাভাসে দেখা ঝুঁকির কোনোটি পাওয়া যায়নি।', 'None of the risks checked in the next 16 days of forecast.')}
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {lights.map((l) => {
          const k = LOOK[l.state];
          return (
            <li key={l.id} className={`flex items-start gap-2 rounded-xl px-2.5 py-2 ${k.bg}`}>
              <span className={`mt-1 h-3 w-3 shrink-0 rounded-full ring-4 ${k.dot}`} aria-hidden />
              <span className="min-w-0">
                <span className="block text-[13.5px] font-semibold leading-5 text-ink">{L(l.name)}</span>
                <span className={`block text-[12px] font-semibold leading-4 ${k.text}`}>{L(k)}{when(l.hazard) ? ` · ${when(l.hazard)}` : ''}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <Link to="/farmer/today" className="mt-2.5 inline-block text-[13px] font-semibold text-primary-700 hover:underline">{T('১৬ দিনের ক্যালেন্ডার দেখুন', 'See the 16-day calendar')}</Link>
    </Card>
  );
}
