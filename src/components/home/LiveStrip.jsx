// Public home, redesign step 5: a live strip for the three demo places (Barind, haor, coast), each run through the
// same hazard list a farmer sees, with one tap into that sample farmer's home; an "April heat at flowering" switch
// that replaces the live forecast with a SIMULATED one and marks every number it changed; the calculated → cited →
// AI chain the app keeps apart; and the sources behind the strip. Logic in engine/demoPlaces.js.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator, BookOpenCheck, Sparkles, FlaskConical, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { DEMO_PLACES, seasonPlantT, placeBrief, simulateFloweringHeat } from '../../engine/demoPlaces';
import { HAZARD_NAMES } from '../../engine/farmerHome';
import { RABI_CROPS, cropName } from '../../engine/crops';
import { fetchLiveWeather } from '../../engine/water';
import { fetchRiverForecast } from '../../engine/riverFlood';
import { withSavedCopy, rebaseWeather } from '../../engine/savedCopy';
import { num, bnDigits, iso, fmtDate, todayDhaka } from '../../engine/dates';
import { UPAZILAS } from '../../data/upazilas';
import { STORAGE_PREFIX } from '../../config/brand';
import glofasCells from '../../data/water/glofas_cells.json';

const CROP = RABI_CROPS.boro; // all three demo farmers grow Boro in the dry season
const store = () => { try { return window.localStorage; } catch { return null; } };

function Sim() {
  const { T } = useStore();
  return <span className="ml-1 rounded border border-dashed border-clay-300 bg-clay-50 px-1 py-px align-middle text-[10.5px] font-bold uppercase tracking-wide text-clay-700">{T('অনুকরণ', 'Simulated')}</span>;
}

function usePlace(p, lat, lon) {
  const [st, setSt] = useState({ wx: undefined, river: null });
  const cell = glofasCells.upazilas[p.id] ?? null;
  useEffect(() => {
    let alive = true;
    if (!Number.isFinite(lat)) return undefined;
    const todayISO = iso(todayDhaka());
    withSavedCopy(() => fetchLiveWeather(lat, lon), store(), `${STORAGE_PREFIX}.wx.${lat.toFixed(2)},${lon.toFixed(2)}`, { rebase: (w) => rebaseWeather(w, todayISO) })
      .then((wx) => { if (alive) setSt((x) => ({ ...x, wx: wx || null })); });
    if (cell?.applies) withSavedCopy(() => fetchRiverForecast(cell.cell[0], cell.cell[1]), store(), `${STORAGE_PREFIX}.river.${cell.cell.join(',')}`)
      .then((r) => { if (alive) setSt((x) => ({ ...x, river: r })); });
    return () => { alive = false; };
  }, [lat, lon, cell]);
  return { ...st, cell };
}

