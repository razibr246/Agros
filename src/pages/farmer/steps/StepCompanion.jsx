// Season planner step 6: a companion crop (সাথী ফসল) on the same land — tested pairs for the chosen crop and the next
// one, each with what to sow when, how, the trial's fertiliser on the farmer's own land, and its source.
import { useMemo, useState } from 'react';
import { Sprout, CalendarDays, FlaskConical, ExternalLink, MapPin, ChevronDown, Check, Ruler, Layers, AlertTriangle, BookOpen } from 'lucide-react';
import { useStore } from '../../../store';
import { StepHeader, Card, Tags, Note } from '../../../components/ui';
import { num, bnDigits } from '../../../engine/dates.js';
import { companionsFor, noneFound, fertFor, landEquivalent, timeline, rowUnit, weightWord } from '../../../engine/companion.js';
import { KIND, EVIDENCE, PARTNER_NAMES, CHECKED } from '../../../data/support/intercrops.js';
import './companion.css';

const MAIN_C = '#2f6b3a';
const PART_C = '#c08a1e';

const VERDICT = {
  best: { bn: 'পরীক্ষায় সেরা', en: 'Best in its trial', cls: 'bg-emerald-100 text-emerald-900 ring-emerald-300' },
  good: { bn: 'ভালো ফল', en: 'Did well', cls: 'bg-lime-100 text-lime-900 ring-lime-300' },
  conditional: { bn: 'শর্তসাপেক্ষে', en: 'Only if…', cls: 'bg-amber-100 text-amber-900 ring-amber-300' },
  unproven: { bn: 'বাংলাদেশে যাচাই হয়নি', en: 'Not tested in Bangladesh', cls: 'bg-slate-100 text-slate-800 ring-slate-300' },
  avoid: { bn: 'এড়িয়ে চলুন', en: 'Avoid', cls: 'bg-red-100 text-red-900 ring-red-300' },
};

const nameOf = (id) => PARTNER_NAMES[id] ?? { bn: id, en: id };

