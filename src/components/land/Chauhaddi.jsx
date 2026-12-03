// চৌহদ্দি (the four boundaries) of a field, the way a Bangladeshi deed describes land: what lies on each side.
// The sides come from the field's own drawn boundary (engine/landApplication.js fieldSides / edgeSides). The drawing
// colours each side of the real outline by what the neighbour on it said: agreed, disputed or not yet answered.
import { useState } from 'react';
import { Compass, Handshake, AlertTriangle, Clock } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Input, Select, Segmented, Textarea, Tags } from '../ui';
import { SIDES, KINDS, VIA, edgeSides, fieldSides, latestWitness, neighbourSummary } from '../../engine/landApplication';
import { bnDigits } from '../../engine/dates';

const TONE = { agree: '#16a34a', disagree: '#dc2626', waiting: '#f59e0b', fixed: '#64748b' };
const sideTone = (app, side) => {
  const c = app.chauhaddi?.find((x) => x.side === side);
  if (!c) return '#cbd5e1';
  if (c.kind !== 'neighbour') return TONE.fixed;
  return TONE[latestWitness(app, side)?.says ?? 'waiting'];
};

/** The field's real outline with each side coloured by its neighbour's answer, and N/E/S/W marks. */
export function SidesSketch({ boundary, toneOf = () => '#16a34a', size = 168 }) {
  const edges = edgeSides(boundary);
  if (!edges.length) return null;
  const lat0 = edges[0].from[1] * (Math.PI / 180);
  const pts = edges.flatMap((e) => [e.from, e.to]).map(([lon, lat]) => [lon * Math.cos(lat0), lat]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(x1 - x0, y1 - y0) || 1, pad = 26, inner = size - 2 * pad;
  const P = ([lon, lat]) => [pad + ((lon * Math.cos(lat0) - x0) / span) * inner + (inner - ((x1 - x0) / span) * inner) / 2,
    pad + ((y1 - lat) / span) * inner + (inner - ((y1 - y0) / span) * inner) / 2];
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img" aria-label="Field outline with its four sides" className="shrink-0">
      <polygon points={edges.map((e) => P(e.from).join(',')).join(' ')} fill="#dcfce7" opacity="0.7" />
      {edges.map((e, i) => { const [a, b] = [P(e.from), P(e.to)]; return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={toneOf(e.side)} strokeWidth="5" strokeLinecap="round" />; })}
      {[['N', size / 2, 12], ['S', size / 2, size - 4], ['W', 6, size / 2 + 4], ['E', size - 12, size / 2 + 4]].map(([t, x, y]) => <text key={t} x={x} y={y} fontSize="12" fontWeight="700" fill="#475569" textAnchor="middle">{t}</text>)}
    </svg>
  );
}

const statusOf = (app, c) => {
  if (c.kind !== 'neighbour') return null;
  const w = latestWitness(app, c.side);
  return w ? w.says : 'waiting';
};

