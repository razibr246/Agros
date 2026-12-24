// Haor flash-flood watch, from two live forecasts: rain on the hills upstream and the river's flow (GloFAS). It reads no
// gauge and no radar, and says so. The practice flood of the demo control (`ffwcOfflineSim`) is drawn apart, as Simulated.
import { useEffect, useMemo, useState } from 'react';
import { Waves, CloudRain } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, Tags } from '../ui';
import { ProvenanceBadges } from '../compliance/AiDisclosure';
import glofasCells from '../../data/water/glofas_cells.json';
import { fetchRiverForecast, fetchUpstreamRain, haorFlashFloodAlert, haorWatch, UPSTREAM_POINTS } from '../../engine/riverFlood';
import { withSavedCopy } from '../../engine/savedCopy';
import { STORAGE_PREFIX } from '../../config/brand';
import { bnDigits, fmtDate, num, parseISO, todayDhaka } from '../../engine/dates';

const store = () => { try { return window.localStorage; } catch { return null; } };
export const isHaorPlace = (upazilaId, field) => upazilaId === 'gowainghat' || field?.landform === 'haor';

function Practice() {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const a = haorFlashFloodAlert({ sarSaturation: 0.68, barakRainMm36h: 135, ffwcOnline: false, maturityPct: 84 });
  return (
    <div className="mt-3 rounded-2xl border-2 border-dashed border-amber-400 p-3" data-testid="haor-practice">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13.5px] font-bold">{T('মহড়া: বন্যা এলে যেমন দেখাত', 'Practice: what a flood would look like')}<ProvenanceBadges list={['SIMULATED']} /></div>
      <p className="mt-1.5 text-[13.5px] leading-6">{lang === 'bn' ? bnDigits(L(a.advice[0])) : L(a.advice[0])}</p>
      <p className="mt-1 text-[12.5px] text-muted">{T('এই সংখ্যাগুলো বানানো, আজকের অবস্থা নয়।', 'These figures are made up for practice; they are not today’s conditions.')}</p>
    </div>
  );
}

export default function HaorFloodCard({ upazilaId, field = null, className = '' }) {
  const { s, T, L, ffwcOfflineSim } = useStore();
  const lang = s.lang;
  const here = isHaorPlace(upazilaId, field);
  const cell = glofasCells.upazilas[upazilaId] ?? null;
  const [data, setData] = useState({ loading: true });
  useEffect(() => {
    if (!here) return undefined;
    let alive = true;
    setData({ loading: true });
    Promise.all([
      withSavedCopy(() => fetchUpstreamRain(), store(), `${STORAGE_PREFIX}.uprain`),
      cell?.applies ? withSavedCopy(() => fetchRiverForecast(cell.cell[0], cell.cell[1]), store(), `${STORAGE_PREFIX}.river.${cell.cell.join(',')}`) : null,
    ]).then(([rain, river]) => { if (alive) setData({ loading: false, rain, river }); });
    return () => { alive = false; };
  }, [here, cell]);
  const w = useMemo(() => haorWatch({ rain: data.rain, river: data.river, levels: cell?.levels, today: todayDhaka() }), [data, cell]);
  if (!here && !ffwcOfflineSim) return null;
  const day = (d) => fmtDate(parseISO(d), lang);
  const at = data.rain?.saved?.at ?? data.river?.saved?.at;
  const point = w.rain && UPSTREAM_POINTS.find((p) => p.id === w.rain.point);
  const head = w.level == null ? T('পূর্বাভাস আনা যায়নি, তাই এখন ঢলের ঝুঁকি দেখা হয়নি।', 'The forecasts could not be fetched, so the flood risk is not checked now.')
    : w.level === 'high' ? T('আগাম ঢলের ঝুঁকি বেশি। ধান ৮০% পাকলে এখনই কেটে উঁচু জায়গায় তুলুন।', 'Flash-flood risk is high. If the rice is 80% ripe, cut it now and move it to high ground.')
      : w.level === 'medium' ? T('উজানে ভালো বৃষ্টি হতে পারে। আইল আর নালা দেখে রাখুন, ধান কাটার প্রস্তুতি নিন।', 'Good rain is likely upstream. Check the bunds and drains and be ready to harvest.')
        : w.partial ? T('যেটুকু দেখা গেছে তাতে ঢলের লক্ষণ নেই; বাকিটা আনা যায়নি।', 'No sign of a flash flood in the part that could be checked; the rest could not be fetched.')
          : T('আগামী কয়েক দিনে ঢলের লক্ষণ নেই।', 'No sign of a flash flood in the coming days.');
  return (
    <Card className={`p-4 sm:p-5 ${className}`} data-testid="haor-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[17px] font-bold"><Waves size={18} className="shrink-0 text-sky-700" />{T('হাওরের আগাম ঢল', 'Haor flash flood')}</h2>
        {here && <Tags list={['MODEL', 'RULE']} />}
      </div>
      {here && (data.loading ? <p className="mt-3 text-[14px] text-muted">{T('উজানের বৃষ্টি আর নদীর পূর্বাভাস আসছে…', 'Fetching upstream rain and the river forecast…')}</p> : (
        <>
          <Note className="mt-3" tone={w.level === 'high' ? 'warn' : w.level === 'none' && !w.partial ? 'ok' : 'gold'}>{head}</Note>
          <ul className="mt-3 space-y-2 text-[14px] leading-6">
            <li className="flex gap-2"><CloudRain size={17} className="mt-1 shrink-0 text-sky-700" /><span>{w.rain
              ? T(`উজানে (${point.name.bn}) সবচেয়ে ভেজা দুই দিনে ${num(w.rain.mm, 'bn')} মিমি বৃষ্টির পূর্বাভাস, ${day(w.rain.from)} থেকে ${day(w.rain.to)}।`, `Upstream (${point.name.en}), ${w.rain.mm} mm is forecast over the wettest two days, ${day(w.rain.from)} to ${day(w.rain.to)}.`)
              : T('উজানের বৃষ্টির পূর্বাভাস আনা যায়নি।', 'The upstream rain forecast could not be fetched.')}</span></li>
            <li className="flex gap-2"><Waves size={17} className="mt-1 shrink-0 text-sky-700" /><span>{!w.flow ? T('নদীর পূর্বাভাস আনা যায়নি।', 'The river forecast could not be fetched.')
              : w.flow.found ? T(`নদীর প্রবাহ ${day(w.flow.first)} থেকে এখানকার স্বাভাবিকের চেয়ে অনেক উঁচু হতে পারে।`, `River flow may be well above normal for this place from ${day(w.flow.first)}.`)
                : T('৩০ দিনের পূর্বাভাসে নদীর প্রবাহ স্বাভাবিক সীমার মধ্যে।', 'River flow stays in its normal range in the 30-day forecast.')}</span></li>
          </ul>
          <p className="mt-3 text-[12.5px] leading-5 text-muted">{at ? T(`সংরক্ষিত কপি, ${day(new Date(at).toISOString().slice(0, 10))}। `, `Saved copy from ${day(new Date(at).toISOString().slice(0, 10))}. `) : ''}{T('বৃষ্টি Open-Meteo, নদী GloFAS মডেল; মাপযন্ত্রের পাঠ নয়। সরকারি সতর্কতা: ffwc.gov.bd বা ১০৯০।', 'Rain from Open-Meteo, river from the GloFAS model; not gauge readings. Official warnings: ffwc.gov.bd or call 1090.')}</p>
        </>
      ))}
      {ffwcOfflineSim && <Practice />}
    </Card>
  );
}
