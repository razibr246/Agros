// Early wilting check: the farmer measures an open leaf and a rolled one, and engine/preWilt.js reads the leaf rolling index
// (LRI) with today's air dryness (VPD). A tool of its own, separate from the photo.
import { useStore } from '../../store';
import { Input, Note, Tags } from '../ui';
import { num, bnDigits } from '../../engine/dates';
import { VPD_PREWILT_KPA, LRI_ELEVATED_PCT } from '../../engine/preWilt';

export default function LeafRoll({ preWilt, lw, ln, onLw, onLn, tempC }) {
  const { s, T, L } = useStore(), lang = s.lang;
  return (
    <section className="rounded-2xl border border-border bg-white p-4 sm:p-5" aria-labelledby="lri-title">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="lri-title" className="text-[17px] font-bold text-ink">{T('পাতা মুড়ছে? পানির টান আগে ধরুন', 'Leaves rolling? Catch water stress early')}</h2>
        <Tags list={preWilt.valid ? ['OWN', 'MODEL', 'RULE'] : ['MODEL', 'RULE']} />
      </div>
      <p className="mt-1 text-[14px] leading-6 text-muted">{T('একটা খোলা পাতা আর একটা মোড়ানো পাতার চওড়া মাপুন। গাছ ঢলে পড়ার আগেই বোঝা যায় (pre-wilting)।', 'Measure the width of an open leaf and a rolled one. It shows the strain before the plant wilts (pre-wilting).')}</p>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="text-[14px] font-semibold">{T('খোলা পাতা (মিমি)', 'Open leaf (mm)')}<Input type="number" min="1" step="0.5" inputMode="decimal" placeholder={T('যেমন ১৪', 'e.g. 14')} value={lw} onChange={(e) => onLw(e.target.value)} className="mt-1 min-h-[48px]" /></label>
        <label className="text-[14px] font-semibold">{T('মোড়ানো পাতা (মিমি)', 'Rolled leaf (mm)')}<Input type="number" min="0" step="0.5" inputMode="decimal" placeholder={T('যেমন ১১', 'e.g. 11')} value={ln} onChange={(e) => onLn(e.target.value)} className="mt-1 min-h-[48px]" /></label>
        <div><p className="text-[14px] text-muted">{T('পাতা মোড়ানো (LRI)', 'Leaf Rolling Index (LRI)')}</p><p className="mt-1 text-[22px] font-bold tabular">{preWilt.valid ? `${num(preWilt.lri, lang, { dp: 1 })}%` : '–'}</p></div>
        <div><p className="text-[14px] text-muted">{T('বাতাসের শুষ্কতা (VPD)', 'Air dryness (VPD)')}</p><p className="mt-1 text-[22px] font-bold tabular">{num(preWilt.vpdKpa, lang, { dp: 2 })} <span className="text-[14px] font-normal text-muted">kPa · {num(tempC, lang, { dp: 0 })}°C</span></p></div>
      </div>
      {!preWilt.valid ? <p className="mt-3 text-[14px] leading-6 text-muted">{T('দুটি মাপ লিখলে ফল এখানে দেখাবে।', 'Type both widths to see the result here.')}</p> : <Note tone={preWilt.alert ? 'warn' : preWilt.lri >= LRI_ELEVATED_PCT ? 'gold' : 'ok'} className="mt-3">
        <b>{preWilt.earlyReversible ? T('আগাম সতর্কতা: এখনো ফেরানো যায়', 'Early warning: still reversible') : preWilt.alert ? T('পানির টান তীব্র', 'Severe leaf-rolling stress') : T('ঢলে পড়ার অবস্থা', 'Wilting status')}</b>
        <p>{L(preWilt.summary)}</p>
      </Note>}
      <p className="mt-2 text-[13px] text-muted">{T(`সতর্ক করে যখন LRI ≥ ${bnDigits(LRI_ELEVATED_PCT)}% এবং VPD ≥ ${num(VPD_PREWILT_KPA, 'bn', { dp: 1 })} kPa, দিনের গরমে।`, `Warns when LRI ≥ ${LRI_ELEVATED_PCT}% and VPD ≥ ${VPD_PREWILT_KPA} kPa in daytime heat.`)}</p>
    </section>
  );
}
