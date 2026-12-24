// Bangladesh by district for the admin portal: one measure as colour, every upazila office as a dot (a ring where the
// government page names no officer). Hover or focus shows the value; a tap opens that district's upazilas.
import { lazy, Suspense, useCallback, useState } from 'react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { mapPoint, mapDistrict } from '../../engine/national';

const RealMap = lazy(() => import('./RealDistrictMap')); // the same map on the satellite ground; the drawing below stands in where it cannot start

export default function DistrictMap({ map, values, bins, colours, unit, rows, onPick, picked }) {
  const { s, T, L } = useStore(), n = (v, dp = 0) => num(v, s.lang, { dp });
  const [at, setAt] = useState(null);
  const colour = (v) => (v == null ? '#e6e8e3' : colours[bins.findIndex((b) => v < b) === -1 ? colours.length - 1 : bins.findIndex((b) => v < b)]);
  const [plain, setPlain] = useState(false), colourOf = useCallback((en) => colour(values[en]), [values, colours, bins]); // eslint-disable-line react-hooks/exhaustive-deps
  const pc = unit === '%' ? '%' : '';
  const label = (i) => (i === 0 ? T(`${n(bins[0])}${pc}-এর কম`, `under ${n(bins[0])}${pc}`) : i === bins.length ? T(`${n(bins[i - 1])}${pc} বা বেশি`, `${n(bins[i - 1])}${pc} or more`) : `${n(bins[i - 1])}–${n(bins[i])}${pc}`);
  const d = at && map.districts.find((x) => x.en === at);
  return (
    <div>
      <div className={`relative mx-auto ${plain ? 'max-w-[460px]' : ''}`}>
        {!plain ? <Suspense fallback={<div className="h-[460px] animate-pulse rounded-2xl bg-black/[.05]" />}><RealMap map={map} colourOf={colourOf} rows={rows} onPick={onPick} onHover={setAt} picked={picked} onFail={() => setPlain(true)} /></Suspense>
        : <svg viewBox={`0 0 ${map.viewBox.join(' ')}`} className="block h-auto w-full" role="group" aria-label={T('জেলার মানচিত্র', 'Map of districts')}>
          {map.districts.map((x) => (
            <path key={x.en} d={x.d} fill={colour(values[x.en])} stroke={x.en === (at ?? picked) ? '#13261b' : '#fff'} strokeWidth={x.en === (at ?? picked) ? 3 : 1.2} tabIndex={0} role="button"
              aria-label={`${L(x)}: ${values[x.en] == null ? T('তথ্য নেই', 'no data') : `${n(values[x.en], 1)} ${unit}`}`} className="cursor-pointer outline-none"
              onMouseEnter={() => setAt(x.en)} onMouseLeave={() => setAt(null)} onFocus={() => setAt(x.en)} onBlur={() => setAt(null)}
              onClick={() => onPick(x.en)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(x.en); } }} />
          ))}
          <g pointerEvents="none">
            {rows.map((r) => { const [x, y] = mapPoint(r.hq); return r.officer?.name || r.kind !== 'upazila' ? <circle key={r.id} cx={x} cy={y} r="2.1" fill="#13261b" fillOpacity=".55" /> : <circle key={r.id} cx={x} cy={y} r="6" fill="#fff" stroke="#b42318" strokeWidth="3" />; })}
          </g>
        </svg>}
        <div aria-live="polite" className="pointer-events-none absolute right-2.5 top-2.5 z-[5] min-h-[52px] rounded-xl bg-white/95 px-3 py-2 text-right text-[13px] leading-5 shadow-sm ring-1 ring-border">
          {d ? <><b className="block text-[15px] text-ink">{L(d)}</b>{values[d.en] == null ? T('তথ্য নেই', 'No data') : `${n(values[d.en], 1)}${pc || ` ${unit}`}`}<span className="block text-muted">{T(`${n(rows.filter((r) => mapDistrict(r.district.en) === d.en).length)}টি জায়গা`, `${rows.filter((r) => mapDistrict(r.district.en) === d.en).length} places`)}</span></> : <span className="text-muted">{T('জেলায় চাপ দিন', 'Tap a district')}</span>}
        </div>
      </div>
      <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[13px] text-ink/80">
        {colours.map((c, i) => <li key={c} className="flex items-center gap-1.5"><span className="h-3.5 w-5 rounded" style={{ background: c }} />{label(i)}</li>)}
        <li className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-ink/60" />{T('উপজেলা', 'Upazila')}</li>
        <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-[#b42318] bg-white" />{T('কর্মকর্তার নাম নেই', 'No officer named')}</li>
      </ul>
    </div>
  );
}
