// Harvest machine hire: the cost of cutting and threshing this field by hand, by reaper and thresher, and by combine
// (BRRI field trial, scaled to the field), and the farmer's own booking list. Agros has no register of machine owners,
// so a booking is the farmer's record of whom they asked, for which days and at what quoted rate (OWN), kept on this
// phone. Idea from AgriPulse AI's machine booking, rebuilt; rules in engine/machineHire.js.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Tractor, Plus, Phone } from 'lucide-react';
import { useStore } from '../../store';
import { PageHeader, Card, Tags, Note, Button } from '../../components/ui';
import { harvestCompare, quoteCheck, makeBooking, moveBooking } from '../../engine/machineHire';
import { SOURCES, RENT_2017, LABOUR_SAVING, MACHINES, BIGHA_DEC } from '../../data/support/machine_hire';
import { num, fmtDate, parseISO } from '../../engine/dates';
import { STORAGE_PREFIX } from '../../config/brand';
import MachineOwners from '../../components/fields/MachineOwners';

const KEY = (id) => `${STORAGE_PREFIX}:machines:${id}`;
const readList = (id) => { try { const j = JSON.parse(localStorage.getItem(KEY(id)) ?? '[]'); return Array.isArray(j) ? j : []; } catch { return []; } };
const STATUS = {
  asked: { bn: 'জিজ্ঞেস করা হয়েছে', en: 'Asked', cls: 'bg-amber-100 text-amber-900' },
  agreed: { bn: 'রাজি হয়েছেন', en: 'Agreed', cls: 'bg-primary-100 text-primary-900' },
  done: { bn: 'কাজ শেষ', en: 'Done', cls: 'bg-slate-100 text-slate-700' },
  cancelled: { bn: 'বাতিল', en: 'Cancelled', cls: 'bg-red-50 text-red-800' },
};
const ERR = {
  machine: { bn: 'যন্ত্র বাছুন', en: 'Pick a machine' }, area: { bn: 'জমির পরিমাণ লিখুন', en: 'Enter the area' },
  from: { bn: 'শুরুর তারিখ আজ বা পরে', en: 'Start date must be today or later' }, to: { bn: 'শেষের তারিখ শুরুর পরে', en: 'End date must not be before the start' },
  owner: { bn: 'মালিকের নাম লিখুন', en: 'Enter the owner’s name' }, phone: { bn: 'মোবাইল নম্বর ঠিক নয় (০১...)', en: 'Mobile number is not valid (01…)' },
  rate: { bn: 'দর ঠিক নয়', en: 'Rate is not valid' },
};

