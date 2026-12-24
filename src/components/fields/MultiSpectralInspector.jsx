// The field in light the eye cannot see: real pictures and band values of the newest Sentinel-2 pass over this field,
// fetched when the part is opened. Nothing here is a typical or example curve: with no answer, it says so.
import { useEffect, useMemo, useState } from 'react';
import { Layers, Loader2, RefreshCw } from 'lucide-react';
import { useStore } from '../../store';
import { Button, Segmented, Tags } from '../ui';
import { ShapeOverPhoto } from '../map/FieldShape';
import { bandPictures, fieldBands, pictureBox } from '../../engine/sentinel';
import { shapeKey } from '../../engine/landgeom';
import { STORAGE_PREFIX } from '../../config/brand';
import { fmtDate, num, parseISO } from '../../engine/dates';

const VIEWS = {
  infrared: {
    name: { bn: 'গাছের সতেজতা', en: 'Plant vigour' },
    help: { bn: 'গাছের পাতা ইনফ্রারেড আলো বেশি ফেরত দেয়। তাই ঘন সবুজ ফসল এখানে লাল, খালি মাটি নীলচে বা ধূসর।', en: 'Leaves send back a lot of infrared light, so thick green crop is red here and bare soil is bluish or grey.' },
    bands: 'B8, B4, B3',
  },
  moisture: {
    name: { bn: 'ফসল ও মাটি', en: 'Crop and soil' },
    help: { bn: 'ফসল এখানে সবুজ, শুকনো খালি মাটি লালচে বা বাদামি, পানি কালচে।', en: 'Crop is green here, dry bare soil reddish or brown, and water dark.' },
    bands: 'B11, B8, B2',
  },
  water: {
    name: { bn: 'পানি', en: 'Water' },
    help: { bn: 'যত গাঢ় নীল, তত বেশি খোলা পানির মতো। ফসলে ঢাকা জমির নিচের পানি এতে দেখা যায় না।', en: 'The darker the blue, the more it looks like open water. Water under a crop does not show.' },
    bands: '(B3 − B8) / (B3 + B8)',
  },
};
const COLOUR = {
  B02: { bn: 'নীল', en: 'Blue' }, B03: { bn: 'সবুজ', en: 'Green' }, B04: { bn: 'লাল', en: 'Red' },
};
const cacheKey = (p, scene) => `${STORAGE_PREFIX}.bands.${p.id}|${p.lat.toFixed(5)}|${p.lon.toFixed(5)}|${p.area_dec}|${p.boundary ? shapeKey(p.boundary) : ''}|${scene}`;

