// The fertiliser aisle of Krishi Dokan: the government prices, how much this farmer's land takes by the BARC guide with
// one tap into the cart, and what to check when buying. Rules and sums: engine/fertiliser.js.
import { useState } from 'react';
import { Calculator, PhoneCall, ShoppingCart } from 'lucide-react';
import { useStore } from '../../store';
import { bnDigits, num } from '../../engine/dates';
import { priceCheckAge } from '../../engine/fertPriceWatch';
import { isoToday } from '../../engine/krishiDokan';
import { FERTILISERS, FERT_SOURCES, FERT_CHECKED, BAG_KG } from '../../data/support/fertilisers';
import { DOSE_CROPS, fertNeed, planPurchase } from '../../engine/fertiliser';
import { Button, Card, Input, Select, Tags } from '../ui';
import FertSack from './FertSack';

export default function FertiliserAisle({ listings, areaDec, crop, onAddMany }) {
  const { s, T, L } = useStore(), lang = s.lang, n = (v, dp) => num(v, lang, { dp });
  const [pick, setPick] = useState(DOSE_CROPS.some((c) => c.id === crop) ? crop : 'boro');
  const [area, setArea] = useState(String(Math.round(areaDec || 33)));
  const [useDap, setUseDap] = useState(true);
  const age = priceCheckAge(FERT_CHECKED, isoToday()), day = FERT_CHECKED.split('-').reverse().join('-');
  const need = fertNeed({ crop: pick, areaDec: Number(area), useDap });
  const plan = planPurchase(listings, need?.rows ?? []);
  const ready = plan.filter((r) => r.from);
  return (
    <div className="space-y-4">
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[19px] font-bold">{T('সরকারের বাঁধা দাম', 'Prices fixed by the government')}</h2><Tags list={['RECORD']} />
        </div>
        <ul className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FERTILISERS.filter((f) => f.price).map((f) => (
            <li key={f.id} className="flex items-center gap-2.5 rounded-2xl bg-canvas p-3">
              <FertSack fert={f} size={38} />
              <div className="min-w-0"><p className="truncate text-[14.5px] font-bold">{L(f)}</p><p className="whitespace-nowrap text-[20px] font-extrabold leading-7 text-primary-800">৳{n(f.price)}<span className="text-[13px] font-semibold text-muted"> / {T('কেজি', 'kg')}</span></p><p className="text-[12.5px] text-muted">{T(`${n(BAG_KG)} কেজি ৳${n(f.price * BAG_KG)}`, `${BAG_KG} kg bag Tk ${n(f.price * BAG_KG)}`)}</p></div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] leading-6 text-muted">{T('এই চারটির বেশি দাম কোনো দোকান এখানে লিখতে পারে না। জিপসাম, দস্তা, বোরন ও মিশ্র সারের সরকারি দাম নেই, দোকান মিলিয়ে কিনুন। সূত্র: ', 'No shop here can ask more for these four. Gypsum, zinc, boron and mixed fertiliser have no government price, so compare shops. Source: ')}{[FERT_SOURCES.price, FERT_SOURCES.badc].map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noopener noreferrer" className="underline">{L(x)}</a></span>)}</p>
        <p className={`mt-1 text-[13px] font-semibold ${age.stale ? 'text-amber-800' : 'text-primary-800'}`}>{T(`সরকারি পাতা শেষ পড়া হয়েছে ${bnDigits(day)}`, `Official pages last read on ${day}`)}{age.stale && T('। কেনার আগে উপজেলা কৃষি অফিসে দাম জেনে নিন।', '. Check the price with the upazila agriculture office before you buy.')}</p>
      </Card>

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[19px] font-bold"><Calculator size={19} className="text-primary-700" />{T('আপনার জমিতে কত সার লাগবে', 'How much your land takes')}</h2><Tags list={['RECORD', 'RULE']} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="text-[13.5px] font-semibold">{T('ফসল', 'Crop')}<Select value={pick} onChange={(e) => setPick(e.target.value)}>{DOSE_CROPS.map((c) => <option key={c.id} value={c.id}>{L(c)}</option>)}</Select></label>
          <label className="text-[13.5px] font-semibold">{T('জমি (শতাংশ)', 'Land (decimals)')}<Input type="number" inputMode="decimal" min="1" max="5000" value={area} onChange={(e) => setArea(e.target.value)} /></label>
          <label className="text-[13.5px] font-semibold">{T('ফসফরাস কোনটায়', 'Phosphorus from')}<Select value={useDap ? 'dap' : 'tsp'} onChange={(e) => setUseDap(e.target.value === 'dap')}><option value="dap">{T('ডিএপি (ইউরিয়া কম লাগে)', 'DAP (needs less urea)')}</option><option value="tsp">{T('টিএসপি', 'TSP')}</option></Select></label>
        </div>
        {!need ? <p className="mt-3 text-[14px] text-muted">{T('জমির পরিমাণ লিখুন।', 'Write how much land.')}</p> : (
          <>
            <ul className="mt-4 divide-y divide-border">
              {plan.map((r) => (
                <li key={r.fert.id} className="flex items-center gap-3 py-2.5">
                  <FertSack fert={r.fert} size={34} />
                  <span className="min-w-0 flex-1 text-[15px] font-bold">{L(r.fert)}<span className="block text-[13px] font-normal text-muted">{r.from ? T(`${n(r.from.qty)} ${r.from.listing.unit === 'bag' ? 'বস্তা' : 'কেজি'} কিনবেন`, `buy ${r.from.qty} ${r.from.listing.unit === 'bag' ? 'bag(s)' : 'kg'}`) : T('এলাকার দোকানে এতটা নেই', 'not enough in shops near you')}</span></span>
                  <span className="text-right text-[15px] font-bold">{n(r.kg, r.kg < 10 ? 1 : 0)} {T('কেজি', 'kg')}<span className="block text-[13px] font-normal text-muted">{r.from ? `৳${n(r.from.qty * r.from.listing.price)}` : '–'}</span></span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[15px]">{T('মোট', 'Total')} <b className="text-[19px]">৳{n(ready.reduce((a, r) => a + r.from.qty * r.from.listing.price, 0))}</b></p>
              <Button disabled={!ready.length} onClick={() => onAddMany(ready.map((r) => r.from))}><ShoppingCart size={16} />{T('সব ঝুড়িতে দিন', 'Put it all in the cart')}</Button>
            </div>
            <p className="mt-3 text-[13px] leading-6 text-muted">{T(`পুরো মৌসুমের হিসাব, ${FERT_SOURCES.dose.bn} অনুযায়ী মাঝারি উর্বর জমির জন্য। এটা মাটি পরীক্ষা নয়; পরীক্ষা থাকলে সেই কাগজের পরিমাণই ধরুন। একবারে সব দেবেন না, কখন কতটা তা উপসহকারী কৃষি কর্মকর্তার কাছে জেনে নিন।`, `For the whole season on medium-fertility land, by the ${FERT_SOURCES.dose.en}. This is not a soil test; if you have one, follow its amounts. Do not apply it all at once: ask your sub-assistant agriculture officer when and how much.`)}</p>
          </>
        )}
      </Card>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-[14px] leading-6 text-amber-950">
        <PhoneCall size={19} className="mt-0.5 shrink-0" />
        <p>{T('কেনার সময় ক্যাশ মেমো নিন, আর বস্তায় কোম্পানির নাম, নিবন্ধন নম্বর ও মেয়াদ দেখুন। কেউ বেশি দাম চাইলে উপজেলা কৃষি অফিসে জানান, অথবা ৩০ দিনের মধ্যে ভোক্তা অধিকারের ১৬১২১ নম্বরে ফোন করুন। মেমোটাই প্রমাণ।', 'Take a cash memo, and check the maker’s name, registration number and expiry date on the bag. If anyone asks more, tell the upazila agriculture office, or call consumer rights on 16121 within 30 days. The memo is your proof.')} <a href={FERT_SOURCES.policy.url} target="_blank" rel="noopener noreferrer" className="underline">{T('সূত্র', 'Source')}</a></p>
      </div>
    </div>
  );
}
