// The seller's fertiliser counter (/seller/fertiliser): put each fertiliser on sale with the government price already
// filled in, print the board a shop must show, and keep the register of sales with their cash memos.
// Rules: engine/fertiliser.js. State: shop/dokanStore.js.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Download, Eye, EyeOff, Lock, Printer, ShieldAlert } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { dokan } from '../../shop/dokanStore';
import { isoToday, licenceState } from '../../engine/krishiDokan';
import { fertListing, fertOf, maxPrice, overPriced, saleRegister, registerCsv, signBoard } from '../../engine/fertiliser';
import { FERTILISERS, FERT_SOURCES, BAG_KG } from '../../data/support/fertilisers';
import { Button, Card, Input, Note, Select, Tags } from '../ui';
import FertSack from './FertSack';
import { esc, printSheet } from './CashMemo';

export const FERT_PROBLEM = {
  NO_FERT: ['কোন সার, বাছুন', 'Pick which fertiliser'], FERT_UNIT: ['সার কেজি বা বস্তায় বেচুন', 'Sell fertiliser by the kilo or the bag'], NO_BAG_KG: ['বস্তায় কত কেজি, লিখুন (১০০-এর মধ্যে)', 'Write how many kilos are in a bag (up to 100)'],
  OVER_PRICE: ['সরকারি দামের বেশি রাখা যাবে না', 'You cannot ask more than the government price'], EXPIRED: ['মেয়াদ পেরিয়ে গেছে, বেচা যাবে না', 'It has expired and cannot be sold'],
  BAD_PRICE: ['দাম পুরো টাকায় লিখুন', 'Write the price in whole taka'], BAD_STOCK: ['মজুত পূর্ণ সংখ্যায় লিখুন', 'Write the stock as a whole number'], NO_GRADE: ['বস্তায় লেখা উপাদান লিখুন (যেমন N 12%, P 15%)', 'Write what the bag says (e.g. N 12%, P 15%)'],
  NO_LICENCE: ['আগে সারের নিবন্ধন নম্বর দিন', 'Give your fertiliser registration number first'],
};