export default function LiveStrip() {
  const { T, s } = useStore();
  const [sim, setSim] = useState(false);
  return (
    <section aria-labelledby="live-strip-h" className="page-shell py-12 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-wide text-primary-700">{T('এখনকার পূর্বাভাস, তিন জায়গায়', 'Live now, in three places')}</p>
          <h2 id="live-strip-h" className="mt-1 font-display text-[28px] font-bold leading-tight sm:text-[36px]">{T('কৃষক নিজের জমিতে যা দেখেন', 'What a farmer sees on their own field')}</h2>
          <p className="mt-1 max-w-2xl text-[14.5px] text-muted">{T('আগামী ১৬ দিনের পূর্বাভাস প্রতিটি নমুনা কৃষকের বোরো জমির নিয়মে চালানো। কৃষক নমুনা; আবহাওয়া আর নদী আসল।', 'The next 16 days of forecast run through each sample farmer’s Boro field rules. The farmers are sample; the weather and river are real.')}</p>
        </div>
        <button type="button" aria-pressed={sim} onClick={() => setSim(!sim)}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-[14px] font-semibold ring-1 transition ${sim ? 'bg-clay-700 text-white ring-clay-700' : 'bg-white text-ink ring-border hover:ring-clay-300'}`}>
          <FlaskConical size={16} aria-hidden />{sim ? T('অনুকরণ চলছে: বন্ধ করুন', 'Simulation on: turn off') : T('এপ্রিলের গরম, ফুল আসার সময়', 'April heat at flowering')}
        </button>
      </div>
      {sim && <p className="mt-3 rounded-xl border border-dashed border-clay-300 bg-clay-50 px-3 py-2 text-[13.5px] text-clay-700">{T(
        'অনুকরণ: "আজ" ধরা হয়েছে বোরোর ফুল আসার ৩ দিন আগে, আর তিন দিন তাপমাত্রা ফসলের সীমার ওপরে বসানো। এটি পূর্বাভাস নয়; বদলানো প্রতিটি সংখ্যায় "অনুকরণ" লেখা।',
        'Simulated: "today" is set 3 days before Boro flowering, and three days are lifted above the crop’s heat limit. This is not a forecast; every number it changed is marked Simulated.')}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {DEMO_PLACES.map((p) => <PlaceCard key={p.id} p={p} sim={sim} lang={s.lang} />)}
      </div>
      <TrustChain />
      <p className="mt-4 text-[12.5px] leading-5 text-muted">
        {T('উৎস: ', 'Sources: ')}
        <a className="underline underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo {T('পূর্বাভাস', 'forecast')}<ExternalLink size={10} className="ml-0.5 inline" aria-hidden /></a>
        {' · '}<a className="underline underline-offset-2" href="https://www.globalfloods.eu/" target="_blank" rel="noreferrer">GloFAS v4 {T('নদীর প্রবাহ', 'river flow')}<ExternalLink size={10} className="ml-0.5 inline" aria-hidden /></a>
        {' · '}{T('বাংলাদেশ আবহাওয়া অধিদপ্তরের ভারী বৃষ্টি ও তাপপ্রবাহের সীমা', 'BMD heavy-rain and heatwave limits')}
        {' · '}{T('ফসলের তাপ-সীমা: BRRI / FAO-56 মানদণ্ড', 'crop heat limits: BRRI / FAO-56 standards')}
      </p>
    </section>
  );
}

function PlaceCard({ p, sim, lang }) {
  const { T, L, farmerOf, dispatch } = useStore();
  const navigate = useNavigate();
  const f = farmerOf(p.farmerId);
  const upz = UPAZILAS[p.id];
  const { wx, river, cell } = usePlace(p, f?.lat, f?.lon);
  const today = todayDhaka();
  const plantT = seasonPlantT(CROP, today);
  const view = useMemo(() => {
    if (!wx) return null;
    if (!sim) return { ...placeBrief({ wx, river, riverCell: cell, today, crop: CROP, plantT, field: p.field }), today, changed: null };
    const s = simulateFloweringHeat({ wx, crop: CROP, plantT });
    if (!s) return null;
    // The river is left out of the simulation: its live flow belongs to today, not to the simulated April day.
    return { ...placeBrief({ wx: s.wx, today: s.today, crop: CROP, plantT, field: p.field }), today: s.today, changed: s.changed };
  }, [wx, river, cell, sim, today, plantT, p.field]);
  const open = () => { dispatch({ type: 'chooseFarmer', id: p.farmerId }); navigate('/farmer'); };
  const hz = view?.hz?.hazards ?? [];
  return (
    <article className={`flex flex-col rounded-2xl bg-white p-4 shadow-xs ring-1 ${sim ? 'ring-clay-300' : 'ring-border/80'}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-[17px] font-bold">{L(upz?.name)}</h3>
          <p className="text-[13px] text-muted">{L(p.kind)}</p>
        </div>
        <Tags list={sim ? ['MODEL', 'RULE'] : ['MODEL', 'RULE', 'DEMO']} />
      </div>
      <p className="mt-1 text-[13px] text-muted">{T('নমুনা কৃষক', 'Sample farmer')}: {L(f?.name)} · {cropName('boro', lang)}</p>
      {wx === undefined ? <p className="mt-3 text-[14px] text-muted">{T('পূর্বাভাস আসছে…', 'Fetching the forecast…')}</p>
        : !view ? <p className="mt-3 text-[14px] text-muted">{T('পূর্বাভাস পাওয়া যায়নি, তাই এখন দেখা হয়নি।', 'The forecast could not be fetched, so it is not checked now.')}</p>
          : (
            <>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('আজ', 'Today')}</dt><dd className="text-[13px] font-bold">{fmtDate(view.today, lang)}{sim && <Sim />}</dd></div>
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('সর্বোচ্চ তাপ', 'Hottest day')}</dt><dd className="text-[15px] font-bold tabular">{view.maxT == null ? '–' : `${num(Math.round(view.maxT * 10) / 10, lang)}°`}{sim && <Sim />}</dd></div>
                <div className="rounded-xl bg-canvas px-1.5 py-2"><dt className="text-[11.5px] text-muted">{T('১৬ দিনে বৃষ্টি', 'Rain, 16 days')}</dt><dd className="text-[15px] font-bold tabular">{view.rain16 == null ? '–' : T(`${bnDigits(view.rain16)} মিমি`, `${view.rain16} mm`)}</dd></div>
              </dl>
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={T('ঝুঁকি', 'Risks')}>
                {hz.length ? hz.map((h) => (
                  <li key={h.id} className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${h.severity === 'high' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                    {L(HAZARD_NAMES[h.id])}{h.daysAhead != null && h.daysAhead > 0 ? T(` · ${bnDigits(h.daysAhead)} দিনে`, ` · in ${h.daysAhead}d`) : ''}{sim && h.id === 'heat' && <Sim />}
                  </li>
                )) : <li className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[12.5px] font-semibold text-emerald-900">{T('দেখা কোনো ঝুঁকি নেই', 'No risk found')}</li>}
              </ul>
              {!sim && !cell?.applies && <p className="mt-2 text-[12px] text-muted">{T('নদীর প্রবাহ এখানে দেখা হয় না (জোয়ার-ভাটার এলাকা)।', 'River flow is not checked here (tidal).')}</p>}
              {wx?.saved && <p className="mt-2 text-[12px] text-muted">{T('ফোনে রাখা কপি থেকে।', 'From the saved copy on this device.')}</p>}
            </>
          )}
      <button type="button" onClick={open} className="mt-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start pt-3 text-[14.5px] font-semibold text-primary-800 hover:underline">
        {T('এই জমিটি খুলুন', 'Open this farm')}<ArrowRight size={16} aria-hidden />
      </button>
    </article>
  );
}

