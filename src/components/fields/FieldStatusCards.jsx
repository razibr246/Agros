// The four cards under the field map, from engine/fieldCards.js: crop stage and NDVI from the field's own
// Sentinel-2 passes, the BARC FRG-2024 guide dose for the crop, and the next jobs from the forecast and the
// satellite. Every card says what produced it; a field with no reading says so instead of showing a number.
import { useState } from 'react';
import { Sprout, Activity, FlaskConical, ListChecks, AlertTriangle, Eye, CheckCircle2, Satellite } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { num } from '../../engine/dates';

const CARD = 'rounded-2xl border border-white/15 bg-[#163020] p-3.5 text-white shadow-lg transition duration-300 hover:-translate-y-0.5 hover:shadow-xl motion-safe:animate-[fsIn_.45s_var(--ease-spring)_both]';
const ndviColor = (v) => (v == null ? '#94a3b8' : v < 0.25 ? '#d97706' : v < 0.45 ? '#f59e0b' : v < 0.6 ? '#a3e635' : v < 0.75 ? '#22c55e' : '#15803d');

function Head({ icon: Icon, color, title, tags }) {
  return (
    <div className="space-y-1">
      <span className={`flex items-center gap-1.5 text-[13px] font-bold leading-snug ${color}`}><Icon size={15} />{title}</span>
      {tags.length > 0 && <span className="block [&_span]:!text-[10px]"><Tags list={tags} /></span>}
    </div>
  );
}

function Empty({ text }) { return <p className="mt-3 text-[12.5px] leading-5 text-white/65">{text}</p>; }

function Spark({ pts }) {
  if (!pts || pts.length < 2) return null;
  const W = 120, H = 30;
  const xy = pts.map((p, i) => [(i / (pts.length - 1)) * W, H - Math.max(0, Math.min(1, p.v)) * H]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="mt-1 h-8 w-full overflow-visible" aria-hidden="true">
      <path d={`${d} L${W},${H} L0,${H} Z`} fill="rgba(52,211,153,.15)" />
      <path d={d} fill="none" stroke="#34d399" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" className="fs-draw" />
      <circle cx={lx} cy={ly} r="2.8" fill="#a7f3d0" />
    </svg>
  );
}

