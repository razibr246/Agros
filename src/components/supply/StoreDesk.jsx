// The cold store (himagar) owner's desk: register the store, give the papers, and keep the stock true every day:
// a farmer walks in and the crop is weighed (sealed receipt), crop goes out, or "nothing changed today". The upazila
// office reads the same records on /officer/himagar. Rules: engine/himagar.js (on engine/coldStore.js).
import { useMemo, useState } from 'react';
import { Snowflake, Scale, PackageMinus, CalendarCheck, ReceiptText, Users, Warehouse, BadgeCheck, AlertTriangle, Hash, Landmark } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Button, Input, Select, Tags, StatCard, Note, ProgressBar, CountUp } from '../ui';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { STORE_CROPS, storeRow, stockByFarmer, NEARLY_FULL } from '../../engine/himagar';
import { receiptIntact } from '../../engine/coldStore';
import { canOperate } from '../../engine/verification';
import { UNIONS } from '../../data/demo';
import { UPAZILAS, UPAZILA_IDS } from '../../data/upazilas';
import { PaperForm } from './Papers';

const LICENCE = {
  valid: { tone: 'bg-emerald-50 text-emerald-800', bn: 'DAM লাইসেন্স চালু', en: 'DAM licence valid' },
  expiring: { tone: 'bg-amber-50 text-amber-900', bn: 'লাইসেন্সের মেয়াদ শীঘ্রই শেষ', en: 'Licence ends soon' },
  expired: { tone: 'bg-red-50 text-red-800', bn: 'লাইসেন্সের মেয়াদ শেষ', en: 'Licence expired' },
  missing: { tone: 'bg-red-50 text-red-800', bn: 'লাইসেন্স দেওয়া হয়নি', en: 'No licence given' },
  unknown: { tone: 'bg-black/[.04] text-muted', bn: 'মেয়াদ জানা নেই', en: 'End date unknown' },
};
export const CROP_COLOR = { potato: '#b7791f', seed_potato: '#d69e2e', paddy: '#2f855a', rice: '#68d391', maize: '#ecc94b', wheat: '#c05621', onion: '#b83280', garlic: '#9f7aea', lentil: '#dd6b20', mustard: '#d4c22a', carrot: '#ed8936', fruit: '#e53e3e' };