export function StepCompanion() {
  const { s, T, L, dispatch, chosen, rotation, farmer } = useStore();
  const lang = s.lang;
  const where = farmer?.lat != null ? { lat: farmer.lat, lon: farmer.lon } : null;
  const groups = useMemo(() => {
    const g = [{ key: 'now', crop: chosen.crop, list: companionsFor(chosen.crop.id, where) }];
    if (rotation.best) g.push({ key: 'next', crop: rotation.best.crop, list: companionsFor(rotation.best.crop.id, where) });
    return g;
  }, [chosen.crop, rotation.best, where?.lat, where?.lon]); // eslint-disable-line react-hooks/exhaustive-deps
  const [tab, setTab] = useState('now');
  const g = groups.find((x) => x.key === tab) ?? groups[0];
  const picked = s.companion ?? {};
  const keep = (cropId, recId) => dispatch({ type: 'set', patch: { companion: { ...picked, [cropId]: picked[cropId] === recId ? null : recId } } });

  return (
    <div>
      <StepHeader kicker={T('ধাপ ৬, সাথী ফসল', 'Step 6, companion crop')} title={T('একই জমিতে পাশাপাশি আরেকটা ফসল', 'A second crop on the same land')}
        sub={T('জমি কম, তাই মূল ফসলের সারির ফাঁকে, বা আগের ফসল কাটার আগেই, আরেকটা ফসল। এখানে শুধু সেই জোড়াগুলো, যেগুলো মাঠে পরীক্ষা করে ছাপা হয়েছে — কবে, কীভাবে বুনবেন, কত সার, আর কোথা থেকে জানা।', 'Land is short, so a second crop between the rows, or sown before the last crop is cut. Only pairs that were field-tested and published: when and how to sow, how much fertiliser, and where it comes from.')}
        tags={['RECORD', 'RULE']} />

      <KindStrip />

      {groups.length > 1 && (
        <div role="tablist" aria-label={T('কোন ফসলের সঙ্গে', 'With which crop')} className="mb-4 flex flex-wrap gap-2">
          {groups.map((x) => (
            <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
              className={`min-h-[44px] rounded-full border px-4 py-2 text-[14px] font-semibold transition-all active:scale-95 ${tab === x.key ? 'border-primary-700 bg-primary-800 text-white shadow-sm' : 'border-border bg-white text-ink/80 hover:border-primary-300'}`}>
              {x.key === 'now' ? T(`এই রবির ${x.crop.name.bn}-এর সঙ্গে`, `With this Rabi’s ${x.crop.name.en.toLowerCase()}`) : T(`পরের ফসল ${x.crop.name.bn}-এর সঙ্গে`, `With the next crop, ${x.crop.name.en.toLowerCase()}`)}
              <span className="ml-1.5 rounded-full bg-white/20 px-1.5 text-[12px]">{num(x.list.length, lang)}</span>
            </button>
          ))}
        </div>
      )}

      {g.list.length === 0 ? (
        <Card className="p-5">
          <div className="font-semibold">{T(`${g.crop.name.bn}-এর সঙ্গে যাচাই করা জোড়া পাওয়া যায়নি`, `No tested pair found for ${g.crop.name.en.toLowerCase()}`)}</div>
          <p className="mt-1 text-[14.5px] leading-7 text-muted">{noneFound(g.crop.id) ? L(noneFound(g.crop.id)) : T('আমাদের তালিকায় এই ফসলের কোনো সাথী-ফসল পরীক্ষা নেই। আন্দাজে কিছু বলা হচ্ছে না; উপজেলা কৃষি অফিসে জিজ্ঞেস করুন।', 'Our list has no companion trial for this crop. Nothing is guessed here; ask the upazila agriculture office.')}</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {g.list.map((it, k) => (
            <OptionCard key={it.rec.id} it={it} crop={g.crop} defaultOpen={k === 0} kept={picked[g.crop.id] === it.rec.id} onKeep={() => keep(g.crop.id, it.rec.id)} areaDec={farmer.area_dec} />
          ))}
        </div>
      )}

      <Note tone="gold" className="mt-5">
        {T(`কোনো পরীক্ষা আপনার জমির ১০০% নিশ্চয়তা দেয় না: মাটি, জাত, পানি আর বছর বদলালে ফল বদলায়। এখানের প্রতিটি সংখ্যা ছাপা পরীক্ষার, উৎসসহ; সার আপনার জমির মাপে শুধু গুণ করে দেখানো। শুরুতে জমির ছোট এক অংশে করে দেখুন, আর উপজেলা কৃষি কর্মকর্তার সঙ্গে মিলিয়ে নিন। তালিকা মিলিয়ে দেখা হয়েছে ${bnDigits(CHECKED)}।`, `No trial is a 100% promise for your field: soil, variety, water and the year change the result. Every number here is from a published trial, with its source; the fertiliser is only scaled to your land. Try it on a small part of the field first, and check with your upazila agriculture officer. List checked ${CHECKED}.`)}
      </Note>
    </div>
  );
}

function KindStrip() {
  const { T, L } = useStore();
  const icon = { intercrop: <RowsIcon />, relay: <RelayIcon />, mixed: <MixIcon /> };
  return (
    <div className="mb-5 grid gap-2 sm:grid-cols-3">
      {Object.entries(KIND).map(([k, v]) => (
        <div key={k} className="surface-card flex items-start gap-3 rounded-2xl p-3">
          <div className="shrink-0">{icon[k]}</div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold">{L(v)}</div>
            <div className="text-[12.5px] leading-5 text-muted">{L(v.help)}</div>
          </div>
        </div>
      ))}
      <span className="sr-only">{T('সাথী ফসলের তিন রকম উপায়', 'Three ways to grow a companion crop')}</span>
    </div>
  );
}