// What the app calculates, what it cites, and what an AI writes, kept apart on every card.
function TrustChain() {
  const { T } = useStore();
  const steps = [
    [Calculator, T('হিসাব', 'Calculated'), T('পূর্বাভাস, নদীর প্রবাহ আর মাটির সংখ্যা নিয়মে চালানো: একই ইনপুটে একই উত্তর।', 'Forecast, river flow and soil numbers run through fixed rules: same input, same answer.'), ['MODEL', 'RULE']],
    [BookOpenCheck, T('উদ্ধৃতি', 'Cited'), T('পরামর্শের পাশে উৎসের নিজের কথা, পাতা আর লিংকসহ।', 'Advice sits next to the source’s own words, with page and link.'), ['RECORD']],
    [Sparkles, T('এআই', 'AI'), T('এআই শুধু সহজ ভাষায় বলে; প্রতিটি সংখ্যা হিসাবের সঙ্গে মিলিয়ে দেখা হয়।', 'AI only puts it in plain words; every number it writes is checked against the calculation.'), ['AI']],
  ];
  return (
    <ol className="mt-6 grid gap-2 sm:grid-cols-3" aria-label={T('হিসাব থেকে উদ্ধৃতি থেকে এআই', 'Calculated, then cited, then AI')}>
      {steps.map(([Icon, title, body, tags], i) => (
        <li key={title} className="relative rounded-2xl bg-canvas p-3.5 ring-1 ring-border/70">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-primary-800 ring-1 ring-border"><Icon size={16} aria-hidden /></span>
            <span className="text-[15px] font-bold">{title}</span>
            <span className="ml-auto"><Tags list={tags} /></span>
          </div>
          <p className="mt-1.5 text-[13px] leading-5 text-muted">{body}</p>
          {i < steps.length - 1 && <ArrowRight size={16} className="absolute -right-3 top-1/2 hidden -translate-y-1/2 text-muted sm:block" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}