/** Read-only four boundaries with each neighbour's answer; officers can record a neighbour's answer. */
export function ChauhaddiPanel({ app, officer = null, onRecord = null }) {
  const { T, L } = useStore();
  const n = neighbourSummary(app);
  const rows = app.chauhaddi ?? [];
  if (!rows.length) return (
    <section className="rounded-2xl border border-dashed border-border p-4 text-[13.5px] text-muted">
      <p className="flex items-center gap-2 font-semibold text-ink"><Compass size={16} />{T('চৌহদ্দি', 'Four boundaries (chauhaddi)')}</p>
      {T('আবেদনকারী কোনো দিকের প্রতিবেশী বা রাস্তা-খালের নাম দেননি।', 'The applicant did not name a neighbour, road or canal on any side.')}
    </section>
  );
  return (
    <section className="rounded-2xl border border-border p-4">
      <h3 className="flex flex-wrap items-center gap-2 text-[15px] font-bold"><Compass size={16} />{T('চৌহদ্দি ও প্রতিবেশীর সাক্ষ্য', 'Four boundaries and neighbours’ word')} <Tags list={app.sample ? ['DEMO', 'RULE'] : ['RULE']} /></h3>
      <p className="text-[12.5px] text-muted">{T('দিকগুলো আঁকা সীমানা থেকে হিসাব করা; নাম আবেদনকারীর দেওয়া। প্রতিবেশীর সম্মতি আইলের বিষয়ে, মালিকানার নয়।', 'Sides are worked out from the drawn boundary; names are the applicant’s. A neighbour’s word is about the shared bund, not ownership.')}</p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
        <SidesSketch boundary={app.boundary} toneOf={(side) => sideTone(app, side)} />
        <ul className="flex-1 space-y-2">
          {rows.map((c) => { const st = statusOf(app, c); const w = latestWitness(app, c.side); return (
            <li key={c.side} className="rounded-xl bg-surface-2/60 p-2.5 text-[13.5px] leading-5">
              <span className="font-bold capitalize">{L(SIDES[c.side])}</span>{c.lengthM ? <span className="text-muted"> · {T(`প্রায় ${bnDigits(Math.round(c.lengthM))} মি`, `about ${Math.round(c.lengthM)} m`)}</span> : null}
              <span className="block">{L(KINDS[c.kind])}{c.name ? `: ${c.name}` : ''}</span>
              {st === 'agree' && <span className="block font-semibold text-primary-700"><Handshake size={14} className="mr-1 inline align-[-2px]" />{T(`${w.name} আইল মেনেছেন`, `${w.name} agreed the bund`)} <span className="font-normal text-muted">· {L(VIA[w.via])}</span></span>}
              {st === 'disagree' && <span className="block font-semibold text-red-700"><AlertTriangle size={14} className="mr-1 inline align-[-2px]" />{T(`${w.name} আইল মানছেন না`, `${w.name} disputes the bund`)} <span className="font-normal text-muted">· {L(VIA[w.via])}{w.note ? `: “${w.note}”` : ''}</span></span>}
              {st === 'waiting' && <span className="block font-semibold text-amber-700"><Clock size={14} className="mr-1 inline align-[-2px]" />{T('উত্তর বাকি', 'Not yet answered')}</span>}
            </li>
          ); })}
        </ul>
      </div>
      {n.total > 0 && <p className="mt-2 text-[13px] font-semibold">{T(`${bnDigits(n.total)} প্রতিবেশী: ${bnDigits(n.agreed)} মেনেছেন, ${bnDigits(n.disputed)} মানছেন না, ${bnDigits(n.waiting)} বাকি`, `${n.total} neighbour(s): ${n.agreed} agreed, ${n.disputed} disputed, ${n.waiting} waiting`)}</p>}
      {officer && onRecord && n.total > 0 && <RecordWitness app={app} onRecord={onRecord} />}
    </section>
  );
}

