import { useStore } from '../../store';
import { DATASETS } from '../../engine/provenance';
import { num } from '../../engine/dates';

// Each dot is coloured by what kind of evidence the source is, with the same hues as the source tags (ui.jsx).
const KIND = { SAT: '#6366f1', MODEL: '#14b8a6', STATION: '#0891b2', RECORD: '#0ea5e9' };

const ROW_A = [
  { name: 'NASA POWER', tag: '25 yr weather', dot: KIND.MODEL },
  { name: 'GPM IMERG', tag: '11 km rain', dot: KIND.SAT },
  { name: 'MODIS NDVI', tag: '5 km greenness', dot: KIND.SAT },
  { name: 'SMAP & GRACE', tag: 'soil & aquifer', dot: KIND.SAT },
  { name: 'SRTM 30m', tag: 'elevation & slope', dot: KIND.SAT },
  { name: 'NEX-GDDP CMIP6', tag: '8 climate models', dot: KIND.MODEL },
  { name: 'HLS · GIBS', tag: '30 m imagery', dot: KIND.SAT },
  { name: 'NASA SEDAC', tag: '1 km population', dot: KIND.RECORD },
];

const ROW_B = [
  { name: 'Sentinel-1 SAR', tag: 'radar through cloud', dot: KIND.SAT },
  { name: 'Sentinel-2', tag: '10 m field NDVI', dot: KIND.SAT },
  { name: 'GloFAS', tag: 'river flow since 1997', dot: KIND.MODEL },
  { name: 'ISRIC SoilGrids', tag: '250 m pH & carbon', dot: KIND.MODEL },
  { name: 'SRDI Guide', tag: 'union fertiliser', dot: KIND.RECORD },
  { name: 'BMD Stations', tag: 'station calibration', dot: KIND.STATION },
  { name: 'BBS & FAOSTAT', tag: 'census & yields', dot: KIND.RECORD },
  { name: 'DAM Prices', tag: 'district haat rates', dot: KIND.RECORD },
];

function MarqueeRow({ items, reverse = false }) {
  const doubled = [...items, ...items];
  return (
    <div className="ag-ticker-wrap py-1.5">
      <div className={`ag-ticker-track ${reverse ? 'is-reverse' : ''}`}>
        {doubled.map((item, i) => (
          <a
            key={`${item.name}-${i}`}
            href="#data"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById('data')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="group inline-flex shrink-0 items-center gap-2.5 rounded-xl border border-primary-900/10 bg-white/85 px-3.5 py-2 shadow-[inset_0_1px_0_#fff,0_4px_12px_-6px_rgba(13,38,20,.14)] backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-coral-400/45 hover:bg-white"
          >
            <span className="h-2 w-2 rounded-full transition-transform duration-200 group-hover:scale-125" style={{ background: item.dot, boxShadow: `0 0 10px ${item.dot}` }} />
            <span className="text-[13px] font-bold text-ink">{item.name}</span>
            <span className="font-mono text-[10.5px] font-medium text-muted">{item.tag}</span>
          </a>
        ))}
      </div>
    </div>
  );
}

/**
 * DatasetTicker — Dual-direction infinite marquee of real satellite & institutional sources (from razib-miah .ticker).
 */
export default function DatasetTicker() {
  const { T } = useStore();
  return (
    <section aria-label={T('তথ্যের উৎসসমূহ', 'Real data sources')} className="py-5">
      <div className="page-shell mb-2 flex items-center justify-between gap-2">
        <span className="font-mono-label text-primary-700">{T('যে তথ্য থেকে হিসাব', 'WHERE THE NUMBERS COME FROM')}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] font-semibold text-muted">
          {(() => { const shown = ROW_A.length + ROW_B.length, all = DATASETS.filter((x) => x.kind !== 'DEMO' && x.id !== 'soiltest').length; return T(`${num(all, 'bn')}টি উৎসের ${num(shown, 'bn')}টি`, `${shown} of the ${all} sources`); })()}
          {[['SAT', 'উপগ্রহ', 'satellite'], ['MODEL', 'মডেল', 'model'], ['STATION', 'স্টেশন', 'station'], ['RECORD', 'রেকর্ড', 'record']].map(([k, bn, en]) => (
            <span key={k} className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: KIND[k] }} aria-hidden />{T(bn, en)}</span>
          ))}
        </span>
      </div>
      <MarqueeRow items={ROW_A} />
      <MarqueeRow items={ROW_B} reverse />
    </section>
  );
}