function Row({ fert, unit: startUnit, listing, me, locked }) {
  const { s, T, L } = useStore(), lang = s.lang, n = (v) => num(v, lang);
  const from = (l) => ({ unit: l?.unit ?? startUnit, bagKg: String(l?.bagKg ?? BAG_KG), price: l ? String(l.price) : fert.price ? String(fert.price * (startUnit === 'bag' ? BAG_KG : 1)) : '', stock: l ? String(l.stock) : '', grade: l?.grade ?? '', brand: l?.brand ?? '', regNo: l?.regNo ?? '', expiry: l?.expiry ?? '' });
  const [f, setF] = useState(() => from(listing));
  const [open, setOpen] = useState(false);
  const [probs, setProbs] = useState([]);
  const top = maxPrice({ category: 'fertiliser', fert: fert.id, unit: f.unit, bagKg: f.bagKg });
  const set = (patch) => setF((x) => { const y = { ...x, ...patch }; if (fert.price && ('unit' in patch || 'bagKg' in patch)) y.price = String(maxPrice({ category: 'fertiliser', fert: fert.id, unit: y.unit, bagKg: y.bagKg }) ?? ''); return y; });
  const save = (e) => { e.preventDefault(); const p = dokan.saveListing(me.id, { ...fertListing({ ...f, fert: fert.id }), id: listing?.id, hidden: false }); setProbs(p); if (!p.length) setOpen(false); };
  const over = listing && overPriced(listing);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-3">
        <FertSack fert={fert} size={44} />
        <div className="min-w-0 flex-1">
          <p className="text-[15.5px] font-bold">{L(fert)} <span className="text-[13px] font-normal text-muted">{fert.grade}</span></p>
          <p className="text-[13.5px] text-muted">{listing ? <>৳{n(listing.price)} / {listing.unit === 'bag' ? T(`${n(listing.bagKg)} কেজির বস্তা`, `${listing.bagKg} kg bag`) : T('কেজি', 'kg')}, {T(`মজুত ${n(listing.stock)}`, `${n(listing.stock)} in stock`)}{listing.hidden && `, ${T('লুকানো', 'hidden')}`}</> : fert.price ? T(`সরকারি দাম কেজি ৳${n(fert.price)}`, `Government price Tk ${fert.price} a kg`) : T('দাম আপনার', 'Your own price')}</p>
          {over && <p className="text-[13.5px] font-semibold text-red-700">{T('দাম সরকারি দামের বেশি, তাই কৃষক এটা দেখছেন না।', 'Priced over the government price, so farmers do not see it.')}</p>}
        </div>
        {listing && <button type="button" onClick={() => dokan.hideListing(listing.id, !listing.hidden)} aria-label={listing.hidden ? T('আবার দেখান', 'Show again') : T('লুকান', 'Hide')} className="grid size-11 place-items-center rounded-full ring-1 ring-border hover:bg-primary-50 cursor-pointer">{listing.hidden ? <EyeOff size={16} /> : <Eye size={16} />}</button>}
        <Button variant={listing ? 'secondary' : 'primary'} disabled={locked} aria-expanded={open} onClick={() => { setF(from(listing)); setProbs([]); setOpen((v) => !v); }}>{listing ? T('বদলান', 'Change') : T('বিক্রিতে দিন', 'Put on sale')}</Button>
      </div>
      {open && (
        <form onSubmit={save} className="mt-3 rounded-2xl bg-canvas p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-[13.5px] font-semibold">{T('কীভাবে বেচবেন', 'Sold by')}<Select value={f.unit} onChange={(e) => set({ unit: e.target.value })}><option value="kg">{T('খোলা, কেজি দরে', 'Loose, by the kilo')}</option><option value="bag">{T('বস্তা ধরে', 'By the bag')}</option></Select></label>
            {f.unit === 'bag' && <label className="text-[13.5px] font-semibold">{T('এক বস্তায় কেজি', 'Kilos in a bag')}<Input type="number" inputMode="numeric" min="1" max="100" value={f.bagKg} onChange={(e) => set({ bagKg: e.target.value })} /></label>}
            <label className="text-[13.5px] font-semibold">{T('দাম (টাকা)', 'Price (taka)')}<Input type="number" inputMode="numeric" min="1" max={top ?? undefined} value={f.price} onChange={(e) => set({ price: e.target.value })} />{top && <span className="text-[12.5px] font-normal text-muted">{T(`সর্বোচ্চ ৳${n(top)}`, `At most Tk ${n(top)}`)}</span>}</label>
            <label className="text-[13.5px] font-semibold">{f.unit === 'bag' ? T('মজুত (বস্তা)', 'Stock (bags)') : T('মজুত (কেজি)', 'Stock (kg)')}<Input type="number" inputMode="numeric" min="0" value={f.stock} onChange={(e) => set({ stock: e.target.value })} required /></label>
            {!fert.grade && <label className="text-[13.5px] font-semibold">{T('উপাদান (বস্তা দেখে)', 'Contents (from the bag)')}<Input value={f.grade} onChange={(e) => set({ grade: e.target.value })} placeholder="N 12%, P₂O₅ 15%" /></label>}
            <label className="text-[13.5px] font-semibold">{T('কোম্পানির নাম', 'Maker’s name')}<Input value={f.brand} onChange={(e) => set({ brand: e.target.value })} /></label>
            <label className="text-[13.5px] font-semibold">{T('বস্তার নিবন্ধন নম্বর', 'Registration no. on the bag')}<Input value={f.regNo} onChange={(e) => set({ regNo: e.target.value })} /></label>
            <label className="text-[13.5px] font-semibold">{T('মেয়াদ (থাকলে)', 'Expiry (if any)')}<Input type="date" value={f.expiry} onChange={(e) => set({ expiry: e.target.value })} /></label>
          </div>
          {probs.map((p) => <p key={p} role="alert" className="mt-2 text-[14px] font-semibold text-red-700">{T(...(FERT_PROBLEM[p] ?? [p, p]))}</p>)}
          <Button type="submit" className="mt-3">{listing ? T('বদল রাখুন', 'Save the change') : T('বিক্রিতে দিন', 'Put on sale')}</Button>
        </form>
      )}
    </li>
  );
}

