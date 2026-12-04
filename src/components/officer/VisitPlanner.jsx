// This week's visits (officer triage): which K farms to go to, picked by engine/visitQubo.js. The choice is a QUBO,
// the problem form quantum annealers take, solved here on the phone by simulated annealing (no quantum hardware), and
// it can be downloaded for an outside quantum or quantum-inspired solver. Farms close together share a trip.
import { useEffect, useMemo, useState } from 'react';
import { Route, Download, Atom } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Tags } from '../ui';
import { planVisits, exportQubo, NEAR_KM } from '../../engine/visitQubo';
import { loadVisitWasm, annealFast, visitWasmReady } from '../../engine/visitQuboWasm';
import { num, bnDigits } from '../../engine/dates';
import { UNIONS } from '../../data/demo';

const SEV_CLS = { high: 'bg-red-100 text-red-900', medium: 'bg-amber-100 text-amber-900' };

export default function VisitPlanner({ rows }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [k, setK] = useState(5);
  // The Rust/WebAssembly annealer (public/wasm/visit_anneal.wasm, same answer as the JavaScript one) once it loads.
  const [wasm, setWasm] = useState(visitWasmReady());
  useEffect(() => {
    if (wasm || typeof WebAssembly === 'undefined') return;
    let live = true;
    fetch(`${import.meta.env.BASE_URL}wasm/visit_anneal.wasm`).then((r) => (r.ok ? loadVisitWasm(r) : false)).then((ok) => { if (live && ok) setWasm(true); }).catch(() => {});
    return () => { live = false; };
  }, [wasm]);
  const plan = useMemo(() => planVisits(rows ?? [], { k, ...(wasm ? { annealer: annealFast } : {}) }), [rows, k, wasm]);
  const unionName = (id) => { const u = UNIONS.find((x) => x.id === id); return u ? L(u.full) : id; };
  const farmName = (r) => (r.name && typeof r.name === 'object' ? L(r.name) : r.name ?? r.id);
  const download = () => {
    const ex = exportQubo(plan.qubo, plan.ids);
    const blob = new Blob([JSON.stringify(ex, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agros-visits-qubo.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><Route size={19} className="text-primary-700" aria-hidden />{T('এই সপ্তাহে কোন খামারে যাবেন', 'Which farms to visit this week')}<Tags list={['RULE']} /></h2>
        <label className="flex items-center gap-2 text-[14px] font-semibold">{T('কতটি', 'How many')}
          <select value={k} onChange={(e) => setK(Number(e.target.value))} className="rounded-xl border border-line bg-white px-2 py-1.5">
            {[3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{num(n, lang)}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-2 text-[14px] leading-6 text-muted">{T(`ঝুঁকি যত বড় আর যত কাছে, খামার তত আগে; পরিকল্পনা নেই এমন খামারও দেখা দরকার। ${bnDigits(NEAR_KM)} কিমির মধ্যের খামার এক যাত্রায় হয়, তাই একসাথে বাছা হয়।`, `Bigger and sooner risks come first, and farms with no plan need a look too. Farms within ${NEAR_KM} km share one trip, so they are picked together.`)}</p>

      {!plan.picks.length ? <p className="mt-3 text-[14px]">{T('এখন যাওয়ার মতো ঝুঁকির খামার নেই।', 'No farm needs a visit right now.')}</p> : (
        <>
          <ol className="mt-3 space-y-2">
            {plan.picks.map(({ row, value }, i) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-line">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-800 text-[13px] font-bold text-white">{num(i + 1, lang)}</span>
                <span className="font-semibold">{farmName(row)}</span>
                <span className="text-[13px] text-muted">{unionName(row.union)}</span>
                {row.worst ? <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${SEV_CLS[row.worst] ?? ''}`}>{row.worst === 'high' ? T('বেশি ঝুঁকি', 'High risk') : T('মাঝারি ঝুঁকি', 'Medium risk')}</span>
                  : !row.checked && <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[12px] font-bold text-slate-800">{T('যাচাই হয়নি', 'Not checked')}</span>}
                {plan.shared.some((p) => p.includes(row.id)) && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[12px] font-bold text-sky-900">{T('একই যাত্রায়', 'Same trip')}</span>}
                <span className="ml-auto text-[12px] tabular text-muted">{T('গুরুত্ব', 'weight')} {num(value, lang, { dp: 1 })}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[14px]">{T(`পথ প্রায় ${num(plan.routeKm, lang, { dp: 1 })} কিমি (সোজা দূরত্ব), ${bnDigits(plan.considered)}টি খামারের মধ্যে থেকে বাছা।`, `Route about ${num(plan.routeKm, lang, { dp: 1 })} km in straight lines, picked from ${plan.considered} farms.`)}
            {plan.gain > 0.01 && T(` শুধু বেশি ঝুঁকির তালিকা থেকে নেওয়ার চেয়ে ভালো (${num(plan.gain, lang, { dp: 1 })} বেশি)।`, ` Better than just taking the riskiest ${plan.k} (+${num(plan.gain, 'en', { dp: 1 })}).`)}</p>
        </>
      )}

      <details className="mt-4 rounded-2xl bg-violet-50 p-4 ring-1 ring-violet-200">
        <summary className="flex cursor-pointer items-center gap-2 text-[14.5px] font-bold text-violet-950"><Atom size={17} aria-hidden />{T('কোয়ান্টাম-উপযোগী হিসাব: কীভাবে বাছা হলো', 'Quantum-ready: how this was picked')}</summary>
        <div className="mt-2 space-y-2 text-[13.5px] leading-6 text-violet-950">
          <p>{T('বাছাইটা একটি QUBO সমস্যা হিসেবে লেখা: প্রতিটি খামার যাবো/যাবো না (০ বা ১), ঝুঁকির মূল্য, কাছের খামারের বাড়তি সুবিধা, আর ঠিক এতগুলো খামারের শর্ত। কোয়ান্টাম অ্যানিলার এই রূপেই সমস্যা নেয়।', 'The choice is written as a QUBO: each farm is visit or not (0 or 1), with its risk value, a bonus for nearby pairs and a rule for exactly this many. Quantum annealers take problems in this form.')}</p>
          <p>{T('এখানে কোনো কোয়ান্টাম কম্পিউটার ব্যবহার হয়নি। ফোনেই সিমুলেটেড অ্যানিলিং দিয়ে সমাধান হয়; পরীক্ষায় ১২টি খামারের ৩০টি এলোমেলো সপ্তাহে এটি নিখুঁত উত্তরের সাথে মিলেছে।', 'No quantum computer is used. It is solved on the phone by simulated annealing; in the tests it matched the exact answer on 30 random 12-farm weeks.')}</p>
          {plan.qubo && <button type="button" onClick={download} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-3 font-semibold ring-1 ring-violet-300 hover:bg-violet-100"><Download size={16} />{T('QUBO ফাইল নামান (বাইরের সমাধানকারীর জন্য)', 'Download the QUBO (for an outside solver)')}</button>}
        </div>
      </details>
    </Card>
  );
}