export default function FieldStatusCards({ card, parcel }) {
  const { T, L, s } = useStore();
  const lang = s.lang;
  const [tab, setTab] = useState('stage');
  const date = card?.date ? new Date(`${card.date}T00:00:00Z`).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : null;
  const ago = card?.ageDays != null ? T(`${num(card.ageDays, 'bn')} দিন আগে`, `${card.ageDays} d ago`) : '';
  const show = (k) => (tab !== k ? 'hidden sm:block' : 'block');
  const st = card?.stage, nd = card?.ndvi, dose = card?.dose;

  return (
    <section aria-label={T('মাঠের অবস্থা', 'Field status')} className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold text-ink">{T('মাঠের অবস্থা', 'Field status')}{parcel ? <span className="font-normal text-muted"> · {L(parcel.name)}</span> : null}</h3>
        {date && <span className="inline-flex items-center gap-1 text-[12px] text-muted"><Satellite size={13} />{T(`সেন্টিনেল-২ · ${date} (${ago})`, `Sentinel-2 · ${date} (${ago})`)}</span>}
      </div>
      <div className="flex justify-center gap-1 sm:hidden" role="tablist">
        {[{ id: 'stage', label: T('ধাপ', 'Stage'), icon: Sprout }, { id: 'ndvi', label: 'NDVI', icon: Activity }, { id: 'dose', label: T('সার', 'Dose'), icon: FlaskConical }, { id: 'work', label: T('কাজ', 'Work'), icon: ListChecks }].map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11.5px] font-bold transition ${tab === t.id ? 'bg-primary-800 text-white shadow' : 'bg-white text-ink/70 ring-1 ring-border'}`}>
            <t.icon size={12} />{t.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* 1. Crop and stage, from the satellite curve */}
        <div className={`${CARD} ${show('stage')}`}>
          <Head icon={Sprout} color="text-paddy-300" title={T('ফসল ও ধাপ', 'Crop & stage')} tags={['SAT', 'AI']} />
          {!st ? <Empty text={T('এই জমির উপগ্রহ ছবি এখনো নেই।', 'No satellite reading for this field yet.')} /> : (
            <>
              <p className="mt-2 text-[12px] text-white/70">{L(st.name)} · {T(`মিল ${num(st.confidence, 'bn')}%`, `match ${st.confidence}%`)}</p>
              <p className="mt-0.5 text-[15px] font-bold leading-snug">{L(st)}</p>
              <div className="mt-2.5 flex items-center gap-1" aria-label={T(`ধাপ ${num(st.step, 'bn')}/${num(st.of, 'bn')}`, `Step ${st.step} of ${st.of}`)}>
                {st.steps.map((x, i) => <span key={i} title={L(x)} style={{ animationDelay: `${i * 70}ms` }} className={`h-1.5 flex-1 rounded-full motion-safe:animate-[fsGrow_.5s_ease-out_both] ${i < st.step ? 'bg-paddy-300' : 'bg-white/20'}`} />)}
              </div>
              <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-white/60"><span className="truncate">{L(st.steps[0])}</span><span>{T(`${num(st.step, 'bn')}/${num(st.of, 'bn')}`, `${st.step}/${st.of}`)}</span></div>
            </>
          )}
        </div>

        {/* 2. NDVI against the typical crop and last year */}
        <div className={`${CARD} ${show('ndvi')}`}>
          <Head icon={Activity} color="text-emerald-300" title={T('সবুজ সূচক (NDVI)', 'Green cover (NDVI)')} tags={['SAT']} />
          {!nd ? <Empty text={T('পরিষ্কার উপগ্রহ ছবি পাওয়া গেলে এখানে দেখাবে।', 'Shown once a clear satellite pass is available.')} /> : (
            <>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-display text-[28px] font-black tabular" style={{ color: ndviColor(nd.value) }}>{num(nd.value, lang, { dp: 2 })}</span>
                {nd.expected != null && <span className="text-[12px] text-white/70">{T(`এ সময়ে সাধারণ ${num(nd.expected, 'bn', { dp: 2 })}`, `typical now ${num(nd.expected, 'en', { dp: 2 })}`)}</span>}
              </div>
              <div className="relative mt-1.5 h-2 rounded-full bg-gradient-to-r from-amber-600 via-lime-400 to-emerald-600">
                {nd.expected != null && <span className="absolute -top-0.5 h-3 w-0.5 rounded bg-white/80" style={{ left: `${Math.min(100, Math.max(0, nd.expected * 100))}%` }} title={T('সাধারণ', 'Typical')} />}
                <span className="absolute -top-1 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white shadow transition-[left] duration-700" style={{ left: `${Math.min(100, Math.max(0, nd.value * 100))}%`, background: ndviColor(nd.value) }} />
              </div>
              <Spark pts={nd.spark} />
              <p className="text-[11.5px] leading-4 text-white/70">
                {nd.vsLastYear != null ? T(`গত বছর এ সময়ের চেয়ে ${nd.vsLastYear >= 0 ? 'বেশি' : 'কম'} ${num(Math.abs(nd.vsLastYear), 'bn', { dp: 2 })}`, `${nd.vsLastYear >= 0 ? '+' : '−'}${Math.abs(nd.vsLastYear).toFixed(2)} vs this time last year`) : T('গত বছরের তুলনা নেই', 'No reading from last year')}
              </p>
            </>
          )}
        </div>

        {/* 3. BARC FRG-2024 guide dose */}
        <div className={`${CARD} ${show('dose')}`}>
          <Head icon={FlaskConical} color="text-sky-300" title={T('সারের নির্দেশিকা', 'Fertiliser guide')} tags={['RECORD', 'RULE']} />
          {!dose ? <Empty text={T('ফসল জানা গেলে বিএআরসি নির্দেশিকার মাত্রা দেখাবে।', 'The BARC guide dose appears once the crop is known.')} /> : (
            <>
              <p className="mt-2 text-[12px] text-white/70">BARC FRG-2024 · <b className="text-white">{L(dose.crop)}</b> · {dose.now ? T('এখন জমিতে', 'in the field now') : T('পরের ফসল', 'next crop')}</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1 text-center">
                {['N', 'P', 'K', 'S'].map((k) => (
                  <div key={k} className="rounded-lg bg-white/8 px-1 py-1 ring-1 ring-white/10">
                    <div className="text-[10.5px] font-bold text-sky-300">{k}</div>
                    <div className="text-[13.5px] font-bold tabular">{num(dose.perHa[k], lang)}</div>
                  </div>
                ))}
              </div>
              <p className="mt-1 text-[10.5px] text-white/55">{T('কেজি/হেক্টর, মাঝারি উর্বরতা', 'kg/ha, medium fertility')}</p>
              {dose.field && (
                <p className="mt-1.5 text-[12px] leading-5 text-white/85">{T(`এই জমিতে (${num(dose.field.areaDec, 'bn')} শতক): ইউরিয়া ${num(dose.field.ureaKg, 'bn', { dp: 1 })}, ডিএপি ${num(dose.field.dapKg, 'bn', { dp: 1 })}, এমওপি ${num(dose.field.mopKg, 'bn', { dp: 1 })} কেজি`, `This field (${dose.field.areaDec} dec): urea ${num(dose.field.ureaKg, 'en', { dp: 1 })}, DAP ${num(dose.field.dapKg, 'en', { dp: 1 })}, MoP ${num(dose.field.mopKg, 'en', { dp: 1 })} kg`)}</p>
              )}
              <p className="mt-1 text-[10.5px] leading-4 text-white/55">{T('নির্দেশিকার মান, মাটি পরীক্ষা নয়; মাটি পরীক্ষা থাকলে সেটাই মানুন।', 'Guide value, not a soil test; a soil test overrides it.')}</p>
            </>
          )}
        </div>

        {/* 4. What to do next */}
        <div className={`${CARD} ${show('work')}`}>
          <Head icon={ListChecks} color="text-amber-300" title={T('পরের কাজ', 'What to do next')} tags={[...new Set((card?.work ?? []).map((w) => w.tag))]} />
          {!card?.work?.length ? <Empty text={T('এখন জরুরি কিছু নেই।', 'Nothing urgent right now.')} /> : (
            <ul className="mt-2 space-y-2 text-[12.5px] leading-snug">
              {card.work.map((w, i) => {
                const Icon = w.tone === 'warn' ? AlertTriangle : w.tone === 'watch' ? Eye : CheckCircle2;
                return (
                  <li key={i} className="flex items-start gap-2 motion-safe:animate-[fsIn_.4s_ease-out_both]" style={{ animationDelay: `${120 + i * 90}ms` }}>
                    <Icon size={14} className={`mt-0.5 shrink-0 ${w.tone === 'warn' ? 'text-red-300' : w.tone === 'watch' ? 'text-amber-300' : 'text-emerald-300'}`} />
                    <span className="min-w-0 text-white/90">{L(w)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
      <style>{'@keyframes fsIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@keyframes fsGrow{from{transform:scaleX(0)}to{transform:scaleX(1)}}.fs-draw{stroke-dasharray:400;stroke-dashoffset:400;animation:fsDraw 1.1s ease-out forwards}@keyframes fsDraw{to{stroke-dashoffset:0}}@media (prefers-reduced-motion:reduce){.fs-draw{animation:none;stroke-dashoffset:0}}'}</style>
    </section>
  );
}

export { ndviColor };
