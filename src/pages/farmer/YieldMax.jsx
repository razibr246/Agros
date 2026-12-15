// YieldMax: yield across seasons. Next year's national yield from the FAOSTAT record (time-series models scored
// walk-forward), sowing-day scenarios through 25 seasons of this place's weather, and a hindcast of whether the advice
// would have helped, picked only from earlier seasons. All numbers from engine/yieldMax.js.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { TrendingUp, CalendarRange, History, Sparkles, ArrowRight, Droplets, CheckCircle2, Sprout, Mic } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags, WhyButton } from '../../components/ui';
import { RABI_CROPS } from '../../engine/crops';
import { yieldForecast, sowingScenarios, hindcastAdvice, MODELS, RECORD_OF, SHIFTS } from '../../engine/yieldMax';
import { num, bnDigits, ymd, addDays, fmtDate, fmtBangla } from '../../engine/dates';
import records from '../../data/harvest/harvest_records.json';

const CROPS = ['boro', 'wheat', 'mustard', 'lentil', 'tomato'];
const OUTCOME = {
  saved: { c: '#16a34a', bn: 'পরামর্শে বাঁচত', en: 'Advice kept it safe' },
  cost: { c: '#dc2626', bn: 'পরামর্শে ক্ষতি', en: 'Advice made it worse' },
  both_safe: { c: '#bbf7d0', bn: 'দুটোতেই ঠিক', en: 'Safe either way' },
  both_crossed: { c: '#fde68a', bn: 'দুটোতেই সীমা পার', en: 'Crossed either way' },
};

