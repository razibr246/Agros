// Thermal phenology (GDD vs calendar age), SRDI stage-split fertilizer schedule, and deterministic BARC FRG-2024 calculator.
import { useEffect, useMemo, useState } from 'react';
import { Flame, Sprout, CloudRain, CheckCircle2, Clock, Calculator } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags, Note, Badge, Input } from '../ui';
import { num, bnDigits } from '../../engine/dates';
import {
  LAND_UNITS,
  BARC_FRG_2024_NORMS,
  calculateBarcFrg2024,
  convertArea,
} from '../../engine/barcFrg2024';

const FERT_EN = {
  'ইউরিয়া': 'Urea', 'ইউরিয়া': 'Urea', 'টিএসপি': 'TSP', 'ডিএপি': 'DAP',
  'এমওপি': 'MoP', 'জিপসাম': 'Gypsum', 'জিংক সালফেট': 'Zinc sulphate',
  'বরিক এসিড': 'Boric acid', 'বোরিক এসিড': 'Boric acid',
  'গোবর/কম্পোস্ট': 'Cow dung / compost', 'গোবর/কম্পোষ্ট': 'Cow dung / compost', 'চুন': 'Lime',
};
const fertLabel = (raw, lang) => {
  const b = String(raw || '').replace(/\s*\(.*\)/, '').trim();
  return lang === 'en' ? (FERT_EN[b] || FERT_EN[b.normalize('NFC')] || b) : b;
};

const STATUS_STYLE = {
  done:     { cls: 'border-emerald-200 bg-emerald-50/70 text-emerald-950', icon: CheckCircle2, tag: { bn: 'হয়ে গেছে', en: 'Passed / done' } },
  now:      { cls: 'border-primary-400 bg-primary-50 text-primary-950 ring-1 ring-primary-300', icon: Sprout, tag: { bn: 'এখনকার ধাপ', en: 'Due now' } },
  upcoming: { cls: 'border-border bg-canvas text-ink/85', icon: Clock, tag: { bn: 'সামনে', en: 'Upcoming' } },
};

const FERTILITY_LABELS = {
  very_low: { bn: 'খুব কম উর্বরতা', en: 'Very low' },
  low: { bn: 'কম উর্বরতা', en: 'Low' },
  medium: { bn: 'মাঝারি উর্বরতা', en: 'Medium' },
  optimum: { bn: 'পরিমিত উর্বরতা', en: 'Optimum' },
  high: { bn: 'বেশি উর্বরতা', en: 'High' },
};

