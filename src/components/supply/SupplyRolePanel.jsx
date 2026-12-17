// The Login page's panel for the three roles that move a harvest after the field: cold storage, truck driver and bank.
// Each opens its own account (checked by the upazila office, with the papers in data/support/verification_docs.js),
// or looks around one of the sample stores, drivers or branches (DEMO) on its desk.
import { Link } from 'react-router-dom';
import { Snowflake, Truck, Landmark, UserPlus, ChevronRight, FileCheck2, Info } from 'lucide-react';
import { useStore } from '../../store';
import { useSupply } from '../../supply/SupplyProvider';
import { UPAZILAS } from '../../data/upazilas';
import { DOCS } from '../../engine/verification';
import { Tags } from '../ui';
import { useFmt } from '../../supply/useFmt';

const META = {
  coldstore: { icon: Snowflake, desk: 'coldstore', tone: 'from-sky-600 to-cyan-500',
    bn: 'হিমাগার মালিক', en: 'Cold store owner',
    what: { bn: 'প্রতিদিনের মজুত হালনাগাদ, কোন কৃষকের কত ফসল, গেটের ওজনে রসিদ (হ্যাশসহ), রসিদে ঋণ।', en: 'Update the stock every day, see each farmer’s crop, gate-weight receipts with a hash, loans on receipts.' } },
  driver: { icon: Truck, desk: 'driver', tone: 'from-amber-600 to-orange-500',
    bn: 'ট্রাক চালক', en: 'Truck driver',
    what: { bn: 'কাছের কৃষক ও ক্রেতার ট্রিপ, ভাড়ার দর-কষাকষি, এসক্রোতে টাকা, গ্রহীতার কোডে ডেলিভারি।', en: 'Trips from nearby farmers and buyers, haggle the fare, money held in escrow, delivery on the receiver’s code.' } },
  bank: { icon: Landmark, desk: 'bank', tone: 'from-emerald-700 to-teal-500',
    bn: 'ব্যাংক / এমএফএস শাখা', en: 'Bank / MFS branch',
    what: { bn: 'এসক্রো ছাড়, হিমাগার রসিদের বিপরীতে ঋণ, উপজেলার লেনদেনের হিসাব।', en: 'Escrow release, loans against cold store receipts, the upazila’s money flow.' } },
};

export default function SupplyRolePanel({ role }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const m = META[role];
  if (!m) return null;
  const Icon = m.icon;
  const docs = DOCS[role] ?? [];
  const samples = role === 'coldstore' ? sup.stores.filter((x) => x.sample) : role === 'driver' ? sup.drivers.filter((x) => x.sample) : sup.branches;
  // one sample per upazila keeps the list short
  const seen = new Set();
  const list = samples.filter((x) => (seen.has(x.upazila) ? false : seen.add(x.upazila)));
  return (
    <div className="mt-5 space-y-3">
      <Link to={`/join?role=${role}`} className="group relative flex items-center gap-3 overflow-hidden rounded-2xl border border-primary-200 bg-white p-4 transition hover:border-primary-400 hover:shadow-md">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${m.tone} text-white shadow-sm transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none`}><UserPlus size={21} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-bold text-ink">{T(`${m.bn} হিসেবে অ্যাকাউন্ট খুলুন`, `Open a ${m.en.toLowerCase()} account`)}</span>
          <span className="block text-[13.5px] leading-5 text-muted">{L(m.what)}</span>
        </span>
        <ChevronRight size={20} className="text-primary-600 transition group-hover:translate-x-0.5" />
      </Link>
      {docs.length > 0 && (
        <div className="rounded-2xl bg-white p-4 ring-1 ring-border">
          <p className="flex items-center gap-2 text-[14px] font-bold text-ink"><FileCheck2 size={17} className="text-primary-700" />{T('যাচাইয়ের জন্য যা লাগবে', 'What the office will check')}</p>
          <ul className="mt-2 grid gap-1.5 text-[13.5px] sm:grid-cols-2">
            {docs.map((d) => <li key={d.id} className="flex items-start gap-1.5"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500" /><span>{L(d)}{d.basis === 'law' && <span className="ml-1 text-[11.5px] font-semibold text-primary-700">{T('· আইনে', '· by law')}</span>}</span></li>)}
          </ul>
          <p className="mt-2 flex gap-1.5 text-[12.5px] leading-5 text-muted"><Info size={14} className="mt-0.5 shrink-0" />{T('অফিস কাগজ দেখে যাচাই করে; এর মানে DAM বা BRTA নিশ্চিত করেছে এমন নয়।', 'The office checks the papers it is shown; that does not mean DAM or BRTA confirmed them.')}</p>
        </div>
      )}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5">
        <p className="flex items-center justify-between gap-2 text-[13px] font-bold text-amber-950">{T('অ্যাকাউন্ট ছাড়া নমুনা দেখুন', 'Look at a sample without an account')}<Tags list={['DEMO']} /></p>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2">
          {list.map((x) => (
            <Link key={x.id} to={`/${role}/sample/${x.id}`} className="group flex items-center gap-3 rounded-xl bg-white p-3 ring-1 ring-amber-200 transition hover:ring-amber-400">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br ${m.tone} text-white`}><Icon size={18} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px] font-bold text-ink">{L(x.name)}</span>
                <span className="block truncate text-[12.5px] text-muted">
                  {L(UPAZILAS[x.upazila]?.name ?? { bn: x.upazila, en: x.upazila })}
                  {role === 'coldstore' && ` · ${f.tonnes(x.capacityKg)} · ${L(x.owner)}`}
                  {role === 'driver' && ` · ${L(x.vehicle)} · ${x.vehicleReg}`}
                </span>
              </span>
              <ChevronRight size={18} className="text-amber-700 transition group-hover:translate-x-0.5" />
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
