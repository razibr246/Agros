// হিমাগার: the upazila agriculture officer's view of every cold store in the upazila (or one union): who owns it, its
// DAM licence, how full it is, what crop and how much, whose crop, which stores missed today's update, and where space
// or a crop runs short. Stores are the sample ones (DEMO) plus any registered store whose papers this office checked.
// Rules: engine/himagar.js; papers: engine/verification.js; the office's own estimates (demand, floors) wear OWN.
import { useMemo, useState } from 'react';
import { CircleMarker, Tooltip } from 'react-leaflet';
import { Snowflake, Warehouse, Gauge, CalendarX2, BadgeAlert, Users, MapPinned, AlertTriangle, Search, Sprout } from 'lucide-react';
import { useStore } from '../../store';
import { Card, PageHeader, StatCard, Select, Input, Tags, Note, CountUp } from '../../components/ui';
import MapFrame from '../../components/map/MapFrame';
import { useSupply } from '../../supply/SupplyProvider';
import { useFmt } from '../../supply/useFmt';
import { areaSummary, shortages, farmerHoldings, stockByFarmer, STORE_CROPS, NEARLY_FULL } from '../../engine/himagar';
import { canOperate } from '../../engine/verification';
import { UNIONS } from '../../data/demo';
import { LicenceChip, CropBars, CROP_COLOR } from '../../components/supply/StoreDesk';
import { PaperReview } from '../../components/supply/Papers';

const fillColor = (share) => (share >= NEARLY_FULL ? '#dc2626' : share >= 0.75 ? '#d97706' : '#0284c7');

