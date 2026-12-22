// The home page's way into Field Future: the active farmer's own field over ten years, the usual rotation against
// the best one found for it, worked out with the same engine as the Field Future page (engine/soilfuture.js).
// Loaded on its own after the top of the page, so the first load stays small.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Leaf, Droplets, Scale, Telescope, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import SoilColumn from './SoilColumn';
import deltas from '../../data/climate/cmip6_deltas.json';
import { num } from '../../engine/dates';
import { climateChange, fieldContext, fieldFuture, cropOf, omPctOf, climateLedger, WATER_M3_PER_MM_BIGHA } from '../../engine/soilfuture';
import { BIGHA_HA } from '../../engine/crops';
import { useSeenRotation } from '../fields/useSeenRotation';

const signed = (x, lang, dp = 1) => {
  const r = Math.round(x * 10 ** dp) / 10 ** dp;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${num(Math.abs(r), lang, { dp })}`;
};

export default function RotationTeaser() {
  const { s, T, L, farmer, soil, clim, econ, chosen, rotation, upazila, activeParcel, excludeAll } = useStore();
  const seen = useSeenRotation(activeParcel);
  const lastCrop = seen?.usable ? seen.rabiCrop : farmer.last_crop; // as Field Future: what the satellite saw
  const lang = s.lang;

  const change = useMemo(() => climateChange(deltas, upazila.id, 'ssp245'), [upazila.id]);
  const ctx = useMemo(
    () => fieldContext({ clim, change, soil, plot: farmer, amanT: rotation.amanMeasured ? rotation.amanT : null, econ }),
    [clim, change, soil, farmer, rotation.amanMeasured, rotation.amanT, econ],
  );
  const ff = useMemo(
    () => fieldFuture({ ctx, lastCrop, plan: { rabi: chosen.crop.id, k1: rotation.best?.crop.id ?? 'fallow' }, priorities: s.priorities, exclude: excludeAll }),
    [ctx, lastCrop, chosen.crop.id, rotation.best, s.priorities, excludeAll],
  );

  const cycleSteps = (rot) =>
    rot.cycle.map((y) => [y.rabi, y.k1].filter((id) => id !== 'fallow').map((id) => L(cropOf(id).name)).concat(L(cropOf('aman').name)).join(' → '));

  const habitLedger = useMemo(() => climateLedger(ctx, ff.habit.rot, ff.habit.now), [ctx, ff.habit]);
  const bestLedger = useMemo(() => climateLedger(ctx, ff.best.rot, ff.best.now), [ctx, ff.best]);

  const habitWater = ff.habit.sNow.waterMm * WATER_M3_PER_MM_BIGHA;
  const bestWater = ff.best.sNow.waterMm * WATER_M3_PER_MM_BIGHA;
  const waterDelta = bestWater - habitWater;
  const waterPct = habitWater > 0 ? Math.round((waterDelta / habitWater) * 100) : 0;
  const maxWater = Math.max(1, habitWater, bestWater);

  const habitGhg = habitLedger.net * BIGHA_HA;
  const bestGhg = bestLedger.net * BIGHA_HA;
  const ghgDelta = bestGhg - habitGhg;
  const ghgPct = habitGhg > 0 ? Math.round((ghgDelta / habitGhg) * 100) : 0;
  const maxGhg = Math.max(0.1, Math.abs(habitGhg), Math.abs(bestGhg));

  const habitOm = omPctOf(ff.habit.sNow.socEnd, ctx.soil);
  const bestOm = omPctOf(ff.best.sNow.socEnd, ctx.soil);
  const omDelta = bestOm - habitOm;

  const cols = [
    {
      key: 'habit',
      e: ff.habit,
      ledger: habitLedger,
      water: habitWater,
      ghg: habitGhg,
      om: habitOm,
      isBest: false,
      title: seen?.usable ? T('এখনকার মতো (উপগ্রহে দেখা)', 'As now (satellite)') : T('এখনকার মতো', 'As now'),
      tone: '#475569',
    },
    {
      key: 'best',
      e: ff.best,
      ledger: bestLedger,
      water: bestWater,
      ghg: bestGhg,
      om: bestOm,
      isBest: true,
      title: T('সেরা ফসলচক্র', 'Best rotation'),
      tone: '#166534',
    },
  ];

  const last = ff.habit.now.length - 1;

  return (
    <section id="rotations" className="scroll-mt-20 overflow-hidden py-14 sm:py-16">
      <div className="page-shell">
        {/* Header — flex-wrap + min-w-0 so tags never clip */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 max-w-2xl">
            <p className="text-[13px] font-semibold text-primary-700">
              {T(
                `${farmer.villageBn}, ${L(upazila.name)} · নাসার আবহাওয়া, জমির আনুমানিক মাটি (SoilGrids)`,
                `${farmer.village}, ${upazila.name.en} · NASA weather, the field’s own soil`,
              )}
            </p>
            <h2 className="mt-1 font-display text-[30px] font-bold leading-tight text-ink sm:text-[40px]">
              {T('এক মৌসুম নয়, দশ বছরের ফসলচক্র', 'Not one season: ten years of rotation')}
            </h2>
            <p className="mt-2 text-[15.5px] leading-7 text-muted">
              {T(
                `এই জমিতে ${num(ff.count, 'bn')}টি ফসলচক্র দশ বছর করে চালিয়ে দেখা হয়েছে: মাটির স্বাস্থ্য, সেচের পানি, লাভ, আবহাওয়ার ঝুঁকি, আর নাসার ৮টি জলবায়ু মডেলে ২০৪০-এর দশক। ক্রম ঠিক হয় কৃষকের নিজের চাওয়ায়।`,
                `${ff.count} rotations run for ten years on this field: soil health, irrigation water, profit, weather risk, and the 2040s in NASA’s eight climate models. The ranking follows the farmer’s own priorities.`,
              )}
            </p>
          </div>
          <div className="shrink-0">
            <Tags list={['REAL', 'RULE']} />
          </div>
        </div>

        {/* Computed Climate & Water Delta Summary Strip */}
        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 to-white px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-100 text-sky-800">
                <Droplets size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-muted">{T('সেচের পানি পার্থক্য', 'Irrigation shift')}</div>
                <div className="font-display text-[17px] font-bold tabular text-sky-950">
                  {signed(waterDelta, lang, 0)} {T('ঘনমি./বিঘা', 'm³/bigha')}
                </div>
              </div>
            </div>
            {waterPct !== 0 && (
              <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${waterDelta < 0 ? 'bg-sky-100 text-sky-900' : 'bg-amber-100 text-amber-900'}`}>
                {waterDelta < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                {signed(waterPct, lang, 0)}%
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 to-white px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
                <Scale size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-muted">{T('নিট গ্রিনহাউস গ্যাস', 'Net GHG shift')}</div>
                <div className="font-display text-[17px] font-bold tabular text-emerald-950">
                  {signed(ghgDelta, lang, 2)} {T('টন CO₂e', 't CO₂e')}
                </div>
              </div>
            </div>
            {ghgPct !== 0 && (
              <span className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2 py-0.5 font-mono text-[11px] font-bold ${ghgDelta < 0 ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                {ghgDelta < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                {signed(ghgPct, lang, 0)}%
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-200/80 bg-gradient-to-r from-amber-50/85 to-white px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
                <Leaf size={16} />
              </span>
              <div className="min-w-0">
                <div className="text-[11.5px] font-semibold text-muted">{T('১০ বছরে জৈব পদার্থ', '10-year organic matter')}</div>
                <div className="font-display text-[17px] font-bold tabular text-amber-950">
                  {signed(omDelta, lang, 2)} {T('% পয়েন্ট', '% pts')}
                </div>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[10.5px] font-bold text-primary-800 border border-emerald-200/70">
              {T('ICBM', 'ICBM')}
            </span>
          </div>
        </div>

        {/* Comparison Cards — zero clipping, non-overlapping soil cutaway */}
        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          {cols.map((c) => {
            const sm = c.e.sNow;
            const steps = cycleSteps(c.e.rot);
            const waterWidth = Math.max(6, Math.round((c.water / maxWater) * 100));
            const ghgWidth = Math.max(6, Math.round((Math.abs(c.ghg) / maxGhg) * 100));
            return (
              <div
                key={c.key}
                className={`min-w-0 overflow-hidden rounded-[24px] border p-4 shadow-sm transition-all duration-200 hover:shadow-md ${
                  c.isBest
                    ? 'border-emerald-300/90 bg-gradient-to-br from-emerald-50/50 via-white to-white'
                    : 'border-border/90 bg-white'
                }`}
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(195px,0.88fr)_minmax(0,1.12fr)]">
                  <SoilColumn
                    row={c.e.now[last]}
                    season={0}
                    soc0={ctx.soc0}
                    soil={ctx.soil}
                    health={sm.health.score}
                    title={c.title}
                    tone={c.tone}
                    residue={c.e.rot.residue}
                    badge={
                      c.isBest ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-900">
                          <Sparkles size={10} />
                          {T('সেরা', 'Top pick')}
                        </span>
                      ) : null
                    }
                  />

                  <div className="min-w-0 flex flex-col justify-between gap-3">
                    {/* Wrapped rotation pills — never clips on the right */}
                    <div className="space-y-1.5">
                      {steps.map((line, i) => (
                        <div key={i} className="break-words rounded-xl border border-border/70 bg-canvas/80 px-2.5 py-1.5 text-[12px] font-semibold leading-snug text-ink">
                          {steps.length > 1 && (
                            <span className="mr-1.5 font-mono text-[10.5px] font-bold text-primary-700">
                              {T(`বছর ${num(i + 1, 'bn')}:`, `Y${i + 1}:`)}
                            </span>
                          )}
                          {line}
                        </div>
                      ))}
                      {c.e.rot.residue === 'retain' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 border border-amber-200/80">
                          <Leaf size={11} />
                          {T('খড় জমিতে রাখা হয়', 'Straw kept on field')}
                        </span>
                      )}
                    </div>

                    <dl className="space-y-3">
                      <div>
                        <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                          <Leaf size={14} className="shrink-0 text-emerald-700" />
                          {T('মাটির জৈব পদার্থ, ১০ বছরে', 'Soil organic matter, 10 years')}
                        </dt>
                        <dd className="mt-0.5 font-display text-[19px] font-bold tabular text-ink">
                          {num(c.om, lang, { dp: 2 })}%{' '}
                          <span className={`text-[13.5px] font-semibold ${sm.dSoc >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            ({signed(sm.dSoc, lang)}%)
                          </span>
                        </dd>
                      </div>

                      <div>
                        <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                          <Droplets size={14} className="shrink-0 text-sky-700" />
                          {T('সেচের পানি, বিঘায় বছরে', 'Irrigation, per bigha a year')}
                        </dt>
                        <dd className="mt-0.5 font-display text-[19px] font-bold tabular text-ink">
                          {num(c.water, lang)} {T('ঘনমিটার', 'm³')}
                        </dd>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${c.isBest ? 'bg-gradient-to-r from-sky-500 to-cyan-500' : 'bg-slate-400'}`}
                            style={{ width: `${waterWidth}%` }}
                          />
                        </div>
                      </div>

                      <div>
                        <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                          <Scale size={14} className="shrink-0 text-primary-700" />
                          {T('নিট গ্রিনহাউস গ্যাস', 'Net greenhouse gas')}
                        </dt>
                        <dd className="mt-0.5 font-display text-[19px] font-bold tabular text-ink">
                          {signed(c.ghg, lang, 2)} {T('টন CO₂e', 't CO₂e')}
                        </dd>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${c.isBest ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-amber-500'}`}
                            style={{ width: `${ghgWidth}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-2">
                        <dt className="flex items-center gap-1.5 text-[12px] text-muted">
                          <Telescope size={14} className="shrink-0 text-primary-700" />
                          {T('২০৪০-এর দশকে মাটি', 'Soil in the 2040s')}
                        </dt>
                        <dd className="font-display text-[16px] font-bold tabular text-ink">
                          {c.e.sFut ? `${signed(c.e.sFut.dSoc, lang)}%` : '–'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <Link
          to="/farmer/future"
          className="btn-gloss group mt-6 inline-flex items-center gap-2 rounded-full px-6 py-3 text-[15.5px] font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.99]"
        >
          {T('পুরো ১০ বছরের হিসাব দেখুন', 'See the full ten years')}
          <ArrowRight size={18} className="transition-transform duration-200 group-hover:translate-x-1" />
        </Link>
      </div>
    </section>
  );
}