export default function YieldMax() {
  const { s, T, L, clim, upazila, chosen } = useStore();
  const lang = s.lang;
  const [crop, setCrop] = useState(() => (CROPS.includes(chosen?.crop?.id) ? chosen.crop.id : 'boro'));
  const c = RABI_CROPS[crop];
  const series = records.crops[RECORD_OF[crop]];
  const fc = useMemo(() => yieldForecast(series?.records), [series]);
  const scen = useMemo(() => sowingScenarios(clim, [c])[0] ?? null, [clim, c]);
  const hc = useMemo(() => hindcastAdvice(clim, c), [clim, c]);
  const place = L(upazila.name);
  const n2 = (v, dp = 2) => num(v, lang, { dp });
  const dg = (x) => (lang === 'bn' ? bnDigits(x) : String(x));
  const pct = (v) => `${num(v * 100, lang, { dp: 1 })}%`;
  const shiftLabel = (d) => (d === 0 ? T('সাধারণ দিন', 'Usual day') : d < 0 ? T(`${bnDigits(-d)} দিন আগে`, `${-d} days earlier`) : T(`${bnDigits(d)} দিন পরে`, `${d} days later`));
  const bestRow = scen ? [...scen.rows].sort((a, b) => b.all.safe - a.all.safe || Math.abs(a.shift) - Math.abs(b.shift))[0] : null;
  const usualRow = scen ? scen.rows.find((r) => r.shift === 0) ?? null : null;
  const [pickedShift, setPickedShift] = useState(null);
  const activeRow = scen ? (scen.rows.find((r) => r.shift === pickedShift) ?? bestRow) : null;
  const baseDate = ymd(c.plant.prevYear ? 2026 : 2027, c.plant.m, c.plant.d);
  const bestDate = bestRow ? addDays(baseDate, bestRow.shift) : baseDate;
  const activeDate = activeRow ? addDays(baseDate, activeRow.shift) : baseDate;
  const harvestDate = addDays(bestDate, c.days);
  const chart = fc ? [...fc.history.map((r) => ({ year: r.year, actual: r.actual, pred: r.pred })), { year: fc.forecast.year, pred: fc.forecast.yieldTHa, band: [fc.forecast.low, fc.forecast.high] }] : [];

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('মৌসুমি সিদ্ধান্ত সহায়ক · IRRI ও FAO ধাঁচ', 'Season decision support · IRRI & FAO style')} title={T('সঠিক বপন ও ফলন', 'Sowing & Yield')}
        subtitle={T('কোন তারিখে বুনলে আবহাওয়ার ঝুঁকি সবচেয়ে কম, আগামী মৌসুমে সম্ভাব্য ফলন কেমন, এবং আগের ২৫ মৌসুমে এই পরামর্শ মানলে কী হতো—সব আসল তথ্যে যাচাই করা।', 'Which sowing date keeps weather risk lowest, what next season’s yield may look like, and what following this advice would have done across 25 past seasons—checked on real records.')}
        tags={['RECORD', 'MODEL', 'RULE']} />

      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={T('ফসল', 'Crop')}>
        {CROPS.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={crop === id} onClick={() => { setCrop(id); setPickedShift(null); }}
            className={`min-h-11 rounded-2xl px-4 text-[15px] font-bold ring-1 transition cursor-pointer ${crop === id ? 'bg-primary-800 text-white ring-primary-800' : 'bg-white text-ink ring-line hover:bg-primary-50'}`}>
            {L(RABI_CROPS[id].name)}
          </button>
        ))}
      </div>

      {scen && bestRow && (
        <Card className="p-5 border-primary-200/80">
          <div className="grid gap-5 lg:grid-cols-[1.25fr_.75fr] lg:items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-primary-900">
                <Sparkles size={13} className="text-primary-700" aria-hidden />
                {T(`${place}-এর জন্য সেরা বপন সময়`, `Best sowing window for ${place}`)}
              </div>
              <h2 className="mt-2.5 text-[22px] font-bold leading-snug text-ink sm:text-[26px]">
                {L(c.name)}: <span className="text-primary-800">{fmtDate(bestDate, lang)}</span>{' '}
                <span className="text-[15px] font-semibold text-muted">({shiftLabel(bestRow.shift)})</span>
              </h2>
              <p className="mt-1.5 text-[14.5px] leading-6 text-muted">
                {usualRow && bestRow.all.safe > usualRow.all.safe
                  ? T(
                    `সাধারণ তারিখের (${fmtDate(baseDate, 'bn')}, নিরাপদ ${dg(usualRow.all.safe)}/${dg(usualRow.all.n)} মৌসুম) চেয়ে এই দিনে বুনলে আবহাওয়ার ঝুঁকি কম—${dg(bestRow.all.safe)}/${dg(bestRow.all.n)} মৌসুমে ফসল নিরাপদ সীমায় থাকে। সম্ভাব্য ফসল তোলার সময়: ${fmtBangla(harvestDate, 'bn')}।`,
                    `Sowing on this date keeps weather risk lower than the usual date (${fmtDate(baseDate, 'en')}, ${usualRow.all.safe}/${usualRow.all.n} safe seasons)—safe in ${bestRow.all.safe}/${bestRow.all.n} seasons. Expected harvest: ${fmtDate(harvestDate, 'en')}.`
                  )
                  : T(
                    `২৫ মৌসুমের নাসার আবহাওয়ায় ${dg(bestRow.all.safe)}/${dg(bestRow.all.n)} মৌসুমে ফসল নিরাপদ সীমায় থাকে। সম্ভাব্য ফসল তোলার সময়: ${fmtBangla(harvestDate, 'bn')}।`,
                    `Safe under weather limits in ${bestRow.all.safe}/${bestRow.all.n} of 25 NASA seasons. Expected harvest: ${fmtDate(harvestDate, 'en')}.`
                  )}
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <Link to="/farmer/plan" className="btn-gloss inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-white">
                  <Sprout size={15} aria-hidden />
                  {T('পরিকল্পনায় এই তারিখ দেখুন', 'Apply in My Plan')}
                  <ArrowRight size={14} aria-hidden />
                </Link>
                <Link to="/farmer/today" className="glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-ink">
                  <Droplets size={15} className="text-sky-600" aria-hidden />
                  {T('১৬ দিনের সেচ তালিকা', '16-day irrigation plan')}
                </Link>
                <Link to="/farmer/voice" className="glass-pill inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 py-2 text-[14px] font-semibold text-ink">
                  <Mic size={15} className="text-primary-700" aria-hidden />
                  {T('বাংলায় শুনুন', 'Ask by voice')}
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-primary-200/70 bg-white/80 p-4 space-y-2.5">
              <div className="text-[12px] font-bold uppercase tracking-wider text-primary-800">
                {T('মাঠ প্রস্তুতির ৩টি ধাপ (IRRI/FAO)', '3-Step Field Readiness (IRRI/FAO)')}
              </div>
              <div className="flex items-start gap-2 text-[13.5px] leading-5">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-primary-700" aria-hidden />
                <span>{bestRow.shift < 0
                  ? T('আমন ধান কাটার পরপরই জমি তৈরি করে নিন যাতে নির্ধারিত তারিখে বোনা যায়।', 'Clear and prep the plot right after Aman harvest to hit the earlier date.')
                  : T('সাধারণ সময়ের সাথে মিলিয়ে জমির জো অবস্থা দেখে বপন শুরু করুন।', 'Check soil tilth and moisture around your usual sowing window.')}</span>
              </div>
              <div className="flex items-start gap-2 text-[13.5px] leading-5">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-sky-600" aria-hidden />
                <span>{c.water === 'High'
                  ? T('পানি সাশ্রয়ে পর্যায়ক্রমিক ভেজানো ও শুকানো (AWD) পদ্ধতি অনুসরণ করুন।', 'Use Alternate Wetting & Drying (AWD) to cut irrigation cost and methane.')
                  : T('মাটির আর্দ্রতা দেখে শুধু প্রয়োজনের দিনে হালকা সেচ দিন।', 'Irrigate only on stress days based on your 16-day soil moisture balance.')}</span>
              </div>
              <div className="flex items-start gap-2 text-[13.5px] leading-5">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-paddy-700" aria-hidden />
                <span>{bestRow.topRule
                  ? T(`মূল আবহাওয়া ঝুঁকি: ${L(bestRow.topRule.rule)} — ফুল আসার সময় সতর্ক থাকুন।`, `Top weather risk: ${L(bestRow.topRule.rule)} — watch flowering stage.`)
                  : T('প্রতি সপ্তাহে মাঠের সংকেত ও রোগের ছবি যাচাই করুন।', 'Monitor weekly satellite signals and leaf health.')}</span>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {fc && (
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[18px] font-bold"><TrendingUp size={19} className="text-primary-700" aria-hidden />{T(`${bnDigits(fc.forecast.year)} সালের দেশের গড় ফলন`, `National yield in ${fc.forecast.year}`)} <Tags list={['RECORD', 'MODEL']} /></h2>
            <p className="mt-1 text-[13px] text-muted">{L(series.name)} · FAOSTAT {dg(1961)}–{dg(fc.lastYear)}</p>
            <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
              <div><div className="font-display text-[34px] font-bold tabular">{n2(fc.forecast.yieldTHa)} <span className="text-[16px] font-semibold text-muted">{T('টন/হে', 't/ha')}</span></div>
                <div className="text-[13.5px] text-muted">{T(`৮০% সম্ভাব্য সীমা ${n2(fc.forecast.low)}–${n2(fc.forecast.high)}`, `80% range ${n2(fc.forecast.low)}–${n2(fc.forecast.high)}`)}</div></div>
              <div className="text-[13.5px]">{T(`${bnDigits(fc.lastYear)}: ${n2(fc.lastYield)} টন/হে`, `${fc.lastYear}: ${n2(fc.lastYield)} t/ha`)}</div>
            </div>
            <div className="mt-3 h-48">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#eef2ea" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} tickFormatter={(y) => (lang === 'bn' ? bnDigits(y) : y)} />
                  <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} width={44} />
                  <Tooltip formatter={(v) => (Array.isArray(v) ? v.map((x) => x.toFixed(2)).join('–') : Number(v).toFixed(2))} />
                  <Area dataKey="band" stroke="none" fill="#86efac" fillOpacity={0.5} name={T('৮০% সীমা', '80% range')} />
                  <Line dataKey="actual" stroke="#1f2937" strokeWidth={2} dot={{ r: 2 }} name={T('আসল ফলন', 'Actual')} />
                  <Line dataKey="pred" stroke="#16a34a" strokeDasharray="5 4" strokeWidth={2} dot={false} name={T('আগের বছরগুলো থেকে পূর্বাভাস', 'Forecast from earlier years')} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <table className="mt-3 w-full text-[13.5px]">
              <thead><tr className="text-left text-muted"><th className="font-semibold">{T('পদ্ধতি', 'Method')}</th><th className="text-right font-semibold">{T('গড় ভুল', 'Mean error')}</th></tr></thead>
              <tbody>
                {Object.entries(fc.scores).sort((a, b) => a[1].mape - b[1].mape).map(([id, sc]) => (
                  <tr key={id} className={id === fc.best ? 'font-bold' : ''}><td className="py-0.5">{T(MODELS[id].bn, MODELS[id].en)}{id === fc.best ? ' ✓' : ''}</td><td className="text-right tabular">{pct(sc.mape)}</td></tr>
                ))}
              </tbody>
            </table>
            <Note tone={fc.skill > 0.05 ? 'ok' : 'gold'}>
              {fc.skill > 0.05
                ? T(`"গত বছরের মতোই" ধরে নেওয়ার চেয়ে ভুল ${bnDigits(Math.round(fc.skill * 100))}% কম। আগের ভুল থেকে বানানো সীমা ${bnDigits(fc.coverage.tried)} বছরের ${bnDigits(fc.coverage.held)} বছরে আসল ফলন ধরেছে।`,
                  `${Math.round(fc.skill * 100)}% less error than "same as last year". A range built from earlier misses held the real yield in ${fc.coverage.held} of ${fc.coverage.tried} years.`)
                : T(`এই ফসলে কোনো পদ্ধতি "গত বছরের মতোই"-এর চেয়ে ভালো করেনি, তাই সেটাই দেখানো হলো। সীমা ${bnDigits(fc.coverage.tried)} বছরের ${bnDigits(fc.coverage.held)} বছরে ঠিক ছিল।`,
                  `For this crop no method beat "same as last year", so that is what is shown. The range held in ${fc.coverage.held} of ${fc.coverage.tried} years.`)}
            </Note>
            <div className="mt-2"><WhyButton small payload={{ title: T('কীভাবে যাচাই হয়', 'How it is checked'), tags: ['RECORD', 'MODEL'], blocks: [
              { h: T('পদ্ধতি', 'Method'), lines: [T('২০০১ থেকে প্রতিটি বছরের ফলন শুধু তার আগের বছরগুলো দিয়ে অনুমান করা হয়েছে, তারপর আসলটার সঙ্গে মেলানো হয়েছে (ওয়াক-ফরোয়ার্ড)। সবচেয়ে কম গড় ভুলের পদ্ধতি বাছা হয়।', 'Each year’s yield from 2001 is predicted from the years before it only, then compared with what happened (walk-forward). The method with the lowest mean error is used.'),
                T('সীমা: সেই পদ্ধতির আগের ভুলগুলোর ৮০% অংশ (স্প্লিট-কনফরমাল ধাঁচে)।', 'Range: the 80th percentile of that method’s own past misses (split-conformal style).')] },
              { h: T('সীমাবদ্ধতা', 'Limits'), lines: [T('এটা দেশের গড়, এক বছরে একটি সংখ্যা; আপনার জমির ফলন নয়। ধানের হিসাবে বোরো, আউশ, আমন একসঙ্গে। তিনটি পদ্ধতি থেকে সেরাটা বাছায় স্কোর সামান্য আশাবাদী হতে পারে।', 'This is the national average, one number a year, not your field’s yield. Rice combines Boro, Aus and Aman. Picking the best of three methods makes its score slightly optimistic.')] },
            ], sources: ['FAOSTAT Production_Crops_Livestock, Bangladesh (retrieved 27 Nov 2026)'] }} /></div>
          </Card>
        )}

        {scen && (
          <Card className="p-5">
            <h2 className="flex items-center gap-2 text-[18px] font-bold"><CalendarRange size={19} className="text-primary-700" aria-hidden />{T(`${upazila.name.bnIn ?? place} বোনার দিন বদলালে`, `Sowing-day scenarios in ${place}`)} <Tags list={['MODEL', 'RULE']} /></h2>
            <p className="mt-1 text-[13px] text-muted">{T(`প্রতিটি দিন ২০০১–২০২৫-এর ${bnDigits(scen.rows[0].all.n)}টি মৌসুমের আসল আবহাওয়ায় চালানো হয়েছে।`, `Each day replayed through ${scen.rows[0].all.n} seasons of real weather, 2001–2025.`)}</p>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {scen.rows.map((r) => {
                const share = r.all.n ? r.all.safe / r.all.n : 0, top = r === bestRow, selected = r === activeRow;
                return (
                  <button key={r.shift} type="button" onClick={() => setPickedShift(r.shift)}
                    className={`rounded-xl p-2 text-center transition cursor-pointer ${selected ? 'bg-primary-50 ring-2 ring-primary-600 shadow-xs' : top ? 'bg-primary-50/60 ring-1 ring-primary-300' : 'bg-canvas hover:bg-white'}`}>
                    <div className="text-[11.5px] font-semibold text-muted">{shiftLabel(r.shift)}</div>
                    <div className="mx-auto mt-2 flex h-24 w-8 items-end overflow-hidden rounded-lg bg-white ring-1 ring-line">
                      <div className="w-full rounded-t-md transition-all" style={{ height: `${Math.max(3, share * 100)}%`, background: share >= 0.7 ? '#16a34a' : share >= 0.4 ? '#f59e0b' : '#dc2626' }} />
                    </div>
                    <div className="font-display mt-1 text-[17px] font-bold tabular">{dg(r.all.safe)}/{dg(r.all.n)}</div>
                  </button>
                );
              })}
            </div>
            {activeRow && (
              <div className="mt-3 rounded-xl border border-border bg-white/80 px-3.5 py-2.5 text-[13.5px]">
                <span className="font-bold text-ink">{shiftLabel(activeRow.shift)} ({fmtDate(activeDate, lang)}):</span>{' '}
                <span className="text-muted">
                  {T(`${dg(activeRow.all.safe)}/${dg(activeRow.all.n)} মৌসুমে নিরাপদ`, `Safe in ${activeRow.all.safe}/${activeRow.all.n} seasons`)}
                  {activeRow.topRule ? T(` · প্রধান সীমা: ${L(activeRow.topRule.rule)}`, ` · Top limit: ${L(activeRow.topRule.rule)}`) : ''}
                </span>
              </div>
            )}
            <p className="mt-2 text-[13px] text-muted">{T('যেকোনো বারে ট্যাপ করে সেই তারিখের ঝুঁকি দেখুন। সংখ্যা: কত মৌসুমে ফসল আবহাওয়ার সীমার নিচে ছিল।', 'Tap any bar to inspect that date. Number: seasons the crop stayed under its weather limits.')}</p>
            <Note tone="gold">{T('শুধু আবহাওয়ার সীমা দেখা হয়েছে। আগে বুনতে হলে জমি খালি থাকতে হবে (যেমন আমন কাটা শেষ), আর বীজ, শ্রমিক ও সেচ লাগবে; সেগুলো এখানে ধরা হয়নি।', 'Only the weather limits are checked. Sowing earlier needs the land free (the Aman cut), and seed, labour and water; none of that is counted here.')}</Note>
          </Card>
        )}
      </div>

      {hc && (
        <Card className="p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><History size={19} className="text-primary-700" aria-hidden />{T('পরামর্শ মানলে আগে কী হতো?', 'Would the advice have helped?')} <Tags list={['MODEL', 'RULE']} /></h2>
          <p className="mt-1 text-[13.5px] text-muted">{T('প্রতি মৌসুমে বোনার দিন বাছা হয়েছে শুধু তার আগের মৌসুমগুলো দেখে, তারপর সেই মৌসুমের আসল আবহাওয়ায় মেলানো হয়েছে।', 'Each season the sowing day is picked from the earlier seasons only, then checked against that season’s real weather.')}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <Stat label={T('সাধারণ দিনে সীমার নিচে', 'Usual day, under the limits')} value={`${dg(hc.usualSafe)}/${dg(hc.n)}`} />
            <Stat label={T('পরামর্শের দিনে সীমার নিচে', 'Advised day, under the limits')} value={`${dg(hc.advisedSafe)}/${dg(hc.n)}`} strong />
            <Stat label={OUTCOME.saved[lang]} value={dg(hc.saved)} color={OUTCOME.saved.c} />
            <Stat label={OUTCOME.cost[lang]} value={dg(hc.cost)} color={OUTCOME.cost.c} />
          </div>
          <div className="mt-4 flex flex-wrap gap-1">
            {hc.seasons.map((r) => (
              <div key={r.season} title={`${r.season}: ${OUTCOME[r.outcome].en}; ${r.pick === 0 ? 'usual day' : `${r.pick > 0 ? '+' : ''}${r.pick} days`}`}
                className="grid h-12 w-11 place-items-center rounded-lg text-[11px] font-bold" style={{ background: OUTCOME[r.outcome].c, color: r.outcome === 'saved' || r.outcome === 'cost' ? '#fff' : '#1f2937' }}>
                <span>{dg(r.season)}</span>
                <span className="text-[10px] font-semibold opacity-80">{r.pick === 0 ? '0' : `${r.pick > 0 ? '+' : '−'}${dg(Math.abs(r.pick))}`}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-[12px] text-muted">{Object.entries(OUTCOME).map(([k, o]) => <span key={k} className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded" style={{ background: o.c }} />{o[lang]}</span>)}</div>
          <Note tone="info">{T('এটা আসল পুরোনো আবহাওয়ায় পেছন ফিরে যাচাই (ব্যাকটেস্ট), মাঠের পরীক্ষা নয়। সীমা পার হওয়া মানে ঝুঁকির সংকেত, মাপা ফলন-ক্ষতি নয়; তাই টন বা টাকার লাভ দাবি করা হয়নি।', 'A backtest on real past weather, not a field trial. A crossed limit is a warning sign, not a measured yield loss, so no gain in tonnes or taka is claimed.')}</Note>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="text-[17px] font-bold">{T('এই অ্যাপে আর কোথায় এই কাজ হয়', 'Where the rest of this lives in the app')}</h2>
        <ul className="mt-2 space-y-1.5 text-[14px]">
          <li><Link className="font-semibold text-primary-800 underline" to="/farmer/doctor">{T('ফসলের ডাক্তার', 'Crop doctor')}</Link>: {T('ছবি দেখে রোগ চেনা, ফোনেই চলে।', 'spots disease from a photo, on the phone.')}</li>
          <li><Link className="font-semibold text-primary-800 underline" to="/farmer/today">{T('আজকের কাজ', 'Today')}</Link>: {T('১৬ দিনের সেচ পরিকল্পনা, গতিশীল প্রোগ্রামিংয়ে (রিইনফোর্সমেন্ট লার্নিংয়ের পরিকল্পনা-রূপ)।', 'a 16-day watering plan by dynamic programming (the planning form of reinforcement learning).')}</li>
          <li><Link className="font-semibold text-primary-800 underline" to="/farmer/voice">{T('কথা বলে জানুন', 'Ask by voice')}</Link>: {T('মাটির হিসাব সহজ বাংলায়, কথায়।', 'soil numbers in plain Bangla, spoken.')}</li>
          <li><Link className="font-semibold text-primary-800 underline" to="/farmer/signals">{T('মাঠের সংকেত', 'Field signals')}</Link>: {T('স্যাটেলাইটে জমির সবুজ আর পানি।', 'the field’s greenness and water from satellite.')}</li>
        </ul>
        <p className="mt-2 text-[12.5px] text-muted">{T('পোকা ছড়ানোর পূর্বাভাস নেই: সেজন্য অনেক খামারের পোকা দেখার নিয়মিত রেকর্ড লাগে, যা এখনো নেই।', 'No pest-spread forecast: that needs regular pest sightings from many farms, which do not exist yet.')}</p>
      </Card>
    </div>
  );
}

function Stat({ label, value, strong, color }) {
  return (
    <div className={`rounded-xl p-3 ${strong ? 'bg-primary-50 ring-1 ring-primary-200' : 'bg-canvas'}`}>
      <div className="text-[12.5px] text-muted">{label}</div>
      <div className="font-display mt-0.5 text-[26px] font-bold tabular" style={color ? { color } : undefined}>{value}</div>
    </div>
  );
}
