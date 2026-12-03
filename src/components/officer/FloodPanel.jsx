// River flood outlook for the officer's upazila (redesign step 5, from step 2): the GloFAS 30-day forecast flow at
// the upazila's river cell against that cell's own history since 1997 (engine/triage.js floodOutlook). A flow in m³/s,
// never a river level; the official warning is BWDB's Flood Forecasting and Warning Centre.
import { useMemo } from 'react';
import { Waves, ExternalLink } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import { floodOutlook } from '../../engine/triage';
import { num, parseISO, fmtDate, bnDigits } from '../../engine/dates';

const LEVEL = {
  high: ['bg-red-100 text-red-800', 'বন্যার মাত্রা ছাড়াতে পারে', 'May pass the yearly flood level'],
  medium: ['bg-amber-100 text-amber-900', 'স্বাভাবিকের চেয়ে উঁচু প্রবাহ', 'Higher than usual flow'],
  clear: ['bg-emerald-100 text-emerald-900', 'স্বাভাবিক সীমার ভেতরে', 'Within the usual range'],
};

export default function FloodPanel({ river, riverCell, loading = false }) {
  const { s, T, today } = useStore();
  const lang = s.lang;
  const o = useMemo(() => (riverCell?.applies ? floodOutlook({ river, levels: riverCell.levels, today }) : null), [river, riverCell, today]);
  const q = (v) => num(Math.round(v), lang);
  return (
    <Card className="p-5" data-tour="flood-panel">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-blue-100 text-blue-800"><Waves size={19} aria-hidden /></span>
        <h2 className="text-[18px] font-bold">{T('নদীর বন্যার পূর্বাভাস', 'River flood outlook')}</h2>
        <Tags list={['MODEL', 'RULE']} />
      </div>
      {!riverCell?.applies ? (
        <p className="mt-3 text-[14px] text-muted">{T('এই উপজেলায় নদীর প্রবাহ দেখা হয় না: জোয়ার-ভাটার এলাকা বা কাছে মডেলের কোনো নদী নেই। পানি উন্নয়ন বোর্ডের সতর্কতা দেখুন।', 'River flow is not checked in this upazila: it is tidal, or the model has no river near it. Follow the Water Development Board warnings.')}</p>
      ) : loading && !o ? (
        <p className="mt-3 text-[14px] text-muted">{T('নদীর পূর্বাভাস আসছে…', 'Fetching the river forecast…')}</p>
      ) : !o ? (
        <p className="mt-3 text-[14px] text-muted">{T('নদীর পূর্বাভাস পাওয়া যায়নি, তাই এখন দেখা হয়নি।', 'The river forecast could not be fetched, so it is not checked now.')}</p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px]">
            <span className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-bold ${LEVEL[o.level][0]}`}>{T(LEVEL[o.level][1], LEVEL[o.level][2])}</span>
            <span>{T(`সর্বোচ্চ ${q(o.peak.q)} ঘমি/সে, ${fmtDate(parseISO(o.peak.d), lang)}`, `Peak ${q(o.peak.q)} m³/s on ${fmtDate(parseISO(o.peak.d), lang)}`)}</span>
            {o.first && <span className="text-muted">· {T(`উঁচু প্রবাহ শুরু ${fmtDate(parseISO(o.first.d), lang)}`, `high from ${fmtDate(parseISO(o.first.d), lang)}`)}</span>}
          </div>
          <FlowBars o={o} />
          <p className="mt-2 text-[12.5px] leading-5 text-muted">{T(
            `রেখা: এখানে ১০ দিনের ৯ দিন প্রবাহ ${q(o.p90)} ঘমি/সে-এর নিচে থাকে; দুই বছরে একবার ${q(o.ret2)} ছাড়ায় (১৯৯৭ থেকে এই জায়গার নিজের হিসাব)। GloFAS v4, Open-Meteo-র মাধ্যমে; এটি প্রবাহ, পানির উচ্চতা নয়।`,
            `Lines: here the flow stays under ${q(o.p90)} m³/s on 9 days in 10, and passes ${q(o.ret2)} about every other year (this cell’s own record since 1997). GloFAS v4 via Open-Meteo; a flow, not a water level.`)}
            {riverCell.small && T(' ছোট নদী: ৫ কিমি মডেল একে কম নিখুঁত ধরে।', ' A small river: the 5 km model resolves it less well.')}</p>
        </>
      )}
      <a href="http://www.ffwc.gov.bd/" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-primary-700 underline underline-offset-2">
        {T('সরকারি সতর্কতা: বন্যা পূর্বাভাস ও সতর্কীকরণ কেন্দ্র (ffwc.gov.bd), ফোন ১০৯০', 'Official warning: Flood Forecasting and Warning Centre (ffwc.gov.bd), call 1090')}<ExternalLink size={12} aria-hidden />
      </a>
    </Card>
  );
}

function FlowBars({ o }) {
  const { s, T } = useStore();
  const W = 300, H = 90;
  const max = Math.max(o.ret2 * 1.1, ...o.days.map((x) => x.q));
  const y = (v) => H - (v / max) * H;
  const bw = W / o.days.length;
  return (
    <svg viewBox={`0 0 ${W} ${H + 14}`} className="mt-3 h-auto w-full" role="img" aria-label={T(`আগামী ${bnDigits(o.days.length)} দিনের নদীর প্রবাহ`, `River flow over the next ${o.days.length} days`)}>
      {o.days.map((x, i) => <rect key={x.d} x={i * bw + 0.5} y={y(x.q)} width={Math.max(1, bw - 1)} height={H - y(x.q)} fill={x.flood ? '#b42318' : x.high ? '#d97706' : '#3b82f6'} rx="1" />)}
      <line x1="0" x2={W} y1={y(o.p90)} y2={y(o.p90)} stroke="#d97706" strokeDasharray="4 3" />
      <line x1="0" x2={W} y1={y(o.ret2)} y2={y(o.ret2)} stroke="#b42318" strokeDasharray="4 3" />
      <text x="0" y={H + 12} fontSize="9" fill="#64748b">{s.lang === 'en' ? 'tomorrow' : 'কাল'}</text>
      <text x={W} y={H + 12} fontSize="9" fill="#64748b" textAnchor="end">{s.lang === 'en' ? `+${o.days.length} days` : `+${bnDigits(o.days.length)} দিন`}</text>
    </svg>
  );
}
