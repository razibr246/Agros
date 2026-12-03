// The office's view of farmers' own updates (engine/farmerUpdate.js regionalSummary): per union of this upazila, how
// many farms reported in the last 7 days and the share reporting dry soil, a weak crop or a problem. A union with fewer
// than MIN_CELL farms shows no numbers at all, so no single farm can be picked out; names and notes never reach this
// view. The reports are farmer-reported and, in this demo, only the ones saved in this browser.
import { useMemo } from 'react';
import { ClipboardCheck, Lock } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import { regionalSummary, MIN_CELL } from '../../engine/farmerUpdate';
import { unionsOf } from '../../data/demo';
import { num, bnDigits } from '../../engine/dates';

export default function FarmerUpdateSummary({ upazilaId }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const unions = useMemo(() => unionsOf(upazilaId), [upazilaId]);
  const rows = useMemo(() => {
    const ids = new Set(unions.map((u) => u.id));
    return regionalSummary((s.fieldUpdates ?? []).filter((u) => ids.has(u.union)), { now: Date.now() });
  }, [s.fieldUpdates, unions]);
  const name = (id) => { const u = unions.find((x) => x.id === id); return u ? L(u.full) : id; };
  const pct = (v) => `${num(v, lang)}%`;

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-100 text-primary-800"><ClipboardCheck size={19} aria-hidden /></span>
        <h2 className="text-[18px] font-bold">{T('খামারির হালনাগাদ: গত ৭ দিন', 'Farmers’ updates: last 7 days')}</h2>
        <Tags list={['DEMO']} />
      </div>
      <p className="mt-2 text-[14px] leading-6 text-muted">
        {T(`কৃষকের নিজের জানানো অবস্থা, ইউনিয়ন ধরে। প্রতিটি খামার একবার গোনা হয় (তার শেষ হালনাগাদ)। ${bnDigits(MIN_CELL)}টির কম খামার হলে সংখ্যা দেখানো হয় না, যাতে কোনো একজনকে চেনা না যায়; নাম বা নোট এখানে আসে না।`,
          `What farmers reported themselves, by union. Each farm counts once (its latest update). With fewer than ${MIN_CELL} farms a union shows no numbers, so no one farm can be picked out; names and notes never reach this view.`)}
      </p>
      {!rows.length ? <p className="mt-3 text-[14px]">{T('এই উপজেলা থেকে গত ৭ দিনে কোনো হালনাগাদ আসেনি।', 'No updates from this upazila in the last 7 days.')}</p> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[460px] text-left text-[14px]">
            <thead className="text-[12.5px] text-muted"><tr>
              <th className="py-1.5 pr-3 font-semibold">{T('ইউনিয়ন', 'Union')}</th>
              <th className="py-1.5 pr-3 font-semibold">{T('খামার', 'Farms')}</th>
              <th className="py-1.5 pr-3 font-semibold">{T('মাটি শুকনো', 'Dry soil')}</th>
              <th className="py-1.5 pr-3 font-semibold">{T('ফসল দুর্বল', 'Weak crop')}</th>
              <th className="py-1.5 font-semibold">{T('সমস্যা জানিয়েছে', 'Reported a problem')}</th>
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.union} className="border-t border-line">
                  <td className="py-2 pr-3 font-semibold">{name(r.union)}</td>
                  {r.suppressed
                    ? <td colSpan={4} className="py-2 text-muted"><span className="inline-flex items-center gap-1.5"><Lock size={13} aria-hidden />{T(`${bnDigits(MIN_CELL)}টির কম খামার: গোপন রাখা হয়েছে`, `Fewer than ${MIN_CELL} farms: kept private`)}</span></td>
                    : <><td className="py-2 pr-3 tabular">{num(r.farms, lang)}</td><td className="py-2 pr-3 tabular">{pct(r.dry)}</td><td className="py-2 pr-3 tabular">{pct(r.weak)}</td><td className="py-2 tabular">{pct(r.problem)}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-[12px] text-muted">{T('এই ডেমোতে শুধু এই ব্রাউজারে রাখা হালনাগাদ দেখা যায়; আসল সার্ভার এখনো নেই।', 'In this demo only updates saved in this browser show; there is no real server yet.')}</p>
    </Card>
  );
}
