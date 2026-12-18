// Reusable Smart Pesticide Compliance Checker Card (for Farmer, Seller, Officer & Buyer).
// Inspired by SoilSync's compliance_checker.php; never guesses chemical doses.
import { useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, Search } from 'lucide-react';
import { useStore } from '../../store';
import { checkPesticideCompliance } from '../../engine/pesticideCompliance';

const UI = {
  banned: { box: 'border-rose-300 bg-rose-50/90', badge: 'bg-rose-600 text-white', Icon: ShieldAlert, label: { bn: 'নিষিদ্ধ (ব্যবহার/বিক্রি বন্ধ)', en: 'Banned — do not use or sell' } },
  restricted: { box: 'border-orange-300 bg-orange-50/90', badge: 'bg-orange-600 text-white', Icon: AlertTriangle, label: { bn: 'উচ্চ ঝুঁকি / সীমিত ব্যবহার', en: 'Restricted / high hazard' } },
  low_risk: { box: 'border-emerald-300 bg-emerald-50/85', badge: 'bg-emerald-600 text-white', Icon: ShieldCheck, label: { bn: 'কম ঝুঁকি / IPM বিকল্প', en: 'Low-risk / IPM option' } },
  verify_label: { box: 'border-amber-200 bg-amber-50/80', badge: 'bg-amber-500 text-white', Icon: AlertTriangle, label: { bn: 'লেবেল ও DAE নিবন্ধন যাচাই করুন', en: 'Verify DAE label' } },
};

const SAMPLES = ['DDT', 'Carbofuran', 'নিম তেল', 'Pheromone'];

export default function PesticideComplianceCard({ roleLabel }) {
  const { T, L } = useStore();
  const [query, setQuery] = useState('');
  const res = useMemo(() => checkPesticideCompliance(query), [query]);
  const ui = res.status !== 'empty' ? UI[res.status] : null;
  const Icon = ui?.Icon;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-primary-800">
            <ShieldCheck size={14} /> {T('কীটনাশক কমপ্লায়েন্স চেকার (WHO / DAE)', 'Pesticide Compliance Checker (WHO / DAE)')}
          </p>
          <h2 className="mt-1 text-[18px] font-bold text-ink">
            {T('নিষিদ্ধ বা ঝুঁকিপূর্ণ কীটনাশক যাচাই করুন', 'Check banned or high-hazard pesticides')}
          </h2>
        </div>
        {roleLabel && <span className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-bold text-primary-900">{roleLabel}</span>}
      </div>

      <div className="relative mt-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={T('উপাদানের নাম লিখুন (যেমন: DDT, Monocrotophos, নিম তেল)', 'Enter active ingredient (e.g. DDT, Monocrotophos, Neem)')}
          className="w-full rounded-xl border border-line bg-white py-2.5 pl-9 pr-3 text-[14px] text-ink"
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        {SAMPLES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setQuery(s)}
            className="rounded-full bg-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-ink hover:bg-primary-100"
          >
            {s}
          </button>
        ))}
      </div>

      {ui && (
        <div className={`mt-3 rounded-xl border p-3.5 ${ui.box}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${ui.badge}`}>
              <Icon size={13} /> {L(ui.label)}
            </span>
            {res.hazardClass && <span className="font-mono text-[11.5px] font-semibold text-ink">{res.hazardClass}</span>}
          </div>
          <p className="mt-2 text-[13px] text-ink">{L(res.reason)}</p>
          <p className="mt-1 text-[12px] font-semibold text-muted">{L(res.action)}</p>
        </div>
      )}
    </section>
  );
}
