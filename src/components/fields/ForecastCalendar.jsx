// The next 16 days at the field, one column a day: crop stage, the watering days of the two-week plan, heavy rain,
// heat in the sensitive window, cold and river flood (engine/farmerHome.js forecastCalendar). Scrolls sideways on a phone.
import { useMemo } from 'react';
import { Droplets, ThermometerSun, Snowflake, CloudRain, Waves } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { forecastCalendar } from '../../engine/farmerHome';
import { bnDigits, parseISO } from '../../engine/dates';

const STAGE_COLOR = { before: 'bg-slate-200', establish: 'bg-lime-300', veg: 'bg-emerald-400', flower: 'bg-amber-400', mature: 'bg-orange-300' };
const MARK = {
  heat: [ThermometerSun, 'text-red-600', 'গরম', 'Heat'], cold: [Snowflake, 'text-sky-700', 'শৈত্য', 'Cold'],
  rain: [CloudRain, 'text-indigo-700', 'ভারী বৃষ্টি', 'Heavy rain'], flood: [Waves, 'text-blue-800', 'নদীর বন্যা', 'River flood'],
  water: [Droplets, 'text-amber-700', 'পানির টান', 'Water shortage'],
};
const WD_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function ForecastCalendar({ wx, crop, plantT, plan }) {
  const { s, T, L, today, hazards } = useStore();
  const days = useMemo(() => forecastCalendar({ wx, today, crop, plantT, hz: hazards, plan }), [wx, today, crop, plantT, hazards, plan]);
  if (!days.length) return null;
  const bn = s.lang !== 'en';
  const d2 = (v) => (bn ? bnDigits(v) : String(v));
  return (
    <div className="mt-4 rounded-2xl bg-canvas p-4" data-tour="calendar-16">
      <div className="flex flex-wrap items-center gap-2 font-semibold">{T(`আগামী ${bnDigits(days.length)} দিন`, `The next ${days.length} days`)} <Tags list={['MODEL', 'RULE']} /></div>
      <div className="mt-3 -mx-1 overflow-x-auto pb-1" tabIndex={0} role="region" aria-label={T('১৬ দিনের ক্যালেন্ডার', '16-day calendar')}>
        <ol className="flex min-w-max gap-1 px-1">
          {days.map((x) => {
            const t = new Date(parseISO(x.d));
            return (
              <li key={x.d} className={`flex w-[58px] shrink-0 flex-col items-center rounded-xl bg-white px-1 py-2 text-center ring-1 ${x.marks.length ? 'ring-red-200' : 'ring-border/60'}`}>
                <span className="text-[11px] text-muted">{(bn ? WD_BN : WD_EN)[t.getUTCDay()]}</span>
                <span className="text-[15px] font-bold tabular text-ink">{d2(t.getUTCDate())}</span>
                {x.stage && <span title={L(x.stage)} className={`mt-1 h-1.5 w-full rounded-full ${STAGE_COLOR[x.stage.id] ?? 'bg-slate-200'} ${x.stageStart ? 'ring-2 ring-ink/40' : ''}`} />}
                <span className="mt-1 text-[11px] tabular text-muted">{x.tmax != null ? `${d2(Math.round(x.tmax))}°` : '–'}</span>
                <span className="text-[11px] tabular text-indigo-800">{x.rain != null && x.rain >= 1 ? `${d2(Math.round(x.rain))}${T('মিমি', 'mm')}` : ' '}</span>
                <span className="mt-1 flex min-h-[18px] flex-wrap justify-center gap-0.5">
                  {x.marks.map((m) => { const [Icon, cls, mbn, men] = MARK[m] ?? MARK.rain; return <Icon key={m} size={15} className={cls} aria-label={T(mbn, men)} />; })}
                </span>
                {x.waterMm > 0 && <span className="mt-1 rounded-full bg-sky-100 px-1.5 text-[11px] font-bold tabular text-sky-900" title={T('সেচ', 'Water')}>💧{d2(x.waterMm)}</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-muted">
        <li className="inline-flex items-center gap-1"><span className="rounded-full bg-sky-100 px-1 text-[11px] font-bold text-sky-900">💧</span>{T('সেচের দিন, মিমি', 'Watering day, mm')}</li>
        {Object.entries(MARK).map(([k, [Icon, cls, mbn, men]]) => <li key={k} className="inline-flex items-center gap-1"><Icon size={13} className={cls} aria-hidden />{T(mbn, men)}</li>)}
        <li className="inline-flex items-center gap-1"><span className="h-1.5 w-4 rounded-full bg-amber-400" />{T('ফসলের ধাপ (রঙ বদলালে নতুন ধাপ)', 'Crop stage (a new colour is a new stage)')}</li>
      </ul>
    </div>
  );
}