export default function Himagar() {
  const { T, L, officerUpazila } = useStore();
  const sup = useSupply();
  const f = useFmt();
  const upz = officerUpazila.id;
  const [union, setUnion] = useState('');
  const [sel, setSel] = useState(null);
  const [q, setQ] = useState('');
  const now = new Date().toISOString();
  const unions = UNIONS.filter((u) => u.upazila === upz);
  const listed = useMemo(() => sup.stores.filter((s) => s.sample || canOperate('coldstore', sup.st.papers[s.accountId]?.papers ?? {}).ok), [sup.stores, sup.st.papers]);
  const waiting = sup.stores.filter((s) => !s.sample && s.upazila === upz && !listed.includes(s)).length;
  const sum = useMemo(() => areaSummary(listed, { upazila: upz, union: union || undefined }, now), [listed, upz, union]); // eslint-disable-line react-hooks/exhaustive-deps
  const short = useMemo(() => shortages(listed, { upazila: upz, demandKgByUnion: sup.st.demand[upz] ?? {}, minStockKg: sup.st.minStock[upz] ?? {} }, now), [listed, upz, sup.st.demand, sup.st.minStock]); // eslint-disable-line react-hooks/exhaustive-deps
  const holders = useMemo(() => farmerHoldings(listed, { upazila: upz, union: union || undefined }), [listed, upz, union]);
  const anySample = sum.rows.some((r) => r.sample);
  const tag = anySample ? 'DEMO' : 'OWN';
  const store = sum.rows.find((r) => r.id === sel) ?? null;
  const unionName = (id) => L(UNIONS.find((u) => u.id === id) ?? { bn: id, en: id });
  const shownHolders = holders.filter((h) => !q || h.by.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T(`${L(officerUpazila.name)} উপজেলা কৃষি অফিস`, `${L(officerUpazila.name)} upazila agriculture office`)} title={T('হিমাগার', 'Cold stores (himagar)')}
        subtitle={T('উপজেলার প্রতিটি হিমাগার: মালিক, লাইসেন্স, কোন ফসল কতটা, কোন কৃষকের কত, আর কোথায় ঘাটতি।', 'Every cold store in the upazila: owner, licence, which crop and how much, each farmer’s share, and where it runs short.')}
        tags={[tag, 'RULE']}
        action={<Select className="!w-56" value={union} onChange={(e) => { setUnion(e.target.value); setSel(null); }}><option value="">{T('সব ইউনিয়ন', 'All unions')}</option>{unions.map((u) => <option key={u.id} value={u.id}>{L(u)}</option>)}</Select>} />

      {anySample && <Note tone="gold">{T('নমুনা হিমাগার (DEMO): নাম, মালিক ও মজুত বানানো; কৃষকরা অ্যাপের নমুনা কৃষক। নিবন্ধিত হিমাগার তার কাগজ এই অফিস যাচাই করলে এখানে আসে।', 'Sample stores (DEMO): names, owners and stock are invented; the farmers are the app’s sample farmers. A registered store appears here once this office has checked its papers.')}{waiting > 0 && T(` ${f.n(waiting)}টি নিবন্ধিত হিমাগার কাগজ যাচাইয়ের অপেক্ষায়।`, ` ${f.n(waiting)} registered store(s) wait for their papers to be checked.`)}</Note>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={Warehouse} tone="blue" label={T('হিমাগার', 'Stores')} value={<CountUp value={sum.stores} />} note={T(`${f.n(sum.owners)} জন মালিক`, `${f.n(sum.owners)} owners`)} tag={tag} />
        <StatCard icon={Snowflake} label={T('ধারণক্ষমতা', 'Capacity')} value={f.tonnes(sum.capacityKg)} tag={tag} />
        <StatCard icon={Gauge} tone={sum.share >= NEARLY_FULL ? 'red' : 'amber'} label={T('ভরা', 'Full')} value={f.pct(sum.share)} note={T(`খালি ${f.tonnes(sum.freeKg)}`, `${f.tonnes(sum.freeKg)} free`)} tag="RULE" />
        <StatCard icon={Users} tone="violet" label={T('কৃষক', 'Farmers')} value={<CountUp value={sum.farmers} />} tag={tag} />
        <StatCard icon={CalendarX2} tone={sum.stale ? 'red' : 'green'} label={T('আজ হালনাগাদ হয়নি', 'Not updated today')} value={f.n(sum.stale)} note={T('২৪ ঘণ্টার বেশি', 'over 24 h')} tag="RULE" />
        <StatCard icon={BadgeAlert} tone={sum.licenceProblems ? 'red' : 'green'} label={T('লাইসেন্স সমস্যা', 'Licence problems')} value={f.n(sum.licenceProblems)} tag="RULE" />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="overflow-hidden xl:col-span-3">
          <div className="flex items-center justify-between p-4 pb-2"><h3 className="flex items-center gap-2 text-[16px] font-bold"><MapPinned size={18} className="text-sky-700" />{T('মানচিত্রে হিমাগার', 'Stores on the map')}</h3><span className="flex items-center gap-3 text-[12px] text-muted"><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-sky-600" />{T('জায়গা আছে', 'room')}</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" />৭৫%+</span><span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />৯০%+</span></span></div>
          <MapFrame center={officerUpazila.center} zoom={11} height={380} label={T('হিমাগার', 'Cold stores')}>
            {sum.rows.map((r) => (
              <CircleMarker key={r.id} center={r.loc} radius={7 + Math.sqrt(r.capacityKg / 1e6) * 4} eventHandlers={{ click: () => setSel(r.id) }}
                pathOptions={{ color: sel === r.id ? '#111827' : '#fff', weight: sel === r.id ? 3 : 2, fillColor: fillColor(r.share), fillOpacity: 0.9 }}>
                <Tooltip direction="top">{L(r.name)} · {f.pct(r.share)} · {f.tonnes(r.usedKg)}</Tooltip>
              </CircleMarker>
            ))}
          </MapFrame>
        </Card>
        <Card className="p-5 xl:col-span-2">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Sprout size={18} className="text-primary-700" />{T('এলাকার মোট মজুত', 'Stock in the area')}</h3><Tags list={[tag]} /></div>
          <p className="mt-0.5 text-[13px] text-muted">{union ? unionName(union) : T('সব ইউনিয়ন', 'All unions')} · {f.tonnes(sum.usedKg)}</p>
          <div className="mt-3"><CropBars byCrop={sum.byCrop} total={sum.usedKg} /></div>
          {!union && sum.byUnion.length > 0 && (
            <>
              <h4 className="mt-5 text-[14px] font-bold">{T('ইউনিয়ন অনুযায়ী', 'By union')}</h4>
              <ul className="mt-2 space-y-1.5">{sum.byUnion.map((u) => <li key={u.union}><button type="button" onClick={() => setUnion(u.union)} className="w-full rounded-lg px-2 py-1.5 text-left text-[13px] transition hover:bg-primary-50"><span className="flex justify-between"><span className="font-semibold">{unionName(u.union)}</span><span className="tabular text-muted">{f.n(u.stores)} · {f.tonnes(u.usedKg)} / {f.tonnes(u.capacityKg)}</span></span><span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full" style={{ width: `${(u.usedKg / Math.max(1, u.capacityKg)) * 100}%`, background: fillColor(u.usedKg / Math.max(1, u.capacityKg)) }} /></span></button></li>)}</ul>
            </>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between"><h3 className="text-[16px] font-bold">{T('হিমাগারের তালিকা', 'Store list')}</h3><Tags list={[tag, 'RULE']} /></div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] text-[13.5px]">
            <thead><tr className="text-left text-[12px] uppercase tracking-wide text-muted"><th className="py-2">{T('হিমাগার ও মালিক', 'Store and owner')}</th><th>{T('ইউনিয়ন', 'Union')}</th><th className="w-48">{T('ভরা', 'Full')}</th><th>{T('ফসল', 'Crops')}</th><th>{T('কৃষক', 'Farmers')}</th><th>{T('হালনাগাদ', 'Updated')}</th><th>{T('লাইসেন্স', 'Licence')}</th></tr></thead>
            <tbody className="divide-y divide-border/60">
              {sum.rows.slice().sort((a, b) => b.share - a.share).map((r) => (
                <tr key={r.id} onClick={() => setSel(r.id)} className={`cursor-pointer align-middle transition hover:bg-primary-50/50 ${sel === r.id ? 'bg-sky-50/70' : ''}`}>
                  <td className="py-2.5"><span className="block font-bold">{L(r.name)}</span><span className="text-[12.5px] text-muted">{L(r.owner)}</span></td>
                  <td>{unionName(r.union)}</td>
                  <td><span className="flex items-center gap-2"><span className="h-2 flex-1 overflow-hidden rounded-full bg-black/[.06]"><span className="block h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, r.share * 100)}%`, background: fillColor(r.share) }} /></span><span className="w-10 text-right tabular">{f.pct(r.share)}</span></span><span className="text-[11.5px] text-muted tabular">{f.tonnes(r.usedKg)} / {f.tonnes(r.capacityKg)}</span></td>
                  <td><span className="flex flex-wrap gap-1">{Object.entries(r.byCrop).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => <span key={c} className="rounded-full px-1.5 py-0.5 text-[11.5px] font-semibold text-white" style={{ background: CROP_COLOR[c] ?? '#2f855a' }}>{L(STORE_CROPS[c] ?? { bn: c, en: c })}</span>)}</span></td>
                  <td className="tabular">{f.n(r.farmers)}</td>
                  <td className={r.stale.stale ? 'font-semibold text-red-700' : 'text-muted'}>{f.ago(r.updatedAt)}</td>
                  <td><LicenceChip state={r.licenceState} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {store && (
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-r from-sky-700 to-cyan-600 p-4 text-white">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-[19px] font-bold">{L(store.name)}</h3><p className="text-[13.5px] text-white/85">{T('মালিক', 'Owner')}: {L(store.owner)} · {unionName(store.union)} · {f.n(store.chambers)} {T('চেম্বার', 'chambers')}</p></div><div className="text-right"><LicenceChip state={store.licenceState} /><p className="mt-1 font-mono text-[12px] text-white/80">{store.licence?.no}{store.licence?.expiresOn && ` · ${f.date(store.licence.expiresOn)}`}</p></div></div>
          </div>
          <div className="grid gap-5 p-5 lg:grid-cols-2">
            <div><h4 className="text-[14px] font-bold">{T('ফসল অনুযায়ী', 'By crop')}</h4><div className="mt-2"><CropBars byCrop={store.byCrop} total={store.usedKg} /></div></div>
            <div><h4 className="text-[14px] font-bold">{T('কৃষক অনুযায়ী', 'By farmer')}</h4><ul className="mt-2 max-h-60 space-y-1 overflow-y-auto pr-1">{stockByFarmer(store).map((x) => <li key={x.farmerId ?? x.by} className="flex justify-between gap-2 rounded-lg bg-black/[.025] px-2.5 py-1.5 text-[13px]"><span className="truncate font-semibold">{x.by}</span><span className="shrink-0 tabular text-muted">{f.tonnes(x.kg)} · {f.n(x.lots)} {T('লট', 'lots')}</span></li>)}</ul></div>
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><AlertTriangle size={18} className="text-red-600" />{T('ঘাটতি', 'Shortages')}</h3><Tags list={['RULE', 'OWN']} /></div>
          {!short.any ? <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-[14px] text-emerald-900">{T('আপনার দেওয়া হিসাবে এখন কোনো ঘাটতি নেই।', 'No shortage against the figures you set.')}</p> : (
            <ul className="mt-3 space-y-2 text-[13.5px]">
              {short.space.map((x) => <li key={x.union} className="rounded-lg bg-red-50 px-3 py-2 text-red-900">{T(`${unionName(x.union)}: আরও ${f.tonnes(x.needKg)} আসবে, খালি ${f.tonnes(x.freeKg)} — জায়গা কম ${f.tonnes(x.shortKg)}`, `${unionName(x.union)}: ${f.tonnes(x.needKg)} still to come, ${f.tonnes(x.freeKg)} free — short of space by ${f.tonnes(x.shortKg)}`)}</li>)}
              {short.stock.map((x) => <li key={x.crop} className="rounded-lg bg-amber-50 px-3 py-2 text-amber-950">{T(`${L(STORE_CROPS[x.crop])}: মজুত ${f.tonnes(x.haveKg)}, আপনার সীমা ${f.tonnes(x.floorKg)} — কম ${f.tonnes(x.shortKg)}`, `${L(STORE_CROPS[x.crop])}: ${f.tonnes(x.haveKg)} in store, your floor ${f.tonnes(x.floorKg)} — short by ${f.tonnes(x.shortKg)}`)}</li>)}
              {short.full.map((x) => <li key={x.id} className="rounded-lg bg-orange-50 px-3 py-2 text-orange-950">{T(`${L(x.name)} প্রায় ভরা (${f.pct(x.share)}), খালি ${f.tonnes(x.freeKg)}`, `${L(x.name)} nearly full (${f.pct(x.share)}), ${f.tonnes(x.freeKg)} free`)}</li>)}
            </ul>
          )}
          <h4 className="mt-5 text-[14px] font-bold">{T('আর কত ফসল আসবে (আপনার হিসাব, টন)', 'Crop still to come in (your estimate, tonnes)')}</h4>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{unions.map((u) => <label key={u.id} className="text-[12.5px] font-semibold">{L(u)}<Input type="number" min="0" className="!h-9" value={sup.st.demand[upz]?.[u.id] ? sup.st.demand[upz][u.id] / 1000 : ''} onChange={(e) => sup.setDemand(upz, u.id, Number(e.target.value) * 1000)} /></label>)}</div>
          <h4 className="mt-4 text-[14px] font-bold">{T('ন্যূনতম মজুত (টন)', 'Lowest stock you want (tonnes)')}</h4>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{['potato', 'seed_potato', 'paddy', 'maize', 'wheat', 'onion'].map((c) => <label key={c} className="text-[12.5px] font-semibold">{L(STORE_CROPS[c])}<Input type="number" min="0" className="!h-9" value={sup.st.minStock[upz]?.[c] ? sup.st.minStock[upz][c] / 1000 : ''} onChange={(e) => sup.setMinStock(upz, c, Number(e.target.value) * 1000)} /></label>)}</div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between"><h3 className="flex items-center gap-2 text-[16px] font-bold"><Users size={18} className="text-violet-700" />{T('কোন কৃষকের কত', 'Each farmer’s crop in store')}</h3><Tags list={[tag]} /></div>
          <label className="relative mt-3 block"><Search size={15} className="absolute left-3 top-3.5 text-muted" /><Input className="!pl-9" placeholder={T('কৃষকের নাম', 'Farmer’s name')} value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <ul className="mt-3 max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
            {shownHolders.slice(0, 80).map((h) => (
              <li key={h.farmerId ?? h.by} className="rounded-lg bg-black/[.025] px-3 py-2 text-[13px]">
                <div className="flex justify-between gap-2"><span className="truncate font-bold">{h.by}</span><span className="shrink-0 tabular">{f.tonnes(h.kg)}</span></div>
                <div className="mt-0.5 text-[12px] text-muted">{Object.entries(h.crops).map(([c, kg]) => `${L(STORE_CROPS[c] ?? { bn: c, en: c })} ${f.tonnes(kg)}`).join(' · ')} — {h.stores.map((s) => L(s.name)).join(', ')}</div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <PaperReview officerId={`UAO-${upz}`} upazilaName={L(officerUpazila.name)} />
    </div>
  );
}