function BandBars({ rows, lang, label }) {
  const top = Math.max(60, ...rows.map((r) => r.pct)), h = 110;
  return (
    <svg viewBox="0 0 350 158" className="mt-2 w-full" role="img" aria-label={label}>
      <line x1="4" x2="346" y1={h + 18} y2={h + 18} stroke="currentColor" strokeOpacity="0.2" />
      {rows.map((r, i) => {
        const x = 6 + i * 34, bh = Math.max(1, (r.pct / top) * h);
        return (
          <g key={r.band}>
            <title>{`${r.band}, ${r.nm} nm: ${r.pct}%`}</title>
            <path d={`M${x},${h + 18} v${-(bh - Math.min(4, bh))} q0,${-Math.min(4, bh)} 4,${-Math.min(4, bh)} h20 q4,0 4,${Math.min(4, bh)} v${bh - Math.min(4, bh)} z`} className="fill-primary-600" />
            <text x={x + 14} y={h + 13 - bh} textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor">{num(Math.round(r.pct), lang)}</text>
            <text x={x + 14} y={h + 31} textAnchor="middle" fontSize="9.5" fill="currentColor">{COLOUR[r.band]?.[lang] ?? r.band.replace('B0', 'B')}</text>
            <text x={x + 14} y={h + 43} textAnchor="middle" fontSize="8" fill="currentColor" fillOpacity="0.65">{num(r.nm, lang)}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function MultiSpectralInspector({ parcel, scene, date }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [view, setView] = useState('infrared');
  const [bad, setBad] = useState({});
  const [st, setSt] = useState({ phase: 'load' });
  const [again, setAgain] = useState(0);
  const pics = useMemo(() => (scene ? bandPictures({ scene, date }, parcel) : null), [scene, date, parcel]);
  useEffect(() => {
    if (!scene) return undefined;
    const k = cacheKey(parcel, scene);
    try { const c = JSON.parse(localStorage.getItem(k) || 'null'); if (c) { setSt({ phase: 'done', rows: c }); return undefined; } } catch { /* unreadable copy: fetch again */ }
    const ac = new AbortController();
    setSt({ phase: 'load' }); setBad({});
    fieldBands({ scene, date }, parcel, ac.signal).then((rows) => {
      if (ac.signal.aborted) return;
      setSt(rows ? { phase: 'done', rows } : { phase: 'error' });
      if (rows) try { localStorage.setItem(k, JSON.stringify(rows)); } catch { /* storage full */ }
    }).catch((e) => { if (e.name !== 'AbortError') setSt({ phase: 'error' }); });
    return () => ac.abort();
  }, [parcel, scene, date, again]);
  if (!scene) return null;
  const day = T(fmtDate(parseISO(date), 'bn'), fmtDate(parseISO(date), 'en'));
  const failed = T('আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not be fetched. Check the connection and try again.');
  return (
    <section data-testid="field-bands">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[17px] font-bold"><Layers size={17} className="text-primary-600" />{T('চোখে দেখা যায় না এমন আলোয় জমি', 'The field in light the eye cannot see')}</h3>
        <Tags list={['SAT']} />
      </div>
      <div className="mt-3 grid gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <Segmented value={view} onChange={setView} className="mb-3 grid w-full grid-cols-3" options={Object.entries(VIEWS).map(([value, v]) => ({ value, label: L(v.name) }))} />
          <div className="relative aspect-square overflow-hidden rounded-2xl bg-primary-950">
            {bad[view] ? <p className="absolute inset-0 grid place-items-center p-6 text-center text-[13.5px] text-white/85">{failed}</p>
              : <><img key={pics[view]} src={pics[view]} alt={L(VIEWS[view].name)} className="crisp-img h-full w-full object-cover" onError={() => setBad((b) => ({ ...b, [view]: true }))} decoding="async" /><ShapeOverPhoto parcel={parcel} box={pictureBox(parcel)} /></>}
          </div>
          <p className="mt-2 text-[13.5px] leading-6">{L(VIEWS[view].help)}</p>
          <p className="text-[12px] text-muted">{T('ব্যান্ড', 'Bands')}: {VIEWS[view].bands} · {T('সেন্টিনেল-২', 'Sentinel-2')}, {day}</p>
        </div>
        <div className="min-w-0">
          <h4 className="text-[15px] font-bold">{T('এই জমি কোন আলো কতটা ফেরত দিয়েছে (%)', 'How much of each light this field sent back (%)')}</h4>
          {st.phase === 'done' ? <BandBars rows={st.rows} lang={lang} label={st.rows.map((r) => `${r.band} ${r.pct}%`).join(', ')} />
            : st.phase === 'load' ? <p className="flex items-center gap-2 py-10 text-[14px] text-muted"><Loader2 size={18} className="animate-spin" />{T('উপগ্রহের মান আনা হচ্ছে…', 'Fetching the satellite values…')}</p>
              : <div className="space-y-2 py-6 text-[14px] text-muted"><p>{failed}</p><Button variant="secondary" onClick={() => { setBad({}); setAgain((x) => x + 1); }}><RefreshCw size={15} />{T('আবার চেষ্টা', 'Try again')}</Button></div>}
          <p className="mt-2 text-[13px] leading-6 text-muted">{T('নিচের সংখ্যা আলোর তরঙ্গের মাপ (ন্যানোমিটার)। সতেজ ফসলে লাল আলো কম আর B8 (ইনফ্রারেড) অনেক বেশি ফেরে; খালি মাটিতে দুটোর তফাত কম। এটি জমির দাগের ভেতরের গড়, ফসলের রোগ বলে না।', 'The lower numbers are wavelengths in nanometres. A healthy crop sends back little red and much B8 (infrared); over bare soil the two are closer. This is the average inside the field’s line and does not name a disease.')}</p>
        </div>
      </div>
    </section>
  );
}