function OptionCard({ it, crop, defaultOpen, kept, onKeep, areaDec }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [open, setOpen] = useState(defaultOpen);
  const { rec, role } = it;
  const other = nameOf(role === 'main' ? rec.partner : rec.main);
  const verdict = VERDICT[rec.verdict];
  const ler = landEquivalent(rec, areaDec);
  const title = rec.kind === 'relay'
    ? T(`${L(nameOf(rec.main))} কাটার আগে ${L(nameOf(rec.partner))} ছিটানো`, `${L(nameOf(rec.partner))} sown into standing ${L(nameOf(rec.main))} before it is cut`)
    : role === 'main' ? T(`${crop.name.bn} + ${other.bn}`, `${crop.name.en} + ${other.en.toLowerCase()}`) : T(`${other.bn}-এর সারিতে আপনার ${crop.name.bn}`, `Your ${crop.name.en.toLowerCase()} as rows in ${other.en.toLowerCase()}`);
  return (
    <Card className="cmp-card overflow-hidden" data-open={open}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-start gap-3 p-4 text-left">
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-primary-800 ring-1 ring-primary-100"><Sprout size={20} /></span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className={`chip ring-1 ${verdict.cls}`}>{L(verdict)}</span>
            <span className="chip bg-white text-ink/70 ring-1 ring-border">{L(KIND[rec.kind])}</span>
            {kept && <span className="chip bg-primary-800 text-white"><Check size={12} />{T('পরিকল্পনায় আছে', 'In your plan')}</span>}
          </span>
          <span className="mt-1 block font-display text-[19px] font-bold leading-snug">{title}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-muted">
            <span>{L(EVIDENCE[rec.evidence])}</span>
            {it.km != null && <span className="inline-flex items-center gap-1"><MapPin size={12} />{T(`আপনার জমি থেকে প্রায় ${bnDigits(it.km)} কিমি দূরে পরীক্ষা`, `tested about ${it.km} km from your field`)}</span>}
          </span>
        </span>
        <ChevronDown size={20} className={`mt-2 shrink-0 text-muted transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="swap-in border-t border-border/70 px-4 pb-5 pt-4">
          <div className="grid gap-4 md:grid-cols-[1.05fr_1fr]">
            <div>
              <FieldDrawing rec={rec} />
              {rec.pattern?.note && <p className="mt-2 flex items-start gap-1.5 text-[13.5px] leading-6"><Ruler size={15} className="mt-1 shrink-0 text-primary-700" />{L(rec.pattern.note)}</p>}
              {rec.varieties && <p className="mt-1 flex items-start gap-1.5 text-[13.5px] leading-6 text-muted"><Sprout size={15} className="mt-1 shrink-0 text-primary-700" />{T('জাত: ', 'Varieties: ')}{L(rec.varieties)}</p>}
              {rec.seedRate && <p className="mt-1 text-[13.5px] leading-6 text-muted">{L(rec.seedRate)}</p>}
            </div>
            <div>
              <p className="text-[14.5px] leading-7">{L(rec.findings)}</p>
              <NumberTiles rec={rec} />
              {ler && (
                <div className="mt-3 rounded-xl bg-emerald-50 px-3 py-2.5 text-[14px] leading-6 text-emerald-950 ring-1 ring-emerald-200">
                  {T(`আপনার ${bnDigits(areaDec)} শতকে, ওই পরীক্ষার মতো ফল হলে: এই দুই ফসল আলাদা আলাদা জমিতে করলে লাগত প্রায় ${bnDigits(ler.soleDec)} শতক — মানে ${bnDigits(ler.extraDec)} শতক জমি বাঁচে।`, `On your ${areaDec} decimal, if it goes as in that trial: growing the two apart would take about ${ler.soleDec} decimal, so it saves ${ler.extraDec} decimal of land.`)}
                </div>
              )}
            </div>
          </div>

          <DayLine rec={rec} />
          <Steps rec={rec} />
          <Fertiliser rec={rec} areaDec={areaDec} />

          {rec.cautions?.length > 0 && (
            <div className="mt-4 space-y-2">
              {rec.cautions.map((c, i) => (
                <p key={i} className="flex gap-2 rounded-xl bg-amber-50/80 px-3 py-2 text-[13.5px] leading-6 text-amber-950 ring-1 ring-amber-200"><AlertTriangle size={16} className="mt-1 shrink-0 text-amber-600" />{L(c)}</p>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white/70 px-3 py-2.5 ring-1 ring-border">
            <div className="min-w-0 text-[12.5px] leading-5 text-muted">
              <div className="flex items-center gap-1.5 font-semibold text-ink"><BookOpen size={14} />{T('উৎস', 'Source')} <Tags list={['RECORD']} /></div>
              <div>{rec.source.who}, {rec.source.journal}. {L(rec.place)}</div>
              <a href={rec.source.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 font-semibold text-primary-700 underline-offset-2 hover:underline">{rec.source.title}<ExternalLink size={12} /></a>
            </div>
            {rec.verdict !== 'avoid' && (
              <button type="button" onClick={onKeep} aria-pressed={kept}
                className={`min-h-[44px] shrink-0 rounded-xl px-4 py-2 text-[14px] font-semibold transition-all active:scale-95 ${kept ? 'bg-primary-800 text-white' : 'border border-primary-300 bg-white text-primary-800 hover:bg-primary-50'}`}>
                {kept ? T('পরিকল্পনা থেকে সরান', 'Remove from plan') : T('পরিকল্পনায় রাখুন', 'Keep in my plan')}
              </button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}

function NumberTiles({ rec }) {
  const { s, T } = useStore();
  const lang = s.lang;
  const f = rec.findings;
  const t = (v, dp = 2) => num(v, lang, { dp });
  const tiles = [
    f.mainSole != null && f.mainWith != null && { k: T('মূল ফসল: একা → সঙ্গে', 'Main crop: alone → paired'), v: `${t(f.mainSole)} → ${t(f.mainWith)}`, u: T('টন/হেক্টর', 't/ha'), down: f.mainWith < f.mainSole },
    f.partnerYield != null && { k: T('বাড়তি ফসল', 'Added harvest'), v: t(f.partnerYield), u: T('টন/হেক্টর', 't/ha') },
    f.relayYield != null && { k: T('রিলে → নালায় বোনা', 'Relay → furrow sown'), v: `${t(f.relayYield)} → ${t(f.furrowYield)}`, u: T('টন/হেক্টর', 't/ha') },
    f.ler != null && { k: T('জমি সমতুল্য অনুপাত (LER)', 'Land equivalent ratio'), v: t(f.ler), u: T('১-এর বেশি = লাভ', 'above 1 = gain') },
    (f.bcr ?? f.bcrRelay ?? f.bcrBest) != null && { k: T('খরচের তুলনায় আয় (BCR)', 'Benefit-cost ratio'), v: t(f.bcr ?? f.bcrRelay ?? f.bcrBest), u: f.bcrSole != null ? T(`একা ${num(f.bcrSole, 'bn', { dp: 2 })}`, `alone ${f.bcrSole}`) : '' },
  ].filter(Boolean);
  if (!tiles.length) return null;
  return (
    <dl className="mt-3 grid grid-cols-2 gap-2">
      {tiles.map((x) => (
        <div key={x.k} className="rounded-xl bg-sky-50/70 px-3 py-2 ring-1 ring-sky-100">
          <dt className="text-[12px] leading-4 text-muted">{x.k}</dt>
          <dd className={`text-[17px] font-bold tabular ${x.down ? 'text-amber-800' : ''}`}>{x.v}</dd>
          <dd className="text-[11.5px] text-muted">{x.u}</dd>
        </div>
      ))}
    </dl>
  );
}

// The field from above: rows of the main crop and the added crop in the trial's ratio, growing in; relay shows the
// rice ripening away as the lentil comes up; broadcast shows seed scattered between the rows.
function FieldDrawing({ rec }) {
  const { T, L } = useStore();
  const W = 340, H = 150;
  const ru = rowUnit(rec);
  const els = [];
  if (rec.kind === 'relay') {
    for (let i = 0; i < 11; i++) {
      const x = 22 + i * 28;
      els.push(<g key={`r${i}`} className="cmp-fade"><line x1={x} y1={H - 18} x2={x} y2={40} stroke="#c9a227" strokeWidth="3" strokeLinecap="round" /><path d={`M${x} 44 q 9 -8 14 -2`} stroke="#d9b54a" strokeWidth="3" fill="none" /></g>);
      for (let j = 0; j < 3; j++) els.push(<circle key={`s${i}-${j}`} className="cmp-seed" style={{ animationDelay: `${1.2 + i * 0.06 + j * 0.1}s` }} cx={x + 13} cy={H - 30 - j * 30} r="5" fill={PART_C} />);
    }
  } else if (ru) {
    const unitW = ru.broadcast ? 30 : 22;
    const n = Math.floor((W - 20) / unitW);
    for (let i = 0; i < n; i++) {
      const who = ru.unit[i % ru.unit.length];
      const x = 16 + i * unitW;
      const c = who === 'M' ? MAIN_C : PART_C;
      const tall = who === 'M' ? 92 : 58;
      els.push(
        <g key={i} className="cmp-row" style={{ animationDelay: `${i * 0.05}s` }}>
          <line x1={x} y1={H - 14} x2={x} y2={H - 14 - tall} stroke={c} strokeWidth="2" opacity=".35" />
          {Array.from({ length: who === 'M' ? 4 : 6 }).map((_, j) => (
            <g key={j} className="cmp-sway" style={{ animationDelay: `${(i + j) * 0.2}s` }}>
              <ellipse cx={x} cy={H - 22 - j * (tall / (who === 'M' ? 4 : 6))} rx={who === 'M' ? 7 : 4.5} ry={who === 'M' ? 9 : 5} fill={c} />
            </g>
          ))}
        </g>,
      );
    }
    if (ru.broadcast) for (let i = 0; i < 46; i++) {
      const x = 12 + ((i * 53) % (W - 24)), y = 26 + ((i * 37) % (H - 46));
      els.push(<circle key={`b${i}`} className="cmp-seed" style={{ animationDelay: `${0.6 + i * 0.03}s` }} cx={x} cy={y} r="3.4" fill={PART_C} />);
    }
  }
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="cmp-field" role="img" aria-label={T('জমিতে সারির ছবি', 'Rows in the field')}>
        <circle className="cmp-sun" cx={W - 26} cy={22} r="11" fill="#e8522c" opacity=".85" />
        <rect x="0" y={H - 12} width={W} height="12" fill="#b99a62" opacity=".55" />
        {els}
      </svg>
      <figcaption className="mt-1.5 flex flex-wrap gap-3 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="cmp-kind-dot" style={{ background: rec.kind === 'relay' ? '#c9a227' : MAIN_C }} />{L(nameOf(rec.main))}</span>
        <span className="inline-flex items-center gap-1.5"><span className="cmp-kind-dot" style={{ background: PART_C }} />{L(nameOf(rec.partner))}</span>
        <span>{T('(ছবি বোঝানোর জন্য, মাপমতো নয়)', '(a sketch, not to scale)')}</span>
      </figcaption>
    </figure>
  );
}

function dayWord(d, rec, T) {
  const zero = rec.anchor === 'amanHarvest' ? T('আমন কাটার দিন', 'Aman harvest day') : rec.main === 'tomato' ? T('চারা রোপণের দিন', 'transplanting day') : T('বোনার দিন', 'sowing day');
  if (d == null) return T('দিন লেখা নেই', 'day not given');
  if (d === 0) return zero;
  return d < 0 ? T(`${bnDigits(-d)} দিন আগে`, `${-d} days before`) : T(`${bnDigits(d)}তম দিন`, `day ${d}`);
}

function DayLine({ rec }) {
  const { T, L } = useStore();
  const tl = timeline(rec);
  if (!tl) return null;
  const span = tl.to - tl.from || 1;
  const pct = (d) => ((d - tl.from) / span) * 100;
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold"><CalendarDays size={16} className="text-primary-700" />{T('দিনের হিসাবে দুই ফসল', 'Both crops, day by day')}</div>
      <div className="relative rounded-xl bg-white/70 p-3 ring-1 ring-border">
        {tl.bars.map((b, i) => {
          const name = b.who === 'main' ? nameOf(rec.main) : nameOf(rec.partner);
          return (
            <div key={i} className="mb-2 last:mb-0">
              <div className="mb-0.5 text-[12.5px] text-muted">{L(name)}</div>
              <div className="relative h-4 rounded-full bg-ink/5">
                <div className="cmp-bar absolute top-0 h-4 rounded-full" style={{ left: `${pct(b.from)}%`, width: `${Math.max(2, pct(b.to) - pct(b.from))}%`, background: b.who === 'main' ? MAIN_C : PART_C, animationDelay: `${i * 0.2}s` }} />
              </div>
            </div>
          );
        })}
        <div className="relative mt-1 h-5">
          {tl.marks.map((d) => (
            <span key={d} className="absolute -translate-x-1/2 text-[11px] tabular text-muted" style={{ left: `${pct(d)}%` }}>{T(bnDigits(d), String(d))}</span>
          ))}
        </div>
        <div className="text-[11.5px] text-muted">{T(`০ = ${dayWord(0, rec, T)}; সংখ্যাগুলো সেই দিন থেকে কত দিন`, `0 = ${dayWord(0, rec, T)}; numbers are days from it`)}</div>
      </div>
    </div>
  );
}

function Steps({ rec }) {
  const { T, L } = useStore();
  if (!rec.steps?.length) return null;
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold"><Layers size={16} className="text-primary-700" />{T('ধাপে ধাপে, পরীক্ষায় যা করা হয়েছিল', 'Step by step, as done in the trial')}</div>
      <ol className="relative ml-2 space-y-2.5 border-l-2 border-primary-100 pl-5">
        {rec.steps.map((st, i) => (
          <li key={i} className="cmp-step relative" style={{ animationDelay: `${i * 0.06}s` }}>
            <span className="cmp-step-dot" style={{ left: '-27px' }} />
            <span className="mr-2 inline-block rounded-full bg-primary-50 px-2 py-0.5 text-[12px] font-semibold text-primary-800 ring-1 ring-primary-100">{dayWord(st.day, rec, T)}{st.fromDates ? T(' (তারিখ থেকে হিসাব)', ' (from the dates)') : ''}</span>
            <span className="text-[14.5px] leading-7">{L(st)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Fertiliser({ rec, areaDec }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const f = fertFor(rec, areaDec);
  if (!f) return null;
  return (
    <div className="mt-5">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-[14px] font-semibold"><FlaskConical size={16} className="text-primary-700" />{T(`সার: পরীক্ষার মাপ, আপনার ${bnDigits(areaDec)} শতকে`, `Fertiliser: the trial’s dose, on your ${areaDec} decimal`)} <Tags list={['RECORD', 'RULE']} /></div>
      <div className="overflow-x-auto rounded-xl ring-1 ring-border">
        <table className="w-full min-w-[420px] text-left text-[13.5px]">
          <thead className="bg-primary-50/70 text-[12.5px] text-muted">
            <tr><th className="px-3 py-2 font-semibold">{T('কী', 'What')}</th><th className="px-3 py-2 font-semibold">{T('পরীক্ষায় (হেক্টরে)', 'In the trial (per ha)')}</th><th className="px-3 py-2 font-semibold">{T('আপনার জমিতে', 'On your land')}</th></tr>
          </thead>
          <tbody>
            {f.lines.map((l, i) => (
              <tr key={i} className="border-t border-border/70">
                <td className="px-3 py-2 font-semibold">{l.product ? L(l.product) : l.written}</td>
                <td className="px-3 py-2 tabular text-muted">{f.basis === 'product' ? T(`${num(l.perHa, 'bn')} কেজি সার`, `${l.perHa} kg fertiliser`) : f.basis === 'asWritten' ? T(`${num(l.perHa, 'bn')} (যেমন লেখা)`, `${l.perHa} (as written)`) : T(`${num(l.perHa, 'bn')} কেজি ${l.written}`, `${l.perHa} kg ${l.written}`)}</td>
                <td className="px-3 py-2 font-bold tabular">{l.kg != null ? weightWord(l.kg, lang) : weightWord(l.asWritten, lang)}{l.nutrientKg != null && <span className="ml-1 text-[12px] font-normal text-muted">({T(`${weightWord(l.nutrientKg, 'bn')} ${l.nutrient}`, `${weightWord(l.nutrientKg, 'en')} ${l.nutrient}`)})</span>}</td>
              </tr>
            ))}
            {f.extra && <tr className="border-t border-border/70"><td className="px-3 py-2 font-semibold" colSpan={3}>{L(f.extra)}</td></tr>}
          </tbody>
        </table>
      </div>
      {rec.fertNote && <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[13px] leading-6 text-amber-950 ring-1 ring-amber-200">{L(rec.fertNote)}</p>}
      <p className="mt-2 text-[12.5px] leading-5 text-muted">
        {f.basis === 'nutrient'
          ? T('পুষ্টি থেকে সারের কেজি: ইউরিয়ায় ৪৬% নাইট্রোজেন, টিএসপিতে ২০% ফসফরাস, এমওপিতে ৫০% পটাশ, জিপসামে ১৮% সালফার, জিংক সালফেটে ৩৬% দস্তা, বরিক এসিডে ১৭% বোরন ধরে। কবে কতটা দেবেন তা ওপরের ধাপে। এটা পরীক্ষার জমির মাপ, আপনার মাটি পরীক্ষা নয় — মাটি পরীক্ষা থাকলে সেই মাপই আগে।', 'Nutrient to fertiliser: urea 46% nitrogen, TSP 20% phosphorus, MoP 50% potash, gypsum 18% sulphur, zinc sulphate 36% zinc, boric acid 17% boron. When to give how much is in the steps above. This is the trial field’s dose, not your soil test; a soil test comes first.')
          : T('কবে কতটা দেবেন তা ওপরের ধাপে। এটা পরীক্ষার জমির মাপ, আপনার মাটি পরীক্ষা নয় — মাটি পরীক্ষা থাকলে সেই মাপই আগে।', 'When to give how much is in the steps above. This is the trial field’s dose, not your soil test; a soil test comes first.')}
      </p>
    </div>
  );
}

function RowsIcon() {
  return (<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">{[6, 14, 22, 30, 38].map((x, i) => <rect key={x} className="cmp-row" style={{ animationDelay: `${i * 0.08}s` }} x={x - 2} y={i % 4 === 3 ? 18 : 8} width="4" height={i % 4 === 3 ? 26 : 34} rx="2" fill={i % 4 === 3 ? PART_C : MAIN_C} />)}</svg>);
}
function RelayIcon() {
  return (<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">{[8, 20, 32].map((x) => <rect key={x} className="cmp-fade" x={x} y="6" width="4" height="34" rx="2" fill="#c9a227" />)}{[14, 26, 38].map((x, i) => <circle key={x} className="cmp-seed" style={{ animationDelay: `${0.8 + i * 0.15}s` }} cx={x} cy="36" r="4" fill={PART_C} />)}</svg>);
}
function MixIcon() {
  return (<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">{[8, 22, 36].map((x) => <rect key={x} x={x - 2} y="8" width="4" height="34" rx="2" fill={MAIN_C} />)}{[[14, 12], [29, 18], [15, 30], [30, 34], [22, 24]].map(([x, y], i) => <circle key={i} className="cmp-seed" style={{ animationDelay: `${i * 0.1}s` }} cx={x} cy={y} r="3" fill={PART_C} />)}</svg>);
}