export function LicenceChip({ state }) {
  const { L } = useStore();
  const x = LICENCE[state] ?? LICENCE.unknown;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-bold ${x.tone}`}><BadgeCheck size={13} />{L(x)}</span>;
}

// Stock by crop as animated bars.
export function CropBars({ byCrop, total }) {
  const { L } = useStore();
  const f = useFmt();
  const rows = Object.entries(byCrop).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="text-[13.5px] text-muted">—</p>;
  return (
    <ul className="space-y-2">
      {rows.map(([c, kg]) => (
        <li key={c}>
          <div className="flex justify-between text-[13.5px]"><span className="font-semibold">{L(STORE_CROPS[c] ?? { bn: c, en: c })}</span><span className="tabular text-muted">{f.tonnes(kg)} · {f.pct(kg / Math.max(1, total))}</span></div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-black/[.05]"><div className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none" style={{ width: `${(kg / Math.max(1, total)) * 100}%`, background: CROP_COLOR[c] ?? '#2f855a' }} /></div>
        </li>
      ))}
    </ul>
  );
}

function RegisterStore({ me, onDone }) {
  const { T, L } = useStore();
  const sup = useSupply();
  const [x, setX] = useState({ name: '', upazila: me.upazila && UPAZILAS[me.upazila] ? me.upazila : 'godagari', union: '', capacityT: '', chambers: '2', rent: '4', licenceNo: '', licenceEnds: '' });
  const unions = UNIONS.filter((u) => u.upazila === x.upazila);
  const ok = x.name.trim().length >= 3 && Number(x.capacityT) > 0 && Number(x.rent) > 0 && (x.union || unions[0]);
  const save = () => {
    const u = unions.find((v) => v.id === x.union) ?? unions[0];
    sup.registerStore({
      accountId: me.id, name: { bn: x.name.trim(), en: x.name.trim() }, owner: { bn: me.name, en: me.name }, upazila: x.upazila, union: u.id,
      loc: [u.lat, u.lon], capacityKg: Number(x.capacityT) * 1000, chambers: Number(x.chambers) || 1, rentBdtPerKgSeason: Number(x.rent),
      licence: { no: x.licenceNo.trim() || null, expiresOn: x.licenceEnds || null },
    });
    onDone?.();
  };
  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 text-[18px] font-bold"><Warehouse size={20} className="text-sky-700" />{T('আপনার হিমাগার নিবন্ধন করুন', 'Register your cold store')}</h3>
      <p className="mt-1 text-[13.5px] text-muted">{T('অফিস কাগজ যাচাই করলে হিমাগারটি উপজেলা কৃষি অফিসারের তালিকায় উঠবে।', 'Once the office has checked the papers, the store appears on the upazila agriculture officer’s list.')}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-[13px] font-semibold">{T('হিমাগারের নাম', 'Store name')}<Input value={x.name} onChange={(e) => setX({ ...x, name: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('উপজেলা', 'Upazila')}<Select value={x.upazila} onChange={(e) => setX({ ...x, upazila: e.target.value, union: '' })}>{UPAZILA_IDS.map((id) => <option key={id} value={id}>{L(UPAZILAS[id].name)}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('ইউনিয়ন', 'Union')}<Select value={x.union} onChange={(e) => setX({ ...x, union: e.target.value })}>{unions.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('ধারণক্ষমতা (টন)', 'Capacity (tonnes)')}<Input type="number" min="1" value={x.capacityT} onChange={(e) => setX({ ...x, capacityT: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('চেম্বার', 'Chambers')}<Input type="number" min="1" value={x.chambers} onChange={(e) => setX({ ...x, chambers: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('ভাড়া (টাকা/কেজি/মৌসুম)', 'Rent (Tk/kg/season)')}<Input type="number" min="0.1" step="0.1" value={x.rent} onChange={(e) => setX({ ...x, rent: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('DAM লাইসেন্স নম্বর', 'DAM licence no.')}<Input value={x.licenceNo} onChange={(e) => setX({ ...x, licenceNo: e.target.value })} /></label>
        <label className="text-[13px] font-semibold">{T('লাইসেন্সের মেয়াদ শেষ', 'Licence ends')}<Input type="date" value={x.licenceEnds} onChange={(e) => setX({ ...x, licenceEnds: e.target.value })} /></label>
      </div>
      <div className="mt-4"><Button onClick={save} disabled={!ok}><Snowflake size={16} />{T('নিবন্ধন করুন', 'Register')}</Button></div>
    </Card>
  );
}

// section: 'all' (one long desk) or one feature page of the cold storage app: overview, stockin, lots, farmers, loans.
export default function StoreDesk({ sampleId, me, section = 'all' }) {
  const on = (k) => section === 'all' || section === k;
  const solo = section !== 'all';
  const { T, L, farmers } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const store = sampleId ? sup.st.stores[sampleId] : me ? sup.st.stores[`HS-own-${me.id}`] : null;
  const papers = me ? sup.st.papers[me.id]?.papers ?? {} : {};
  const [w, setW] = useState({ farmerId: '', name: '', crop: 'potato', kg: '', sacks: '' });
  const [out, setOut] = useState({});
  const now = new Date().toISOString();
  const row = useMemo(() => (store ? storeRow(store, now) : null), [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = useMemo(() => (store ? farmers.filter((x) => UNIONS.find((u) => u.id === x.union)?.upazila === store.upazila) : []), [store, farmers]);

  if (!store) {
    if (sampleId) return <Note tone="warn">{T('এই নমুনা হিমাগার পাওয়া যায়নি।', 'This sample store was not found.')}</Note>;
    return <div className="space-y-4"><RegisterStore me={me} /><PaperForm accountId={me.id} role="coldstore" papers={papers} /></div>;
  }
  const tag = store.sample ? 'DEMO' : 'OWN';
  const listed = store.sample || (me?.status === 'active' && canOperate('coldstore', papers).ok);
  const lots = (store.bookings ?? []).filter((b) => b.state === 'in').sort((a, b) => String(b.inAt).localeCompare(String(a.inAt)));
  const farmersIn = stockByFarmer(store);
  const loans = sup.loans.filter((l) => l.storeId === store.id);
  const add = () => {
    const fm = local.find((x) => x.id === w.farmerId);
    const by = fm ? L(fm.name) : w.name.trim();
    const r = sup.storeWalkIn(store.id, { by, farmerId: fm?.id ?? null, crop: w.crop, kg: Number(w.kg), sacks: w.sacks ? Number(w.sacks) : null });
    if (r.ok) setW({ ...w, kg: '', sacks: '', name: '' });
  };
  return (
    <div className="space-y-4">
      {store.sample && <Note tone="gold">{T('এটি নমুনা হিমাগার (DEMO): নাম, মালিক ও মজুত বানানো। এখানে যা বদলাবেন তা শুধু এই ব্রাউজারে থাকে।', 'This is a sample store (DEMO): its name, owner and stock are invented. What you change here stays in this browser only.')}</Note>}
      {!store.sample && !listed && <Note tone="gold">{T('হিমাগারটি এখনো অফিসারের তালিকায় নেই: অ্যাকাউন্ট চালু ও সব কাগজ যাচাই হলে উঠবে।', 'The store is not on the officer’s list yet: it appears once the account is active and every paper is checked.')}</Note>}
      {solo && section !== 'overview' && <p className="flex flex-wrap items-center gap-2 text-[14px] text-muted"><Snowflake size={16} className="text-sky-700" /><span className="font-bold text-ink">{L(store.name)}</span> · {f.pct(row.share)} {T('ভরা', 'full')} · {T('খালি', 'free')} {f.tonnes(row.freeKg)}</p>}
      {on('overview') && <>
      <Card className="overflow-hidden">
        <div className="relative bg-gradient-to-br from-sky-700 via-cyan-700 to-teal-600 p-5 text-white">
          <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-white/75">{T('হিমাগার', 'Cold store')} · {L(UPAZILAS[store.upazila]?.name ?? { bn: store.upazila, en: store.upazila })}</p>
              <h2 className="mt-0.5 text-[22px] font-bold leading-tight">{L(store.name)}</h2>
              <p className="text-[14px] text-white/85">{T('মালিক', 'Owner')}: {L(store.owner)} · {f.n(store.chambers)} {T('চেম্বার', 'chambers')} · {T('ভাড়া', 'rent')} ৳{f.n(store.rentBdtPerKgSeason, 1)}/{T('কেজি', 'kg')}</p>
            </div>
            <div className="flex flex-col items-end gap-1.5"><LicenceChip state={row.licenceState} />{store.licence?.no && <span className="text-[12px] text-white/80 tabular">{store.licence.no}{store.licence.expiresOn && ` · ${f.date(store.licence.expiresOn)}`}</span>}</div>
          </div>
          <div className="relative mt-4">
            <div className="flex justify-between text-[13px] font-semibold"><span>{T('ভরা', 'Full')} {f.pct(row.share)}</span><span className="tabular">{f.tonnes(row.usedKg)} / {f.tonnes(store.capacityKg)}</span></div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/20"><div className={`h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none ${row.share >= NEARLY_FULL ? 'bg-amber-300' : 'bg-white'}`} style={{ width: `${Math.min(100, row.share * 100)}%` }} /></div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className={`flex items-center gap-1.5 text-[14px] font-semibold ${row.stale.stale ? 'text-amber-800' : 'text-emerald-800'}`}>{row.stale.stale ? <AlertTriangle size={16} /> : <CalendarCheck size={16} />}{T('শেষ হালনাগাদ', 'Last update')}: {f.ago(store.updatedAt)}{row.stale.stale && T(' — আজকের মজুত নিশ্চিত করুন', ' — confirm today’s stock')}</p>
          <Button variant={row.stale.stale ? 'primary' : 'secondary'} onClick={() => sup.storeConfirm(store.id)}><CalendarCheck size={16} />{T('আজ মজুত যেমন আছে তেমনই', 'Stock is as recorded today')}</Button>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Warehouse} label={T('ধারণক্ষমতা', 'Capacity')} value={f.tonnes(store.capacityKg)} tag={tag} />
        <StatCard icon={Snowflake} tone="blue" label={T('ভেতরে আছে', 'In store')} value={<CountUp value={Math.round(row.usedKg / 1000)} />} note={T('টন', 'tonnes')} tag={tag} />
        <StatCard icon={Scale} tone="amber" label={T('খালি জায়গা', 'Free space')} value={f.tonnes(row.freeKg)} tag="RULE" />
        <StatCard icon={Users} tone="violet" label={T('কৃষক', 'Farmers')} value={f.n(farmersIn.length)} note={`${f.n(lots.length)} ${T('লট', 'lots')}`} tag={tag} />
      </div>
      </>}

      <div className={solo ? 'grid gap-4' : 'grid gap-4 lg:grid-cols-5'}>
        {(on('overview') || on('farmers')) && <Card className={solo ? 'p-5' : 'p-5 lg:col-span-2'}>
          {on('overview') && <><div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{T('ফসল অনুযায়ী মজুত', 'Stock by crop')}</h3><Tags list={[tag]} /></div>
          <div className="mt-3"><CropBars byCrop={row.byCrop} total={row.usedKg} /></div></>}
          {on('farmers') && <><h3 className={`${section === 'all' ? 'mt-5' : ''} flex items-center justify-between text-[16px] font-bold`}>{T('কৃষক অনুযায়ী', 'By farmer')}{solo && <Tags list={[tag]} />}</h3>
          <ul className={`mt-2 space-y-1.5 pr-1 ${solo ? '' : 'max-h-64 overflow-y-auto'}`}>
            {farmersIn.map((x) => <li key={x.farmerId ?? x.by} className="flex justify-between gap-2 rounded-lg bg-black/[.025] px-2.5 py-1.5 text-[13.5px]"><span className="truncate font-semibold">{x.by}</span><span className="shrink-0 tabular text-muted">{f.tonnes(x.kg)} · {Object.keys(x.crops).map((c) => L(STORE_CROPS[c] ?? { bn: c, en: c })).join(', ')}</span></li>)}
          </ul></>}
        </Card>}
        {on('stockin') && <Card className={solo ? 'p-5' : 'p-5 lg:col-span-3'}>
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Scale size={18} className="text-primary-700" />{T('ফসল এল: গেটে ওজন', 'Crop in: weighed at the gate')}</h3><Tags list={['OWN', 'RULE']} /></div>
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            <label className="text-[13px] font-semibold">{T('কৃষক', 'Farmer')}<Select value={w.farmerId} onChange={(e) => setW({ ...w, farmerId: e.target.value })}><option value="">{T('— তালিকার বাইরে (নাম লিখুন) —', '— Not on the list (type the name) —')}</option>{local.map((x) => <option key={x.id} value={x.id}>{L(x.name)}</option>)}</Select></label>
            {!w.farmerId && <label className="text-[13px] font-semibold">{T('কৃষকের নাম', 'Farmer’s name')}<Input value={w.name} onChange={(e) => setW({ ...w, name: e.target.value })} /></label>}
            <label className="text-[13px] font-semibold">{T('ফসল', 'Crop')}<Select value={w.crop} onChange={(e) => setW({ ...w, crop: e.target.value })}>{Object.entries(STORE_CROPS).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</Select></label>
            <label className="text-[13px] font-semibold">{T('গেটের ওজন (কেজি)', 'Gate weight (kg)')}<Input type="number" min="1" value={w.kg} onChange={(e) => setW({ ...w, kg: e.target.value })} /></label>
            <label className="text-[13px] font-semibold">{T('বস্তা', 'Sacks')}<Input type="number" min="0" value={w.sacks} onChange={(e) => setW({ ...w, sacks: e.target.value })} /></label>
          </div>
          {Number(w.kg) > 0 && <p className="mt-2 text-[13px] text-muted">{T('ভাড়া হবে', 'Rent will be')} ৳{f.n(Math.round(Number(w.kg) * store.rentBdtPerKgSeason))} · {T('খালি থাকবে', 'free after')} {f.tonnes(Math.max(0, row.freeKg - Number(w.kg)))}</p>}
          <div className="mt-3"><Button onClick={add} disabled={!(Number(w.kg) > 0) || (!w.farmerId && w.name.trim().length < 2)}><ReceiptText size={16} />{T('রসিদ দিন', 'Issue receipt')}</Button></div>
          {sup.error && <p className="mt-2 text-[13px] text-red-700">{sup.error}</p>}
        </Card>}
      </div>

      {on('lots') && <Card className="p-5">
        <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><ReceiptText size={18} className="text-primary-700" />{T('ভেতরের লট ও রসিদ', 'Lots in store and receipts')}</h3><Tags list={[tag, 'RULE']} /></div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-[13.5px]">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2">{T('রসিদ', 'Receipt')}</th><th>{T('কৃষক', 'Farmer')}</th><th>{T('ফসল', 'Crop')}</th><th className="text-right">{T('ওজন', 'Weight')}</th><th className="text-right">{T('ভাড়া', 'Rent')}</th><th>{T('হ্যাশ', 'Hash')}</th><th className="text-right">{T('বের করুন (কেজি)', 'Take out (kg)')}</th></tr></thead>
            <tbody className="divide-y divide-border/60">
              {lots.slice(0, 40).map((b) => (
                <tr key={b.id} className="align-middle">
                  <td className="py-2 font-mono text-[12px]">{b.receipt?.no}<span className="block text-[11.5px] text-muted">{f.date(b.inAt)}</span></td>
                  <td className="font-semibold">{b.by}</td>
                  <td>{L(STORE_CROPS[b.crop] ?? { bn: b.crop, en: b.crop })}</td>
                  <td className="text-right tabular">{f.tonnes(b.kg)}</td>
                  <td className="text-right tabular">৳{f.n(b.receipt?.rentBdt ?? 0)}</td>
                  <td><span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] ${receiptIntact(b.receipt) ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}><Hash size={11} />{b.receipt?.hash?.slice(0, 8)}</span></td>
                  <td className="text-right"><span className="inline-flex items-center gap-1.5"><Input className="!h-8 !w-24 text-[13px]" type="number" min="1" max={b.kg} placeholder={f.n(b.kg)} value={out[b.id] ?? ''} onChange={(e) => setOut({ ...out, [b.id]: e.target.value })} /><Button variant="secondary" className="!h-8 !px-2.5 text-[12.5px]" onClick={() => { const r = sup.storeTakeOut(store.id, b.id, Number(out[b.id] || b.kg)); if (r.ok) setOut({ ...out, [b.id]: '' }); }}><PackageMinus size={14} />{T('বের', 'Out')}</Button></span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {lots.length > 40 && <p className="mt-2 text-[12.5px] text-muted">{T(`আরও ${f.n(lots.length - 40)}টি লট`, `${f.n(lots.length - 40)} more lots`)}</p>}
        </div>
      </Card>}

      {section === 'loans' && !loans.length && <Card className="p-6 text-center text-[14px] text-muted">{T('এই হিমাগারের রসিদে কোনো ঋণ নেই।', 'No loans on this store’s receipts.')}</Card>}
      {on('loans') && loans.length > 0 && (
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Landmark size={18} className="text-emerald-700" />{T('এই হিমাগারের রসিদে ঋণ', 'Loans on this store’s receipts')}</h3><Tags list={[tag]} /></div>
          <ul className="mt-2 space-y-1.5">{loans.map((l) => <li key={l.id} className="flex flex-wrap justify-between gap-2 rounded-lg bg-black/[.025] px-3 py-2 text-[13.5px]"><span className="font-semibold">{l.farmer?.name} · {l.receiptNo}</span><span className="tabular">৳{f.n(l.amountBdt)} · {l.state}</span></li>)}</ul>
          <p className="mt-2 text-[12.5px] text-muted">{T('ঋণ চলাকালীন লটটি বের করার আগে ব্যাংকের সাথে কথা বলুন।', 'While a loan runs, talk to the bank before letting that lot out.')}</p>
        </Card>
      )}

      {section === 'all' && me && !store.sample && <PaperForm accountId={me.id} role="coldstore" papers={papers} />}
    </div>
  );
}