export default function Machines() {
  const { s, T, L, farmer, today, toast } = useStore();
  const lang = s.lang;
  const todayIso = new Date(today).toISOString().slice(0, 10);
  const [area, setArea] = useState(String(farmer.area_dec ?? 33));
  const rows = useMemo(() => harvestCompare(Number(area)), [area]);
  const [list, setList] = useState(() => readList(farmer.id));
  useEffect(() => { localStorage.setItem(KEY(farmer.id), JSON.stringify(list)); }, [list, farmer.id]);
  const [f, setF] = useState({ machine: 'combine', from: todayIso, to: todayIso, owner: '', phone: '', rate: '' });
  const res = makeBooking({ ...f, areaDec: Number(area), today: todayIso });
  const [tried, setTried] = useState(false);
  const qc = quoteCheck(f.machine, f.rate);
  const field = 'h-11 w-full rounded-xl border border-border bg-white px-3 text-[15px]';
  const d = (x) => fmtDate(parseISO(x), lang);

  const add = (e) => {
    e.preventDefault();
    setTried(true);
    if (!res.ok) return;
    setList((l) => [{ id: `M${Date.now().toString(36)}`, at: new Date().toISOString(), ...res.booking }, ...l]);
    setF({ ...f, owner: '', phone: '', rate: '' });
    setTried(false);
    toast?.(T('আপনার তালিকায় রাখা হলো', 'Saved to your list'));
  };
  const move = (id, st) => setList((l) => l.map((b) => (b.id === id ? moveBooking(b, st) ?? b : b)));

  return (
    <div className="space-y-6">
      <PageHeader eyebrow={T('ফসল কাটা ও মাড়াই', 'Cutting and threshing')} title={T('যন্ত্র ভাড়া', 'Hire a harvest machine')}
        sub={T('হাতে, রিপারে আর কম্বাইনে আপনার জমি কাটতে কত খরচ আর কত শ্রম, আর কোন যন্ত্রের মালিককে কবে বলেছেন তার হিসাব।', 'What cutting your field costs by hand, by reaper and by combine, and a list of which machine owner you asked, for which days.')} />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-[20px] font-bold"><Tractor size={20} className="text-primary-700" aria-hidden="true" />{T('কোন পদ্ধতিতে কত খরচ', 'What each way costs')}</h2>
          <Tags list={['RECORD']} />
        </div>
        <label className="mt-3 block max-w-xs text-[13px] font-semibold">{T('জমি (শতাংশ)', 'Field (decimal)')}
          <input inputMode="decimal" className={field} value={area} onChange={(e) => setArea(e.target.value.replace(/[^0-9.]/g, ''))} />
        </label>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {rows.map((r) => (
            <div key={r.id} className={`rounded-2xl p-4 ring-1 ${r.id === 'combine' ? 'bg-primary-50 ring-primary-200' : 'bg-canvas ring-border'}`}>
              <p className="text-[14.5px] font-bold">{L(r)}</p>
              <p className="mt-1 text-[24px] font-bold">৳{num(r.tk, lang)}</p>
              <p className="text-[13px] text-muted">{T(`প্রায় ${num(r.hours, 'bn')} শ্রম-ঘণ্টা`, `About ${r.hours} labour-hours`)}</p>
              {r.saveTk > 0 && <p className="mt-1 text-[13px] font-semibold text-primary-800">{T(`হাতের চেয়ে ${num(r.savePct, 'bn')}% কম`, `${r.savePct}% less than by hand`)}</p>}
            </div>
          ))}
        </div>
        <p className="mt-3 text-[12.5px] leading-5 text-muted">
          {T('ব্রি-র গাজীপুরের মাঠ পরীক্ষা (বোরো ২০১৬–১৮): কাটা, বহন, মাড়াই ও ঝাড়াইয়ের মোট খরচ, আপনার জমির মাপে। দাম এখন বেশি হতে পারে; এটা তুলনার জন্য, আজকের দর নয়।', 'BRRI field trial in Gazipur (Boro 2016–18): the whole cost of cutting, carrying, threshing and cleaning, scaled to your field. Prices may be higher now; this is for comparing, not today’s rate.')}{' '}
          <a className="underline" href={SOURCES.nath2022.url} target="_blank" rel="noreferrer">{T('উৎস', 'Source')}</a>.{' '}
          {T(`যেসব উপজেলায় বেশি কম্বাইন দেওয়া হয়েছে সেখানে শ্রমের খরচ হেক্টরে ৳${num(LABOUR_SAVING.tkHa, 'bn')} (${num(LABOUR_SAVING.pct, 'bn')}%) কমেছে।`, `Where many combines were allotted, labour costs fell by ৳${num(LABOUR_SAVING.tkHa, 'en')} a hectare (${LABOUR_SAVING.pct}%).`)}{' '}
          <a className="underline" href={SOURCES.ifpri2025.url} target="_blank" rel="noreferrer">IFPRI/CGIAR 2025</a>
        </p>
      </Card>

      <MachineOwners areaDec={Number(area)} />

      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[20px] font-bold">{T('এগ্রোসের বাইরের মালিক: নিজের হিসাব', 'An owner not on Agros: your own record')}</h2>
          <Tags list={['OWN']} />
        </div>
        <Note tone="info" className="mt-3">{T('মালিক এগ্রোসে না থাকলে: ভর্তুকির কম্বাইন ও রিপার কার কাছে আছে তা উপজেলা কৃষি অফিস জানে; ফোন করে দর জেনে এখানে লিখে রাখুন।', 'If the owner is not on Agros: the upazila agriculture office knows who holds the subsidised combines and reapers; call them, ask the rate, and note it here.')}{' '}
          <Link to="/farmer/help" className="font-semibold underline">{T('নিকটতম কৃষি অফিস', 'Nearest agriculture office')}</Link></Note>
        <form onSubmit={add} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-[13px] font-semibold">{T('যন্ত্র', 'Machine')}
            <select className={field} value={f.machine} onChange={(e) => setF({ ...f, machine: e.target.value })}>{MACHINES.map((m) => <option key={m.id} value={m.id}>{L(m)}</option>)}</select>
          </label>
          <label className="text-[13px] font-semibold">{T('কবে থেকে', 'From')}<input type="date" min={todayIso} className={field} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value, to: e.target.value > f.to ? e.target.value : f.to })} /></label>
          <label className="text-[13px] font-semibold">{T('কবে পর্যন্ত', 'To')}<input type="date" min={f.from} className={field} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
          <label className="text-[13px] font-semibold">{T('মালিকের নাম', 'Owner’s name')}<input className={field} maxLength={60} value={f.owner} onChange={(e) => setF({ ...f, owner: e.target.value })} /></label>
          <label className="text-[13px] font-semibold">{T('মোবাইল (ঐচ্ছিক)', 'Mobile (optional)')}<input inputMode="tel" className={field} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <label className="text-[13px] font-semibold">{T('দর (৳ প্রতি বিঘা, মালিক যা বললেন)', 'Rate (৳ a bigha, as quoted)')}<input inputMode="numeric" className={field} value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value.replace(/[^0-9]/g, '') })} /></label>
          <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-3">
            <Button type="submit"><Plus size={16} aria-hidden="true" />{T('তালিকায় রাখুন', 'Save to my list')}</Button>
            {res.ok && res.booking.total != null && <span className="text-[14px]">{T(`${num(Number(area) / BIGHA_DEC, 'bn', { dp: 1 })} বিঘা: মোট প্রায় ৳${num(res.booking.total, 'bn')}`, `${num(Number(area) / BIGHA_DEC, 'en', { dp: 1 })} bigha: about ৳${num(res.booking.total, 'en')} in all`)}</span>}
          </div>
        </form>
        {qc && <p className={`mt-2 text-[13.5px] ${qc.where === 'above' ? 'text-amber-800' : 'text-ink/80'}`}>{T(`২০১৭ সালের জরিপে কৃষকেরা বিঘায় ৳${num(qc.lo, 'bn')}–${num(qc.hi, 'bn')} দিতেন (${L(RENT_2017[f.machine])}); এই দর ${qc.where === 'above' ? 'তার চেয়ে বেশি, তবে দাম তখনের পর বেড়েছে' : qc.where === 'below' ? 'তার চেয়ে কম' : 'তার মধ্যেই'}।`, `In the 2017 survey farmers paid ৳${qc.lo}–${qc.hi} a bigha (${L(RENT_2017[f.machine])}); this quote is ${qc.where === 'above' ? 'above that, though prices have risen since' : qc.where === 'below' ? 'below that' : 'within it'}.`)} <a className="underline" href={SOURCES.islam2017.url} target="_blank" rel="noreferrer">{T('উৎস', 'Source')}</a></p>}
        {tried && !res.ok && <ul className="mt-2 text-[13.5px] text-red-700">{res.errors.map((k) => <li key={k}>{L(ERR[k])}</li>)}</ul>}

        {list.length > 0 && (
          <ul className="mt-5 divide-y divide-border rounded-2xl bg-canvas">
            {list.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-[14px]">
                <div>
                  <p className="font-bold">{L(MACHINES.find((m) => m.id === b.machine))} · {b.owner} <span className={`ml-1 rounded-full px-2 py-0.5 text-[12px] font-semibold ${STATUS[b.status].cls}`}>{L(STATUS[b.status])}</span></p>
                  <p className="text-muted">{d(b.from)}{b.to !== b.from ? ` – ${d(b.to)}` : ''} · {num(b.areaDec, lang)} {T('শতাংশ', 'decimal')}{b.total != null ? ` · ৳${num(b.total, lang)}` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {b.phone && <a href={`tel:${b.phone}`} className="inline-flex h-11 items-center gap-1 rounded-full px-3 font-semibold text-primary-700 ring-1 ring-primary-200"><Phone size={14} aria-hidden="true" />{T('ফোন', 'Call')}</a>}
                  {b.status === 'asked' && <Button variant="secondary" onClick={() => move(b.id, 'agreed')}>{T('রাজি হয়েছেন', 'Agreed')}</Button>}
                  {b.status === 'agreed' && <Button variant="secondary" onClick={() => move(b.id, 'done')}>{T('কাজ শেষ', 'Done')}</Button>}
                  {(b.status === 'asked' || b.status === 'agreed') && <Button variant="ghost" onClick={() => move(b.id, 'cancelled')}>{T('বাতিল', 'Cancel')}</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
