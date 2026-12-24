// Public home, redesign step 5: a live strip for the three demo places (Barind, haor, coast), each run through the
// same hazard list a farmer sees, with one tap into that sample farmer's home; an "April heat at flowering" switch
// that replaces the live forecast with a SIMULATED one and marks every number it changed; the calculated → cited →
// AI chain the app keeps apart; and the sources behind the strip. Logic in engine/demoPlaces.js.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator, BookOpenCheck, Sparkles, FlaskConical, ExternalLink, Thermometer, Snowflake, CloudRain, Waves, ShieldCheck, AlertTriangle } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import Film from '../media/Film';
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
// 16 Dec 2026: each card opens on a moving picture of its landscape, shows how old the forecast is, and draws the 16 days it checked: each day's high and low as a
// bar, the rain under it, and Boro's heat limit at flowering (36 °C, crops.js boro_heat) as a dashed line.
// 24 Dec 2026: the pictures are 3D films made in Blender (media/Film.jsx, scripts/build/film/shots.py), one kind of land each:
// dry Barind, haor under the hills, a tidal river. They are illustrations, not views of these upazilas, and the label says so.
const HEAT_LIMIT = CROP.rules?.find((r) => r.id === 'boro_heat')?.thr ?? null;
const LS_CSS = `
.ls-a{transform-box:fill-box;will-change:transform,opacity}
.ls-v{will-change:transform,opacity}
@keyframes ls-ping{0%{transform:scale(1);opacity:.72}100%{transform:scale(2.6);opacity:0}}
@keyframes ls-grow{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes ls-dash{to{stroke-dashoffset:-16}}
@keyframes ls-flow{0%{transform:translateX(-6px);opacity:0}30%,70%{opacity:1}100%{transform:translateX(6px);opacity:0}}
.ls-card{transition:transform .38s cubic-bezier(.2,.8,.2,1),box-shadow .38s}
.ls-card:hover{transform:translateY(-4px);box-shadow:0 24px 44px -24px rgba(15,55,28,.46)}
.ls-scene::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(120deg,transparent 30%,rgba(255,255,255,.22) 50%,transparent 70%);transform:translateX(-110%);transition:transform .75s cubic-bezier(.2,.8,.2,1)}
.ls-film{transition:transform 1.4s cubic-bezier(.2,.8,.2,1)}
.ls-card:hover .ls-film{transform:scale(1.06)}
.ls-card:hover .ls-scene::after{transform:translateX(110%)}
@media (prefers-reduced-motion:reduce){.ls-a,.ls-v,.ls-bar,.ls-ping{animation:none!important}.ls-scene::after{display:none}}
`;