export function BarcFrgCalculator({ cropId = 'boro', initialAreaDec = 33, onCropChange = null, allowCropSelect = false, className = '' }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [calcCrop, setCalcCrop] = useState(BARC_FRG_2024_NORMS[cropId] ? cropId : 'boro');
  useEffect(() => {
    if (BARC_FRG_2024_NORMS[cropId]) setCalcCrop(cropId);
  }, [cropId]);

  const [unit, setUnit] = useState('bigha');
  const [areaStr, setAreaStr] = useState(() => String(Math.round((initialAreaDec / 33) * 100) / 100 || 1));
  const [soilFertility, setSoilFertility] = useState('medium');
  const [useDap, setUseDap] = useState(true);
  const [creditDapN, setCreditDapN] = useState(true);

  const switchUnit = (nextUnit) => {
    if (nextUnit === unit) return;
    const curVal = Number(areaStr);
    if (Number.isFinite(curVal) && curVal >= 0) {
      const converted = convertArea(curVal, unit, nextUnit);
      if (converted != null) setAreaStr(String(Math.round(converted * 100) / 100));
    }
    setUnit(nextUnit);
  };

  const res = useMemo(() => calculateBarcFrg2024({
    cropId: calcCrop,
    area: Number(areaStr) || 0,
    unit,
    useDap,
    creditDapN,
    soilFertility,
  }), [calcCrop, areaStr, unit, useDap, creditDapN, soilFertility]);

  return (
    <div className={`rounded-2xl border border-primary-200/80 bg-canvas/80 p-4 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-[16.5px] font-bold text-ink">
            <Calculator size={17} className="text-primary-700" />
            {T('BARC FRG-2024 নির্ধারিত সার ক্যালকুলেটর (DAP ১৮% N বাদসহ)', 'Deterministic BARC FRG-2024 Calculator (with DAP 18% N Credit)')}
          </h3>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {T('শূন্য AI গণনা: বিঘা (৩৩ শতক), শতাংশ, একর ও হেক্টরের নির্ভুল হিসাব ও ইউরিয়া ভাগ।', 'Zero LLM math: exact arithmetic across bigha (33 dec), decimal, acre & hectare with split-N schedule.')}
          </p>
        </div>
        <Tags list={['RULE', 'RECORD']} />
      </div>

      {allowCropSelect && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {Object.entries(BARC_FRG_2024_NORMS).map(([id, meta]) => (
            <button
              key={id}
              type="button"
              onClick={() => { setCalcCrop(id); onCropChange?.(id); }}
              className={`min-h-[48px] rounded-xl border px-3 py-1.5 text-[13px] font-semibold cursor-pointer ${calcCrop === id ? 'border-primary-600 bg-primary-50 text-primary-900' : 'border-border bg-white text-ink hover:bg-primary-50/50'}`}
            >
              {L(meta)}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-[140px_1fr]">
        <label className="text-[13px] font-semibold text-ink">
          <span>{T('জমির পরিমাণ', 'Field area')}</span>
          <Input
            type="number"
            min="0.01"
            step="0.1"
            value={areaStr}
            onChange={(e) => setAreaStr(e.target.value)}
            className="mt-1 min-h-[48px]"
          />
        </label>
        <div>
          <span className="block text-[13px] font-semibold text-ink">{T('জমির একক', 'Area unit')}</span>
          <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {Object.values(LAND_UNITS).map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => switchUnit(u.id)}
                aria-pressed={unit === u.id}
                className={`min-h-[48px] rounded-xl border px-2.5 py-1.5 text-[12.5px] font-bold cursor-pointer ${unit === u.id ? 'border-primary-700 bg-primary-700 text-white' : 'border-border bg-white text-ink hover:bg-primary-50'}`}
              >
                {L(u)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUseDap((v) => !v)}
          aria-pressed={useDap}
          className={`min-h-[48px] rounded-xl border px-3 py-2 text-[13px] font-semibold cursor-pointer ${useDap ? 'border-primary-600 bg-primary-50 text-primary-900' : 'border-border bg-white text-muted'}`}
        >
          {useDap ? T('DAP (১৮% N, ২০% P) চালু ✓', 'Use DAP (18% N, 20% P) ✓') : T('TSP (২০% P) ব্যবহার', 'Use TSP (20% P)')}
        </button>
        {useDap && (
          <button
            type="button"
            onClick={() => setCreditDapN((v) => !v)}
            aria-pressed={creditDapN}
            className={`min-h-[48px] rounded-xl border px-3 py-2 text-[13px] font-bold cursor-pointer ${creditDapN ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-amber-400 bg-amber-50 text-amber-950'}`}
          >
            {creditDapN
              ? T('DAP-এর ১৮% N ইউরিয়া থেকে বাদ ✓', 'Credit DAP 18% N against Urea ✓')
              : T('DAP-এর ১৮% N বাদ দেওয়া হয়নি', 'DAP 18% N NOT credited')}
          </button>
        )}
        <select
          aria-label={T('মাটির উর্বরতা স্তর', 'Soil fertility level')}
          value={soilFertility}
          onChange={(e) => setSoilFertility(e.target.value)}
          className="min-h-[48px] rounded-xl border border-border bg-white px-3 text-[13px] font-semibold text-ink"
        >
          {Object.entries(FERTILITY_LABELS).map(([k, lbl]) => (
            <option key={k} value={k}>{L(lbl)}</option>
          ))}
        </select>
      </div>

      {res && (
        <>
          <div className="mt-3 text-[12.5px] text-muted tabular">
            {T('মোট মাপ:', 'Converted:')} {num(res.area.decimal, lang, { dp: 1 })} {T('শতাংশ', 'dec')} · {num(res.area.bigha, lang, { dp: 2 })} {T('বিঘা', 'bigha')} · {num(res.area.acre, lang, { dp: 2 })} {T('একর', 'acre')} · {num(res.area.hectare, lang, { dp: 3 })} {T('হেক্টর', 'ha')}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              [T('ইউরিয়া', 'Urea'), res.fertilizersKg.urea, `${num(res.costTk.urea, lang)} ${T('টাকা', 'Tk')}`],
              [useDap ? T('ডিএপি (DAP)', 'DAP') : T('টিএসপি (TSP)', 'TSP'), useDap ? res.fertilizersKg.dap : res.fertilizersKg.tsp, `${num(useDap ? res.costTk.dap : res.costTk.tsp, lang)} ${T('টাকা', 'Tk')}`],
              [T('এমওপি (MoP)', 'MoP'), res.fertilizersKg.mop, `${num(res.costTk.mop, lang)} ${T('টাকা', 'Tk')}`],
              [T('জিপসাম / জিংক / বোরন', 'Gypsum / Zn / B'), `${num(res.fertilizersKg.gypsum, lang, { dp: 1 })} / ${num(res.fertilizersKg.znso4_mono, lang, { dp: 1 })} / ${num(res.fertilizersKg.boric_acid, lang, { dp: 1 })}`, T('সরকারি মোট ~৳', 'Core total ~Tk ') + num(res.costTk.totalCore, lang)],
            ].map(([lbl, kg, sub]) => (
              <div key={lbl} className="rounded-xl bg-white p-2.5 shadow-2xs">
                <div className="text-[11.5px] text-muted">{lbl}</div>
                <div className="font-display mt-0.5 text-[18px] font-bold tabular text-ink">
                  {typeof kg === 'number' ? `${num(kg, lang, { dp: 1 })} ${T('কেজি', 'kg')}` : kg}
                </div>
                <div className="text-[11.5px] text-muted">{sub}</div>
              </div>
            ))}
          </div>

          {useDap && (
            <Note tone={creditDapN ? 'ok' : 'gold'} className="mt-3">
              {creditDapN
                ? T(
                    `DAP-এর ১৮% নাইট্রোজেন (${num(res.dapCredit.creditedNitrogenKg, 'bn', { dp: 1 })} কেজি N) হিসাব করায় ${num(res.dapCredit.ureaSavedKg, 'bn', { dp: 1 })} কেজি ইউরিয়া (প্রায় ${num(res.dapCredit.ureaSavedTk, 'bn')} টাকা) সাশ্রয় হয়েছে।`,
                    `Crediting DAP 18% N (${res.dapCredit.creditedNitrogenKg} kg N) saves ${res.dapCredit.ureaSavedKg} kg Urea (~Tk ${res.dapCredit.ureaSavedTk}).`
                  )
                : T(
                    `সতর্কতা: DAP-এর ১৮% N বাদ না দিলে ${num(res.dapCredit.overAppliedNitrogenKg, 'bn', { dp: 1 })} কেজি অতিরিক্ত নাইট্রোজেন পড়ে গাছ হেলে পড়া ও রোগ বাড়তে পারে।`,
                    `Warning: not crediting DAP 18% N over-applies ${res.dapCredit.overAppliedNitrogenKg} kg N.`
                  )}
            </Note>
          )}

          <div className="mt-3">
            <div className="text-[13px] font-bold text-ink">{T('ধাপ-ভিত্তিক নাইট্রোজেন (ইউরিয়া) ভাগ', 'Split-N Schedule (BARC FRG-2024)')}</div>
            <ul className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {res.nitrogenSplits.map((sp) => (
                <li key={sp.id} className="rounded-xl border border-border bg-white px-3 py-2 text-[12.5px]">
                  <div className="font-bold text-ink">{L(sp.window)}</div>
                  <div className="mt-0.5 text-muted tabular">
                    {T(`ইউরিয়া ${num(sp.ureaKg, 'bn', { dp: 1 })} কেজি`, `Urea ${sp.ureaKg} kg`)}
                    {sp.dapNitrogenIncludedKg > 0 ? T(` + DAP N ${num(sp.dapNitrogenIncludedKg, 'bn', { dp: 1 })} কেজি`, ` + DAP N ${sp.dapNitrogenIncludedKg} kg`) : ''}
                    {' · '}{T(`মোট N ${num(sp.nKg, 'bn', { dp: 1 })} কেজি`, `${sp.nKg} kg N`)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

export default function PhenologyFertilizerCard({ thermal, schedule, cropNameText, cropId = 'boro', areaDec = 33, className = '' }) {
  const { s, T, L } = useStore();
  const lang = s.lang;

  if (!thermal && !schedule) return null;
  const pct = thermal ? Math.round((thermal.pct ?? 0) * 100) : 0;
  const calPct = thermal ? Math.round((thermal.calPct ?? 0) * 100) : 0;

  return (
    <Card className={`p-5 sm:p-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-paddy-50 px-2.5 py-0.5 text-[11.5px] font-bold text-paddy-800">
            <Flame size={12} className="text-paddy-600" />
            {T('তাপমাত্রা-ভিত্তিক ফসল পর্যায় (GDD) ও ধাপ-ভিত্তিক সার সূচি', 'Thermal Stage (GDD) & Split Fertiliser Timing')}
          </div>
          <h2 className="mt-1.5 text-[19px] font-bold text-ink">
            {cropNameText
              ? T(`${cropNameText} — তাপীয় বয়স ও ইউরিয়া ভাগ`, `${cropNameText} — Thermal Age & Split Doses`)
              : T('তাপীয় বয়স ও ইউরিয়া ভাগ', 'Thermal Age & Split Doses')}
          </h2>
        </div>
        <Tags list={['MODEL', 'RULE']} />
      </div>

      {thermal && (
        <div className="mt-4 rounded-2xl border border-border/80 bg-canvas/85 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[12.5px] font-semibold text-muted">{T('বর্তমান তাপীয় পর্যায়', 'Current thermal stage')}</div>
              <div className="text-[16px] font-bold text-ink">{L(thermal.stage)}</div>
            </div>
            <Badge tone={Math.abs(thermal.shiftDays) >= 3 ? 'amber' : 'green'}>
              {thermal.shiftDays > 0
                ? T(`স্বাভাবিকের চেয়ে +${bnDigits(thermal.shiftDays)} দিন আগানো`, `+${thermal.shiftDays}d ahead of normal`)
                : thermal.shiftDays < 0
                  ? T(`স্বাভাবিকের চেয়ে ${bnDigits(thermal.shiftDays)} দিন ধীর`, `${thermal.shiftDays}d behind normal`)
                  : T('স্বাভাবিক গতি', 'On calendar pace')}
            </Badge>
          </div>

          {thermal.status !== 'before' && (
            <>
              <div className="mt-3 flex items-center justify-between text-[12.5px] text-muted">
                <span>{T(`জমা হওয়া তাপ একক (GDD): ${num(thermal.gddActual, 'bn')} / ${num(thermal.gddTotal, 'bn')} °C·দিন`, `Accumulated GDD: ${num(thermal.gddActual, 'en')} / ${num(thermal.gddTotal, 'en')} °C·d`)}</span>
                <span className="font-bold tabular text-ink">{num(pct, lang)}%</span>
              </div>
              <div className="relative mt-1.5 h-3 overflow-hidden rounded-full bg-black/10">
                <div className="h-full rounded-full bg-gradient-to-r from-primary-500 via-paddy-500 to-coral-500 transition-all duration-700" style={{ width: `${pct}%` }} />
                {calPct > 0 && (
                  <div
                    className="absolute inset-y-0 w-0.5 bg-ink/70"
                    style={{ left: `${Math.min(99, calPct)}%` }}
                    title={T(`ক্যালেন্ডার অগ্রগতি: ${num(calPct, 'bn')}%`, `Calendar progress: ${calPct}%`)}
                  />
                )}
              </div>
              <p className="mt-2 text-[13px] leading-5 text-ink/85">{L(thermal.summary)}</p>
              {thermal.forecastGain > 0 && (
                <p className="mt-1 text-[12px] text-muted">
                  {T(`আগামী ৭ দিনের পূর্বাভাসে আরও +${num(thermal.forecastGain, 'bn')} °C·দিন যোগ হবে।`, `Next 7 days forecast adds +${num(thermal.forecastGain, 'en')} GDD.`)}
                </p>
              )}
            </>
          )}
        </div>
      )}

      {schedule && (
        <div className="mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[15.5px] font-bold text-ink">
              {T(`SRDI ধাপ-ভিত্তিক সার (${num(schedule.areaDec, 'bn')} শতকের মাপে)`, `SRDI Split Fertiliser (${schedule.areaDec} decimal)`)}
            </h3>
            {schedule.totalCost > 0 && (
              <span className="text-[13px] font-semibold text-primary-800">
                {T(`মোট সরকারি আনুমানিক খরচ ~৳${num(schedule.totalCost, 'bn')}`, `Est. govt-price total ~Tk ${num(schedule.totalCost, 'en')}`)}
              </span>
            )}
          </div>

          {schedule.runoffRisk && (
            <Note tone="warn" className="mt-2.5">
              <CloudRain size={15} className="mr-1 inline" />
              {T(
                `সাবধান: আগামী ৩ দিনে প্রায় ${num(Math.round(schedule.rainNext3 ?? 20), 'bn')} মিমি বৃষ্টির পূর্বাভাস — এখন ইউরিয়া উপরি প্রয়োগ করলে ধুয়ে যেতে পারে।`,
                `Hold top-dress urea: ~${Math.round(schedule.rainNext3 ?? 20)} mm rain forecast in 3 days risks nutrient runoff.`
              )}
            </Note>
          )}

          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {schedule.splits.map((sp) => {
              const st = STATUS_STYLE[sp.status] ?? STATUS_STYLE.upcoming;
              const Icon = st.icon;
              return (
                <li key={sp.id} className={`rounded-xl border p-3 ${st.cls}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
                      <Icon size={14} className="shrink-0" />
                      {L(sp)}
                    </span>
                    <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold">{L(st.tag)}</span>
                  </div>
                  <div className="mt-1 text-[12px] opacity-80">{L(sp.window)}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5 text-[12.5px] font-semibold">
                    {sp.ureaKg > 0 && (
                      <span className="rounded-md bg-white/85 px-2 py-0.5 tabular">
                        {T(`ইউরিয়া ${num(sp.ureaKg, 'bn', { dp: 1 })} কেজি`, `Urea ${sp.ureaKg} kg`)}
                      </span>
                    )}
                    {sp.otherItems?.slice(0, 3).map((it) => (
                      <span key={it.name} className="rounded-md bg-white/85 px-2 py-0.5 tabular">
                        {fertLabel(it.name, lang)} {num(it.kg, lang, { dp: 1 })} {T('কেজি', 'kg')}
                      </span>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[12px] text-muted">
            {T(
              'মৃত্তিকা সম্পদ উন্নয়ন ইনস্টিটিউটের (SRDI) ইউনিয়নভিত্তিক মাত্রা ও GDD তাপীয় পর্যায় অনুযায়ী ভাগ করা। আপনার নিজস্ব মাটি পরীক্ষা থাকলে কর্মকর্তার সাথে যাচাই করুন।',
              'Split ratios from SRDI union dose recommendations & GDD stage rules. Confirm locally if you have a lab soil test.'
            )}
          </p>
        </div>
      )}

      <BarcFrgCalculator cropId={cropId} initialAreaDec={areaDec} className="mt-4" />
    </Card>
  );
}