function RecordWitness({ app, onRecord }) {
  const { T, L } = useStore();
  const sides = (app.chauhaddi ?? []).filter((c) => c.kind === 'neighbour');
  const [side, setSide] = useState(sides.find((c) => !latestWitness(app, c.side))?.side ?? sides[0]?.side);
  const listed = sides.find((c) => c.side === side)?.name ?? '';
  const [name, setName] = useState(null);
  const [says, setSays] = useState('agree');
  const [via, setVia] = useState('officer_call');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const save = async () => {
    const r = await onRecord({ side, says, via, name: name ?? listed, note });
    if (r.ok) { setNote(''); setName(null); setError(null); } else setError(L(r.error));
  };
  return (
    <div className="mt-3 space-y-2 rounded-xl border border-border p-3">
      <p className="text-[13.5px] font-semibold">{T('প্রতিবেশীর উত্তর লিখুন (ফোনে বা সামনাসামনি শুনে)', 'Record a neighbour’s answer (heard by phone or in person)')}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Select value={side} onChange={(e) => { setSide(e.target.value); setName(null); }} aria-label={T('দিক', 'Side')}>
          {sides.map((c) => <option key={c.side} value={c.side}>{L(SIDES[c.side])}{c.name ? ` · ${c.name}` : ''}</option>)}
        </Select>
        <Input value={name ?? listed} onChange={(e) => setName(e.target.value)} placeholder={T('প্রতিবেশীর নাম', 'Neighbour’s name')} aria-label={T('প্রতিবেশীর নাম', 'Neighbour’s name')} />
      </div>
      <Segmented value={says} onChange={setSays} className="grid w-full grid-cols-2" options={[{ value: 'agree', label: T('আইল মানেন', 'Agrees') }, { value: 'disagree', label: T('মানেন না', 'Disputes') }]} />
      <Segmented value={via} onChange={setVia} className="grid w-full grid-cols-2" options={[{ value: 'officer_call', label: T('ফোনে', 'By phone') }, { value: 'in_person', label: T('সামনাসামনি', 'In person') }]} />
      <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={says === 'disagree' ? T('কোথায় অমিল? (লাগবে)', 'Where is the bund wrong? (required)') : T('মন্তব্য (ইচ্ছামতো)', 'Note (optional)')} />
      <Button onClick={save}>{T('লিখে রাখুন', 'Record answer')}</Button>
      {error && <p className="text-[13px] font-semibold text-red-700" role="alert">{error}</p>}
    </div>
  );
}

/** Farmer's form: for each side of the drawn field, who or what is there. */
export function ChauhaddiEditor({ boundary, value = [], onChange }) {
  const { T, L } = useStore();
  const sides = boundary ? fieldSides(boundary) : [];
  if (!sides.length) return <p className="text-[13px] text-muted">{T('আগে মানচিত্রে জমি আঁকুন; তারপর চার দিক এখানে আসবে।', 'Draw the field on the map first; its sides will appear here.')}</p>;
  const get = (side) => value.find((c) => c.side === side) ?? { side, kind: '', name: '' };
  const put = (side, patch) => {
    const next = sides.map((s) => ({ ...get(s.side), lengthM: s.lengthM, ...(s.side === side ? patch : {}) })).filter((c) => c.kind);
    onChange(next);
  };
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <SidesSketch boundary={boundary} size={140} toneOf={(side) => (get(side).kind ? (get(side).kind === 'neighbour' ? TONE.waiting : TONE.fixed) : '#cbd5e1')} />
      <div className="flex-1 space-y-2">
        {sides.map((s) => { const c = get(s.side); return (
          <div key={s.side} className="grid gap-2 sm:grid-cols-[110px_1fr_1fr] sm:items-center">
            <span className="text-[13.5px] font-semibold capitalize">{L(SIDES[s.side])} <span className="font-normal text-muted">· {T(`${bnDigits(Math.round(s.lengthM))} মি`, `${Math.round(s.lengthM)} m`)}</span></span>
            <Select value={c.kind} onChange={(e) => put(s.side, { kind: e.target.value })} aria-label={T(`${SIDES[s.side].bn} দিকে কী`, `What is on the ${SIDES[s.side].en}`)}>
              <option value="">{T('— বেছে নিন —', '— choose —')}</option>
              {Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}
            </Select>
            <Input value={c.name} disabled={!c.kind} onChange={(e) => put(s.side, { name: e.target.value })} placeholder={c.kind === 'neighbour' ? T('প্রতিবেশীর নাম', 'Neighbour’s name') : T('নাম (ইচ্ছামতো)', 'Name (optional)')} />
          </div>
        ); })}
        <p className="text-[12.5px] text-muted">{T('দলিলের মতো চার দিক লিখুন। যাঁদের নাম দেবেন, অফিস তাঁদের কাছে জানতে চাইতে পারে আইল ঠিক আছে কি না; সবাই মানলে মাঠ পরিদর্শন কম লাগে।', 'Name the four sides as a deed does. The office may ask the neighbours you name whether the bund is right; if they all agree, a field visit is less often needed.')}</p>
      </div>
    </div>
  );
}