// The 16 days the card checked: high–low bars, rain below, and the flowering heat limit.
function ForecastBars({ days, sim, lang, T }) {
  if (!days?.length) return null;
  const W = 300, H = 92, top = 6, tH = 52, rainTop = 66, rH = 20;
  const hi = Math.max(38, ...days.map((d) => d.tmax ?? 0)), lo = Math.min(...days.map((d) => d.tmin ?? d.tmax ?? 20)) - 2;
  const y = (t) => top + tH - ((t - lo) / (hi - lo)) * tH;
  const maxRain = Math.max(10, ...days.map((d) => d.rain ?? 0));
  const bw = W / days.length;
  const tone = (t) => (t >= (HEAT_LIMIT ?? 99) ? '#dc2626' : t >= 33 ? '#f59e0b' : t >= 26 ? '#eab308' : '#38bdf8');
  return (
    <figure className="mt-3 rounded-xl bg-canvas px-2 pb-1.5 pt-2">
      <figcaption className="flex items-center justify-between px-1 text-[11px] text-muted">
        <span>{T('১৬ দিন: সর্বোচ্চ–সর্বনিম্ন তাপ, বৃষ্টি', '16 days: high–low, rain')}</span>
        {HEAT_LIMIT && <span className="inline-flex items-center gap-1"><span className="inline-block h-0 w-3 border-t-2 border-dashed border-red-500" />{T(`ফুলের সময় তাপসীমা ${bnDigits(HEAT_LIMIT)}°`, `Flowering limit ${HEAT_LIMIT}°`)}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 h-auto w-full" role="img" aria-label={T('আগামী ১৬ দিনের তাপ ও বৃষ্টির চার্ট', 'Chart of the next 16 days of temperature and rain')}>
        {HEAT_LIMIT && HEAT_LIMIT <= hi && <path d={`M0 ${y(HEAT_LIMIT)} H${W}`} stroke="#ef4444" strokeWidth="1.2" strokeDasharray="4 4" className="ls-a" style={{ animation: 'ls-dash 1.6s linear infinite' }} />}
        {days.map((d, i) => {
          const x = i * bw + bw * 0.22, w = bw * 0.56;
          const a = y(d.tmax ?? lo), b = y(d.tmin ?? (d.tmax ?? lo) - 8);
          const r = ((d.rain ?? 0) / maxRain) * rH;
          return (
            <g key={d.d}>
              <title>{`${d.d}: ${d.tmax ?? '–'}° / ${d.tmin ?? '–'}°, ${d.rain ?? 0} mm${sim ? ' (simulated)' : ''}`}</title>
              <rect className="ls-bar ls-a" x={x} y={a} width={w} height={Math.max(2, b - a)} rx={w / 2} fill={tone(d.tmax ?? 0)} style={{ transformOrigin: '50% 100%', animation: `ls-grow .7s cubic-bezier(.2,.8,.2,1) ${i * 35}ms both` }} />
              {r > 0.3 && <rect className="ls-bar ls-a" x={x} y={rainTop} width={w} height={r} rx="1.5" fill="#3b82f6" opacity=".75" style={{ transformOrigin: '50% 0%', animation: `ls-grow .7s ease-out ${300 + i * 35}ms both` }} />}
            </g>
          );
        })}
        <path d={`M0 ${rainTop - 1} H${W}`} stroke="#cbd5d1" strokeWidth=".6" />
        {days.every((d) => !(d.rain > 0.3)) && <text x={W / 2} y={rainTop + 12} fontSize="8.5" fill="#6b7a72" textAnchor="middle">{T('এই ১৬ দিনে বৃষ্টির পূর্বাভাস নেই', 'No rain in these 16 days')}</text>}
        <text x="2" y={H - 1} fontSize="8" fill="#6b7a72">{fmtDate(parseD(days[0].d), lang)}</text>
        <text x={W - 2} y={H - 1} fontSize="8" fill="#6b7a72" textAnchor="end">{fmtDate(parseD(days[days.length - 1].d), lang)}</text>
      </svg>
    </figure>
  );
}
const parseD = (s) => { const [Y, M, D] = s.split('-').map(Number); return new Date(Y, M - 1, D); };
const HZ_ICON = { heat: Thermometer, cold: Snowflake, rain: CloudRain, flood: Waves, haor_flash_flood: Waves, water: AlertTriangle };

const ageText = (t, T) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 60 ? T(`${bnDigits(m)} মি আগে`, `${m} min ago`) : T(`${bnDigits(Math.round(m / 60))} ঘণ্টা আগে`, `${Math.round(m / 60)} h ago`); };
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
      <style>{LS_CSS}</style>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-primary-700"><span className="relative inline-flex h-2.5 w-2.5"><span className="ls-ping absolute inset-0 rounded-full bg-emerald-500" style={{ animation: 'ls-ping 1.6s ease-out infinite' }} /><span className="relative h-2.5 w-2.5 rounded-full bg-emerald-500" /></span>{T('এখনকার পূর্বাভাস, তিন জায়গায়', 'Live now, in three places')}</p>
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
    const next16 = (w, t) => (w.days ?? []).filter((x) => parseD(x.d) > t).slice(0, 16);
    if (!sim) return { ...placeBrief({ wx, river, riverCell: cell, today, crop: CROP, plantT, field: p.field }), today, changed: null, days: next16(wx, today) };
    const s = simulateFloweringHeat({ wx, crop: CROP, plantT });
    if (!s) return null;
    // The river is left out of the simulation: its live flow belongs to today, not to the simulated April day.
    return { ...placeBrief({ wx: s.wx, today: s.today, crop: CROP, plantT, field: p.field }), today: s.today, changed: s.changed, days: next16(s.wx, s.today) };
  }, [wx, river, cell, sim, today, plantT, p.field]);
  const open = () => { dispatch({ type: 'chooseFarmer', id: p.farmerId }); navigate('/farmer'); };
  const hz = view?.hz?.hazards ?? [];
  return (
    <article className={`ls-card flex flex-col overflow-hidden rounded-2xl bg-white shadow-xs ring-1 ${sim ? 'ring-clay-300' : 'ring-border/80'}`}>
      <div className="ls-scene relative h-[148px] overflow-hidden bg-primary-100" aria-hidden="true">
        <Film name={p.id} className="ls-film" />
        <span className="absolute left-3 top-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/88 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-ink shadow-sm backdrop-blur-sm ring-1 ring-black/5">
          {sim ? <><FlaskConical size={11} className="text-clay-700" />{T('অনুকরণ', 'Simulated')}</>
            : wx ? <><span className="relative inline-flex h-2 w-2">{!wx.saved && <span className="ls-ping absolute inset-0 rounded-full bg-emerald-500" style={{ animation: 'ls-ping 1.8s ease-out infinite' }} />}<span className={`relative h-2 w-2 rounded-full ${wx.saved ? 'bg-amber-500' : 'bg-emerald-500'}`} /></span>{wx.saved ? T('রাখা কপি', 'Saved copy') : T('লাইভ', 'Live')}{wx.fetched ? ` · ${ageText(wx.fetched, T)}` : ''}</>
              : <><span className="ls-ping h-2 w-2 rounded-full bg-primary-500" style={{ animation: 'ls-ping 1.4s ease-out infinite' }} />{T('আসছে', 'Loading')}</>}
        </span>
        <span className="absolute bottom-1.5 right-2.5 rounded-full bg-black/50 px-2 py-0.5 text-[10.5px] font-medium text-white/95 backdrop-blur-[2px]">{T('3D চিত্র', '3D illustration')}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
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
              <ForecastBars days={view.days} sim={sim} lang={lang} T={T} />
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label={T('ঝুঁকি', 'Risks')}>
                {hz.length ? hz.map((h) => (
                  <li key={h.id} className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${h.severity === 'high' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
                    {(() => { const I = HZ_ICON[h.id] ?? AlertTriangle; return <I size={13} aria-hidden />; })()}{L(HAZARD_NAMES[h.id])}{h.daysAhead != null && h.daysAhead > 0 ? T(` · ${bnDigits(h.daysAhead)} দিনে`, ` · in ${h.daysAhead}d`) : ''}{sim && h.id === 'heat' && <Sim />}
                  </li>
                )) : <li className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[12.5px] font-semibold text-emerald-900"><ShieldCheck size={13} aria-hidden />{T('দেখা কোনো ঝুঁকি নেই', 'No risk found')}</li>}
              </ul>
              {!sim && !cell?.applies && <p className="mt-2 text-[12px] text-muted">{T('নদীর প্রবাহ এখানে দেখা হয় না (জোয়ার-ভাটার এলাকা)।', 'River flow is not checked here (tidal).')}</p>}
              {wx?.saved && <p className="mt-2 text-[12px] text-muted">{T('ফোনে রাখা কপি থেকে।', 'From the saved copy on this device.')}</p>}
            </>
          )}
      <button type="button" onClick={open} className="mt-auto inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start pt-3 text-[14.5px] font-semibold text-primary-800 hover:underline">
        {T('এই জমিটি খুলুন', 'Open this farm')}<ArrowRight size={16} aria-hidden />
      </button>
      </div>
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
        <li key={title} className="ls-card relative rounded-2xl bg-canvas p-3.5 ring-1 ring-border/70">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-white text-primary-800 ring-1 ring-border"><Icon size={16} aria-hidden /></span>
            <span className="text-[15px] font-bold">{title}</span>
            <span className="ml-auto"><Tags list={tags} /></span>
          </div>
          <p className="mt-1.5 text-[13px] leading-5 text-muted">{body}</p>
          {i < steps.length - 1 && <span className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-white text-primary-700 shadow ring-1 ring-border sm:grid" aria-hidden><ArrowRight size={13} className="ls-a" style={{ animation: 'ls-flow 1.6s ease-in-out infinite' }} /></span>}
        </li>
      ))}
    </ol>
  );
}
