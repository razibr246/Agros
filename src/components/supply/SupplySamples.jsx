// Sample accounts for cold storage, truck driver and bank, shown right under the role picker on /login: one tap opens
// that sample's desk in its own app (/coldstore/sample/:id …), no sign-in. Invented (DEMO); see data/support/sample_supply.js.
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useStore } from '../../store';
import { Tags } from '../ui';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { UPAZILAS } from '../../data/upazilas';
import { SUPPLY_ROLES } from '../../supply/features';

const TONE = { coldstore: 'from-sky-600 to-cyan-500', driver: 'from-amber-600 to-orange-500', bank: 'from-emerald-700 to-teal-500' };

// role: show only that role's samples (the Login picker shows the selected role's).
export default function SupplySamples({ per = 2, role: only = null }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const one = (list) => { const seen = new Set(); return list.filter((x) => (seen.has(x.upazila) ? false : seen.add(x.upazila))).slice(0, per); };
  const cols = {
    coldstore: one(sup.stores.filter((x) => x.sample)),
    driver: one(sup.drivers.filter((x) => x.sample)),
    bank: one(sup.branches),
  };
  const line = (role, x) => (role === 'coldstore' ? `${L(x.owner)} · ${f.tonnes(x.capacityKg)}` : role === 'driver' ? `${L(x.vehicle)}${x.online ? ` · ● ${T('অনলাইন', 'online')}` : ''}` : `${T('রাউটিং', 'Routing')} ${x.routingNo}`);
  return (
    <section aria-label={T('নমুনা অ্যাকাউন্ট', 'Sample accounts')} className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/50 p-3">
      <p className="flex items-center justify-between gap-2 px-1 text-[13.5px] font-bold text-amber-950">{T('নমুনা অ্যাকাউন্ট — সাইন ইন ছাড়াই খুলুন', 'Sample accounts — open without signing in')}<Tags list={['DEMO']} /></p>
      <div className="mt-2 space-y-3">
        {Object.entries(cols).filter(([role]) => !only || role === only).map(([role, list]) => {
          const r = SUPPLY_ROLES[role];
          return (
            <div key={role}>
              <p className="mb-1.5 flex items-center justify-between gap-1.5 px-1 text-[12.5px] font-bold uppercase tracking-wide text-muted"><span className="inline-flex items-center gap-1.5"><r.icon size={14} />{L(r)}</span><Link to={`/${role}/samples`} className="normal-case tracking-normal text-primary-800 underline-offset-2 hover:underline">{T('সব নমুনা', 'All samples')} →</Link></p>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {list.map((x) => (
                  <li key={x.id}>
                    <Link to={`/${role}/sample/${x.id}`} className="group flex items-center gap-2.5 rounded-xl bg-white p-2.5 ring-1 ring-amber-200/70 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-amber-400 motion-reduce:hover:translate-y-0">
                      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${TONE[role]} text-white`}><r.icon size={16} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-bold text-ink">{L(x.name)}</span>
                        <span className="block truncate text-[11.5px] text-muted">{L(UPAZILAS[x.upazila]?.name ?? { bn: x.upazila, en: x.upazila })} · {line(role, x)}</span>
                      </span>
                      <ChevronRight size={16} className="shrink-0 text-amber-700 transition group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
