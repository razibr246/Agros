// Your impact (redesign step 4): water and pump cost saved by the two-week plan (model estimate), the methane AWD would
// avoid this Boro season with the nitrous-oxide trade-off (projection), hazards the app warned of ahead (measured from
// its own log on this phone) and the jobs the farmer marked done (farmer-reported). Numbers from engine/farmerHome.js.
import { useMemo } from 'react';
import { Droplets, Wind, BellRing, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../store';
import { Card, Note, PageHeader, Tags } from '../../components/ui';
import { impactSummary, warnedAhead, HAZARD_NAMES, PUMP_TK_PER_HA_MM } from '../../engine/farmerHome';
import { bnDigits, num, iso, parseISO, fmtDate } from '../../engine/dates';
import CitedPassages from '../../components/farmer/CitedPassages';

const KIND = {
  model: ['bg-sky-100 text-sky-900', 'মডেলের হিসাব', 'Model estimate'],
  projection: ['bg-violet-100 text-violet-900', 'অনুমান (প্রক্ষেপণ)', 'Projection'],
  measured: ['bg-emerald-100 text-emerald-900', 'মাপা: অ্যাপের নিজের লগ', 'Measured: the app’s own log'],
  farmer: ['bg-amber-100 text-amber-900', 'কৃষকের জানানো', 'Farmer-reported'],
};

function Block({ icon: Icon, title, kind, tags, children }) {
  const { T } = useStore();
  const [cls, bn, en] = KIND[kind];
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary-100 text-primary-800"><Icon size={19} aria-hidden /></span>
        <h2 className="text-[18px] font-bold">{title}</h2>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-0.5 text-[12px] font-bold ${cls}`}>{T(bn, en)}</span>{tags && <Tags list={tags} />}</div>
      <div className="mt-3 space-y-2 text-[14.5px] leading-6">{children}</div>
    </Card>
  );
}
const Big = ({ children }) => <div className="font-display text-[26px] font-bold leading-tight tabular text-ink">{children}</div>;

export default function Impact() {
  const { s, T, L, farmer, chosen, plan, hazards, today } = useStore();
  const lang = s.lang;
  const todayISO = iso(today);
  const warned = useMemo(() => warnedAhead(s.hazardLog, { farmerId: farmer.id, todayISO }), [s.hazardLog, farmer.id, todayISO]);
  const r = useMemo(() => impactSummary({ plan, areaDec: farmer.area_dec, crop: chosen.crop, awd: hazards?.awd, actions: s.actionLog, warned, farmerId: farmer.id }), [plan, farmer.area_dec, chosen.crop, hazards, s.actionLog, warned, farmer.id]);
  const n = (v, dp = 0) => num(v, lang, { dp });
  const w = r.water, m = r.methane;

  return (
    <div className="space-y-5">
      <PageHeader eyebrow={T('আপনার জমি', 'Your field')} title={T('আপনার প্রভাব', 'Your impact')}
        subtitle={T('প্রতিটি সংখ্যার পাশে লেখা আছে সেটি কোথা থেকে: মডেলের হিসাব, অনুমান, অ্যাপের নিজের মাপা লগ, নাকি আপনার জানানো।', 'Every number says where it comes from: a model estimate, a projection, the app’s own measured log, or what you reported.')} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Block icon={Droplets} title={T('পানি আর পাম্পের খরচ', 'Water and pump cost')} kind="model" tags={['RULE']}>
          {!w ? <p className="text-muted">{T('আজ সেচের পরিকল্পনা নেই (পূর্বাভাস বা জমির পানির হিসাব পাওয়া যায়নি, বা ফসল এখন মাঠে নেই)।', 'No watering plan today (no forecast or soil water balance, or the crop is not in the field now).')}</p>
            : w.saves ? <>
              <Big>{T(`${n(w.savedM3)} ঘনমিটার`, `${n(w.savedM3)} m³`)}</Big>
              <p>{T(`আগামী ${bnDigits(w.days)} দিনে পরিকল্পনা মেনে সেচ দিলে, প্রতি ৭ দিনে সেচের চেয়ে প্রায় ${n(w.savedMm)} মিমি কম পানি তুলতে হবে।`, `Over the next ${w.days} days, following the plan pumps about ${n(w.savedMm)} mm less than watering every 7 days.`)}
                {w.pumpTk != null && T(` পাম্পের খরচ প্রায় ${n(w.pumpTk)} টাকা কম।`, ` About Tk ${n(w.pumpTk)} less pump cost.`)}</p>
              {w.stressDaysFewer > 0 && <p className="text-muted">{T(`ফসলের পানির টানের দিনও ${n(w.stressDaysFewer, 1)}টি কম।`, `And ${n(w.stressDaysFewer, 1)} fewer days of crop water stress.`)}</p>}
            </> : <p>{T('এই দুই সপ্তাহে পরিকল্পনা নিয়মিত সেচের চেয়ে কম পানি বাঁচায় না; বরং ফসলকে টান থেকে বাঁচাতে সময়মতো সেচ দেয়।', 'This fortnight the plan does not pump less than a fixed schedule; it times the water to keep the crop out of stress.')}
              {w.stressDaysFewer > 0 && T(` পানির টানের দিন ${n(w.stressDaysFewer, 1)}টি কম।`, ` ${n(w.stressDaysFewer, 1)} fewer stress days.`)}</p>}
          <p className="text-[12.5px] text-muted">{T(`১ মিমি পানি ১ হেক্টরে ১০ ঘনমিটার। পাম্পের খরচ ধরা হয়েছে হেক্টরে মিমি প্রতি প্রায় ${bnDigits(PUMP_TK_PER_HA_MM)} টাকা (অগভীর নলকূপ, অনুমান; docs/THRESHOLDS.md)। প্রতিদিনের পূর্বাভাসে হিসাব বদলায়।`, `1 mm over 1 ha is 10 m³. Pump cost taken as about Tk ${PUMP_TK_PER_HA_MM} per hectare per mm (shallow tube well, an assumption; docs/THRESHOLDS.md). It changes with each day's forecast.`)}</p>
        </Block>

        <Block icon={Wind} title={T('ধানক্ষেতের মিথেন', 'Paddy methane')} kind="projection" tags={['RULE', 'RECORD']}>
          {!m.applies ? <p className="text-muted">{m.reason ? L(m.reason) : T('এই জমিতে এডব্লিউডি চলে না।', 'AWD does not suit this field.')}</p> : <>
            <Big>{T(`${n(m.kg[0])}–${n(m.kg[1])} কেজি মিথেন`, `${n(m.kg[0])}–${n(m.kg[1])} kg methane`)}</Big>
            <p>{T(`এই বোরো মৌসুমে (${bnDigits(m.days)} দিন) সারাক্ষণ পানি রাখার বদলে এডব্লিউডি করলে যতটা কম হতে পারে, নাইট্রাস অক্সাইড বাড়ার অংশ বাদ দিয়ে; প্রায় ${n(m.tCO2e[0], 2)}–${n(m.tCO2e[1], 2)} টন CO₂-সমতুল্য।`, `What AWD could avoid this Boro season (${m.days} days) against keeping the field flooded, after the nitrous oxide it adds; about ${n(m.tCO2e[0], 2)}–${n(m.tCO2e[1], 2)} t CO₂e.`)}</p>
            <p className="text-[12.5px] text-muted">{T(`সারাক্ষণ পানিতে প্রায় ${n(m.floodedKg)} কেজি (IPCC ২০১৯, দক্ষিণ এশিয়া, হেক্টরে দিনে ০.৮৫ কেজি; খড় মেশানো ধরা হয়নি)। এডব্লিউডি কমায় ৪৫% (IPCC ২০১৯) থেকে ৪৮% (২০০৬ পদ্ধতি); তার ১৫–২০% ফিরে আসে নাইট্রাস অক্সাইডে। মাপা নয়, অনুমান।`, `Flooded, about ${n(m.floodedKg)} kg (IPCC 2019, South Asia, 0.85 kg per ha a day; no straw ploughed in). AWD cuts 45% (IPCC 2019) to 48% (2006 method); 15–20% of that comes back as nitrous oxide. An estimate, not a measurement.`)}</p>
            <CitedPassages ids={m.cites} />
          </>}
        </Block>

        <Block icon={BellRing} title={T('আগে থেকে জানানো ঝুঁকি', 'Hazards warned ahead')} kind="measured">
          <Big>{T(`${bnDigits(warned.count)}টি`, `${warned.count}`)}</Big>
          <p>{warned.count
            ? T(`ঝুঁকির দিনের অন্তত এক দিন আগে অ্যাপ জানিয়েছে; মাঝামাঝি ${n(warned.medianLead)} দিন আগে।`, `Shown at least a day before the hazard's date; ${n(warned.medianLead)} days ahead in the middle case.`)
            : T('এখনো কোনো ঝুঁকির দিন আসেনি যা অ্যাপ আগে জানিয়েছিল।', 'No hazard day yet that the app had warned of ahead.')}
            {warned.upcoming > 0 && T(` আরও ${bnDigits(warned.upcoming)}টি সামনে আছে।`, ` ${warned.upcoming} more still ahead.`)}</p>
          {warned.items.length > 0 && <ul className="space-y-0.5 text-[13.5px] text-muted">{warned.items.slice(-5).reverse().map((e) => <li key={`${e.id}${e.date}`}>{L(HAZARD_NAMES[e.id])}: {fmtDate(parseISO(e.date), lang)} · {T(`${bnDigits(e.lead)} দিন আগে`, `${e.lead} days ahead`)}</li>)}</ul>}
          <p className="text-[12.5px] text-muted">{T('এই ফোনে অ্যাপ যা দেখিয়েছে তার লগ থেকে গোনা। ঝুঁকি সত্যিই ঘটেছিল কি না, তা এই লগ বলে না।', 'Counted from the log of what the app showed on this phone. The log does not say whether the hazard really came.')}</p>
        </Block>

        <Block icon={CheckCircle2} title={T('যে কাজগুলো করেছেন', 'Jobs you did')} kind="farmer">
          <Big>{T(`${bnDigits(r.actions.count)}টি`, `${r.actions.count}`)}</Big>
          {r.actions.count
            ? <ul className="space-y-0.5 text-[13.5px] text-muted">{r.actions.items.map((e) => <li key={`${e.actionId}${e.d}`}>{fmtDate(parseISO(e.d), lang)} · {e.hazardId ? L(HAZARD_NAMES[e.hazardId]) : e.actionId === 'water-plan' ? T('পরিকল্পনামতো সেচ', 'Watered as planned') : T('এডব্লিউডি নল দেখা', 'Read the AWD tube')}</li>)}</ul>
            : <p className="text-muted">{T('হোমের কাজের কার্ডে "আমি করেছি" চাপলে এখানে গোনা হবে।', 'Tap "I did this" on a job card on the home page and it is counted here.')}</p>}
          <p className="text-[12.5px] text-muted">{T('আপনি যা জানিয়েছেন তা-ই; অ্যাপ নিজে মাপেনি।', 'As you reported it; the app did not measure it.')}</p>
        </Block>
      </div>
      <Note tone="info">{T('এগুলো আপনার বাছাই করা জমির হিসাব, শুধু এই ফোনে রাখা।', 'These are the numbers for your chosen field, kept on this phone only.')}</Note>
    </div>
  );
}
