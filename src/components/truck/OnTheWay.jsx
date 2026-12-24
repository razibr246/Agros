// "On the way": the real towns, river crossings, petrol pumps, hospitals and police stations ahead of the truck, by name
// from OpenStreetMap (engine/onTheWay.js), and the plate with the road's number.
import { useEffect, useMemo, useState } from 'react';
import { Building2, Waves, Fuel, Hospital, Shield } from 'lucide-react';
import { useStore } from '../../store';
import { useFmt } from '../../supply/useFmt';
import { townsOn, stopsOn } from '../../supply/tripRoads';
import { STOP_WORD } from '../../engine/onTheWay';

export const STOP_ICON = { town: Building2, river: Waves, fuel: Fuel, hospital: Hospital, police: Shield };
const TONE = { town: 'bg-stone-700', river: 'bg-sky-600', fuel: 'bg-red-700', hospital: 'bg-emerald-700', police: 'bg-indigo-800' };

/** A road's own number, as OpenStreetMap has it. */
export const RoadPlate = ({ no, className = '' }) => (no ? <span className={`inline-block rounded-[5px] border-2 border-white bg-[#0b6b3a] px-1.5 text-[13px] font-bold leading-5 tracking-wide text-white shadow ${className}`}>{no}</span> : null);

/** What lies ahead: the whole way's towns and rivers, and the roadside of the next kilometres, read again every 5 km. */
export function useOnTheWay(trip, km) {
  const [far, setFar] = useState([]), [near, setNear] = useState([]), step = Math.floor((km ?? 0) / 5) * 5;
  useEffect(() => { let off = false; setFar([]); if (trip?.onRoad) townsOn(trip).then((r) => !off && setFar(r), () => {}); return () => { off = true; }; }, [trip]);
  useEffect(() => { let off = false; if (trip?.onRoad) stopsOn(trip, step).then((r) => !off && setNear(r), () => {}); else setNear([]); return () => { off = true; }; }, [trip, step]);
  return useMemo(() => [...far, ...near].sort((a, b) => a.km - b.km), [far, near]);
}

export default function OnTheWay({ list, km }) {
  const { T, L } = useStore();
  const f = useFmt(), ahead = list.filter((x) => x.km > km + 0.05);
  // the next of each kind first, so a pump or a hospital is not lost among the towns
  const kinds = new Set(), first = ahead.filter((x) => !kinds.has(x.kind) && kinds.add(x.kind)), show = [...new Set([...first, ...ahead])].slice(0, 6).sort((a, b) => a.km - b.km);
  if (!show.length) return null;
  return (
    <section aria-label={T('সামনে যা আছে', 'What lies ahead')}>
      <h4 className="mb-1.5 text-[13.5px] font-bold">{T('সামনে যা আছে', 'Ahead on the road')}</h4>
      <ul className="space-y-1.5">{show.map((x) => { const Icon = STOP_ICON[x.kind]; return (
        <li key={`${x.kind}-${x.km}`} className="flex items-center gap-2.5 text-[14px]"><span className={`grid size-7 shrink-0 place-items-center rounded-lg text-white ${TONE[x.kind]}`} role="img" aria-label={L(STOP_WORD[x.kind])}><Icon size={15} /></span><span className="min-w-0 flex-1 truncate font-semibold">{L(x.name)}</span><span className="shrink-0 tabular text-muted">{f.n(x.km - km, 1)} km</span></li>); })}</ul>
      <p className="mt-1.5 text-[12px] text-muted">{T('নাম ও জায়গা: ওপেনস্ট্রিটম্যাপ', 'Names and places: OpenStreetMap')}</p>
    </section>
  );
}