export default function FertiliserDesk({ me, listings, orders }) {
  const { s, T, L } = useStore(), lang = s.lang, n = (v) => num(v, lang);
  const [blocked, setBlocked] = useState(false);
  const mine = listings.filter((l) => l.category === 'fertiliser'), lic = licenceState(me, 'fertiliser'), locked = lic === 'none';
  const board = signBoard(mine), reg = saleRegister(orders, me.id);
  // one row for each fertiliser, more when the shop sells it both loose and by the bag
  const rows = FERTILISERS.flatMap((fert) => { const have = mine.filter((l) => fertOf(l)?.id === fert.id); const units = new Set(have.map((l) => l.unit)); return [...have.map((listing) => ({ fert, listing, unit: listing.unit })), ...(!have.length ? [{ fert, unit: 'kg' }] : fert.price && units.size === 1 ? [{ fert, unit: units.has('kg') ? 'bag' : 'kg' }] : [])]; });
  const price = (b) => `৳${n(b.listing.price)} / ${b.listing.unit === 'bag' ? T(`${n(b.listing.bagKg)} কেজি বস্তা`, `${b.listing.bagKg} kg bag`) : T('কেজি', 'kg')}`;
  const printBoard = () => setBlocked(!printSheet(T('সারের মূল্যতালিকা', 'Fertiliser price board'), `<h1>${esc(L(me.name))}</h1><p>${esc(T('সারের মজুত ও দাম', 'Fertiliser stock and prices'))}, ${esc(isoToday())}<br>${esc(T('নিবন্ধন', 'Registration'))}: ${esc(me.licences?.fertiliser?.number ?? '-')}</p>
    <table class="big"><tr><th>${esc(T('সার', 'Fertiliser'))}</th><th class="n">${esc(T('মজুত (কেজি)', 'Stock (kg)'))}</th><th class="n">${esc(T('দাম', 'Price'))}</th></tr>${board.map((b) => `<tr><td>${esc(L(b.fert))}</td><td class="n">${esc(n(b.stockKg))}</td><td class="n">${esc(price(b))}</td></tr>`).join('')}</table><p>${esc(T('বেশি দাম চাইলে: উপজেলা কৃষি অফিস, অথবা ভোক্তা অধিকার ১৬১২১', 'If asked for more: the upazila agriculture office, or consumer rights 16121'))}</p>`));
  const saveCsv = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff', registerCsv(reg.rows, lang)], { type: 'text/csv' })); a.download = `fertiliser-register-${isoToday()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  return (
    <div className="space-y-5">
      <Card className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
        {lic === 'checked' ? <BadgeCheck size={26} className="text-emerald-700" /> : lic === 'given' ? <ShieldAlert size={26} className="text-amber-700" /> : <Lock size={26} className="text-red-700" />}
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold">{lic === 'checked' ? T('সার বেচার নিবন্ধন অফিস দেখেছে', 'The office has seen your fertiliser registration') : lic === 'given' ? T('নিবন্ধন নম্বর দেওয়া আছে, অফিস এখনো দেখেনি', 'Registration number given, not yet seen by the office') : T('সার বেচতে আগে নিবন্ধন নম্বর দিন', 'Give your registration number to sell fertiliser')}</p>
          <p className="text-[13.5px] leading-6 text-muted">{T('নিবন্ধন ছাড়া সার মজুত, পরিবহন বা বিক্রি করা যায় না। খুচরা বিক্রেতার লাগে উপজেলা কৃষি অফিসের পরিচয়পত্র।', 'Fertiliser may not be stored, moved or sold without registration. A retailer needs the upazila agriculture office’s ID card.')} <a href={FERT_SOURCES.law.url} target="_blank" rel="noopener noreferrer" className="underline">{L(FERT_SOURCES.law)}</a></p>
        </div>
        {lic !== 'checked' && <Link to="/seller/shop" className="inline-flex min-h-11 items-center rounded-full bg-primary-700 px-5 text-[14.5px] font-bold text-white hover:bg-primary-800">{locked ? T('নম্বর দিন', 'Give the number') : T('নম্বর দেখুন', 'See the number')}</Link>}
      </Card>
      {me.sample && <Note tone="gold">{T('এটি নমুনা দোকান। এখানে যা বদলাবেন, পাতা আবার খুললে আগের মতো হয়ে যাবে।', 'This is a sample shop. What you change here goes back when the page is opened again.')}</Note>}
      {blocked && <Note tone="warn">{T('ব্রাউজার প্রিন্টের জানালা আটকে দিয়েছে। পপ-আপের অনুমতি দিয়ে আবার চাপুন।', 'The browser blocked the print window. Allow pop-ups and try again.')}</Note>}

      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-[19px] font-bold">{T('আপনার সার', 'Your fertilisers')}</h2><Tags list={[me.sample ? 'DEMO' : 'OWN', 'RECORD']} /></div>
        <p className="text-[13.5px] text-muted">{T('ইউরিয়া, টিএসপি, ডিএপি ও এমওপির সরকারি দাম আগে থেকেই বসানো আছে। কম রাখতে পারেন, বেশি নয়।', 'The government price of urea, TSP, DAP and MoP is already filled in. You may ask less, never more.')}</p>
        <ul className="mt-2 divide-y divide-border">{rows.map((r) => <Row key={`${me.id}-${r.fert.id}-${r.listing?.id ?? `new-${r.unit}`}`} {...r} me={me} locked={locked} />)}</ul>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[19px] font-bold">{T('দোকানের মূল্যতালিকা', 'Price board for the shop')}</h2><Button variant="secondary" disabled={!board.length} onClick={printBoard}><Printer size={16} />{T('প্রিন্ট', 'Print')}</Button></div>
          <p className="text-[13.5px] leading-6 text-muted">{T('সারের নাম, মজুত ও দাম চোখে পড়ার জায়গায় টানিয়ে রাখার নিয়ম আছে।', 'The rule is to hang each fertiliser’s name, stock and price where buyers can see it.')} <a href={FERT_SOURCES.policy.url} target="_blank" rel="noopener noreferrer" className="underline">{T('সূত্র', 'Source')}</a></p>
          {!board.length ? <p className="mt-3 text-[14px] text-muted">{T('সার বিক্রিতে দিলে তালিকা এখানে তৈরি হবে।', 'Put a fertiliser on sale and the board fills itself.')}</p> : <ul className="mt-3 divide-y divide-border text-[14.5px]">{board.map((b) => <li key={b.listing.id} className="flex justify-between gap-3 py-2"><span className="font-semibold">{L(b.fert)}<span className="block text-[13px] font-normal text-muted">{T(`মজুত ${n(b.stockKg)} কেজি`, `${n(b.stockKg)} kg in stock`)}</span></span><b>{price(b)}</b></li>)}</ul>}
        </Card>
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-[19px] font-bold">{T('সার বিক্রির খাতা', 'Fertiliser sales register')}</h2><Button variant="secondary" disabled={!reg.rows.length} onClick={saveCsv}><Download size={16} />{T('এক্সেল ফাইল', 'Spreadsheet')}</Button></div>
          <p className="text-[13.5px] leading-6 text-muted">{T('কৃষকের কোড মিলে সার হস্তান্তর হলেই এখানে লেখা হয়। প্রতিটির ক্যাশ মেমো অর্ডারের পাতায়।', 'Written here once the farmer’s code matches and the fertiliser is handed over. Each cash memo is on the orders page.')}</p>
          {!reg.rows.length ? <p className="mt-3 text-[14px] text-muted">{T('এখনো কোনো সার হস্তান্তর হয়নি।', 'No fertiliser handed over yet.')}</p> : (
            <>
              <p className="mt-3 text-[14.5px] font-semibold">{FERTILISERS.filter((f) => reg.kg[f.id]).map((f) => `${L(f)} ${n(reg.kg[f.id])} ${T('কেজি', 'kg')}`).join(', ')}</p>
              <ul className="mt-1 divide-y divide-border text-[14px]">{reg.rows.slice(0, 20).map((r, i) => <li key={`${r.no}-${i}`} className="flex justify-between gap-3 py-2"><span className="min-w-0"><b>{r.buyer}</b><span className="block text-[13px] text-muted">{L(r.name)} {n(r.kg)} {T('কেজি', 'kg')}, {r.no}</span></span><b>৳{n(r.total)}</b></li>)}</ul>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
