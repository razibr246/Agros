// What the field's rice straw holds: kg of N, P, K and S, and the urea, TSP and MoP carrying the same nutrients at the
// subsidised price. Burning keeps the P and K in the ash but loses most of the N and S. Idea from AgriPulse AI's
// NutrientLoop, rebuilt (engine/strawValue.js); the figures are the straw's content, not a dose for the next crop.
import { useState } from 'react';
import { Recycle } from 'lucide-react';
import { useStore } from '../../store';
import { Tags, Note } from '../ui';
import { strawValue } from '../../engine/strawValue';
import { SOURCE, FERT_PRICE_SRC } from '../../data/harvest/straw_nutrients';
import { num } from '../../engine/dates';

export default function StrawValue({ grainT }) {
  const { s, T, L } = useStore();
  const lang = s.lang;
  const [g, setG] = useState(grainT ? String(Math.round(grainT * 100) / 100) : '');
  const v = strawValue(Number(g));
  return (
    <section aria-labelledby="straw-h" className="rounded-[20px] bg-white/85 p-4 ring-1 ring-border sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="straw-h" className="flex items-center gap-2 text-[16.5px] font-bold"><Recycle size={18} className="text-primary-700" aria-hidden="true" />{T('খড়ে কত সার আছে', 'The fertiliser in your straw')}</h3>
        <Tags list={['RECORD', 'RULE']} />
      </div>
      <label className="mt-2 block max-w-xs text-[13px] font-semibold">{T('ধান পেয়েছেন/পাবেন (টন)', 'Paddy harvested (tonnes)')}
        <input inputMode="decimal" className="h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px]" value={g} onChange={(e) => setG(e.target.value.replace(/[^0-9.]/g, ''))} />
      </label>
      {v && (
        <>
          <p className="mt-3 text-[14.5px] leading-6">{T(`প্রায় ${num(v.strawT, 'bn', { dp: 1 })} টন খড়ে আছে নাইট্রোজেন ${num(v.kg.N, 'bn', { dp: 1 })} কেজি, ফসফরাস ${num(v.kg.P, 'bn', { dp: 1 })}, পটাশিয়াম ${num(v.kg.K, 'bn', { dp: 1 })} আর সালফার ${num(v.kg.S, 'bn', { dp: 1 })} কেজি।`, `About ${v.strawT} t of straw holds ${v.kg.N} kg nitrogen, ${v.kg.P} kg phosphorus, ${v.kg.K} kg potassium and ${v.kg.S} kg sulphur.`)}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-3">
            {v.fert.map((f) => (
              <li key={f.id} className="rounded-xl bg-canvas p-3 text-[14px]"><b>{L(f)}</b>: {T(`${num(f.kg, 'bn', { dp: 1 })} কেজির সমান`, `same as ${f.kg} kg`)}<br /><span className="text-muted">≈ ৳{num(f.tk, lang)}</span></li>
            ))}
          </ul>
          <Note tone="warn" className="mt-3">{T(`পোড়ালে নাইট্রোজেন আর সালফারের বেশিরভাগ বাতাসে চলে যায় (প্রায় ৳${num(v.burnLosesTk, 'bn')}-এর ইউরিয়ার সমান), ছাই উড়ে ছড়িয়েও যায়। খড় মাটিতে মিশিয়ে পচতে দিলে পটাশ ফেরে; তবে পুরোটা পরের ফসল এক মৌসুমে পায় না, তাই সারের মাত্রা কমানোর আগে কৃষি অফিসে জিজ্ঞেস করুন।`, `Burning sends most of the nitrogen and sulphur into the air (about ৳${num(v.burnLosesTk, 'en')} of urea), and the ash blows about. Ploughing the straw in and letting it rot returns the potash, but the next crop does not get all of it in one season, so ask the agriculture office before cutting a fertiliser dose.`)}</Note>
          <p className="mt-2 text-[12.5px] leading-5 text-muted">{T('খড়ের পরিমাণ ধানের সমান ধরা হয়েছে। পুষ্টির হার: ', 'Straw is taken as equal to the grain. Nutrient shares: ')}<a className="underline" href={SOURCE.url} target="_blank" rel="noreferrer">UC Davis / IRRI (Dobermann & Fairhurst 2000)</a>; {T('সারের দাম: সরকারি ভর্তুকির দাম', 'fertiliser price: the subsidised price')} (<a className="underline" href={FERT_PRICE_SRC} target="_blank" rel="noreferrer">TBS</a>).</p>
        </>
      )}
    </section>
  );
}
