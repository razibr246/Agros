// The cash memo of a fertiliser sale, on screen and on paper: what the dealer policy asks for (buyer's name, address,
// mobile, signature) with the fixed price beside what was charged. Data from engine/fertiliser.js cashMemo().
import { Printer } from 'lucide-react';
import { useStore } from '../../store';
import { num } from '../../engine/dates';
import { isoToday } from '../../engine/krishiDokan';
import { upazilaName } from '../../engine/upazilaIds';
import { UNIT } from './words';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Open a plain sheet and print it. Every value is escaped; false when the browser blocked the window. */
export function printSheet(title, html) {
  const w = window.open('', '_blank', 'width=760,height=900');
  if (!w) return false;
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:15px/1.55 "Noto Sans Bengali",system-ui,sans-serif;padding:28px;color:#13261b}h1{font-size:22px;margin:0}table{width:100%;border-collapse:collapse;margin:14px 0}th,td{border:1px solid #999;padding:7px 9px;text-align:left}td.n,th.n{text-align:right}.big td,.big th{font-size:22px;padding:12px}.sign{display:flex;justify-content:space-between;margin-top:56px}.sign span{border-top:1px solid #333;padding:5px 22px 0}small{color:#555}</style><body>${html}<script>window.print()</script></body>`);
  w.document.close();
  return true;
}
export { esc };

export default function CashMemo({ memo, onBlocked }) {
  const { s, T, L } = useStore(), lang = s.lang, n = (v) => num(v, lang);
  const unit = (x) => (x.unit === 'bag' ? T(`বস্তা (${n(x.bagKg)} কেজি)`, `bag (${x.bagKg} kg)`) : T(...(UNIT[x.unit] ?? [x.unit, x.unit])));
  const date = (at) => (lang === 'bn' ? isoToday(new Date(at)).split('-').reverse().map((x) => x.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[d])).join('-') : isoToday(new Date(at)));
  const place = memo.seller.upazila ? upazilaName(memo.seller.upazila, lang) : '';
  const facts = [[T('মেমো নম্বর', 'Memo no.'), memo.no], [T('তারিখ', 'Date'), date(memo.at)], [T('বিক্রেতার নিবন্ধন', 'Seller’s registration'), memo.seller.licence ?? T('দেওয়া নেই', 'not given')],
    [T('ক্রেতা', 'Buyer'), memo.buyer.name], [T('ঠিকানা', 'Address'), memo.buyer.address], [T('মোবাইল', 'Mobile'), memo.buyer.mobile]];
  const print = () => {
    const rows = memo.lines.map((x) => `<tr><td>${esc(L(x.name))}<br><small>${esc(x.grade)}</small></td><td class="n">${esc(n(x.qty))} ${esc(unit(x))}</td><td class="n">${esc(n(x.price))}</td><td class="n">${esc(n(x.total))}</td></tr>`).join('');
    const ok = printSheet(memo.no, `<h1>${esc(T('ক্যাশ মেমো', 'Cash memo'))}</h1><p><b>${esc(L(memo.seller.name))}</b>, ${esc(place)}${memo.seller.sample ? `<br><b>${esc(T('নমুনা, আসল বিক্রি নয়', 'Sample, not a real sale'))}</b>` : ''}</p><p>${facts.map(([k, v]) => `${esc(k)}: <b>${esc(v)}</b>`).join('<br>')}</p>
      <table><tr><th>${esc(T('পণ্য', 'Item'))}</th><th class="n">${esc(T('পরিমাণ', 'Quantity'))}</th><th class="n">${esc(T('দর (টাকা)', 'Price (Tk)'))}</th><th class="n">${esc(T('মোট', 'Total'))}</th></tr>${rows}
      <tr><td colspan="3">${esc(T('পৌঁছানোর খরচ', 'Delivery'))}</td><td class="n">${esc(n(memo.fee))}</td></tr><tr><td colspan="3"><b>${esc(T('সর্বমোট', 'Total to pay'))}</b></td><td class="n"><b>${esc(n(memo.total))}</b></td></tr></table>
      <div class="sign"><span>${esc(T('ক্রেতার সই', 'Buyer’s signature'))}</span><span>${esc(T('বিক্রেতার সই', 'Seller’s signature'))}</span></div>`);
    if (!ok) onBlocked?.();
  };
  return (
    <div className="mt-3 rounded-2xl border border-dashed border-primary-300 bg-white p-4 text-[14px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[16px] font-bold">{T('ক্যাশ মেমো', 'Cash memo')}{memo.void && <span className="ml-2 text-red-700">{T('বাতিল', 'Cancelled')}</span>}</p>
        <button type="button" onClick={print} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-bold text-primary-800 ring-1 ring-border hover:bg-primary-50 cursor-pointer"><Printer size={15} />{T('প্রিন্ট', 'Print')}</button>
      </div>
      {memo.seller.sample && <p className="text-[13px] font-semibold text-amber-800">{T('নমুনা দোকান, আসল বিক্রি নয়', 'Sample shop, not a real sale')}</p>}
      <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="break-all text-right font-semibold">{v}</dd></div>)}</dl>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {memo.lines.map((x, i) => <li key={i} className="flex justify-between gap-3 py-2"><span><b>{L(x.name)}</b> {n(x.qty)} {unit(x)}<span className="block text-[12.5px] text-muted">{x.fixedKg ? T(`সরকারি দাম কেজি ৳${n(x.fixedKg)}`, `Government price Tk ${x.fixedKg} a kg`) : x.grade}</span></span><b>৳{n(x.total)}</b></li>)}
      </ul>
      <p className="mt-2 flex justify-between text-muted"><span>{T('পৌঁছানোর খরচ', 'Delivery')}</span><span>৳{n(memo.fee)}</span></p>
      <p className="flex justify-between text-[16px] font-extrabold"><span>{T('সর্বমোট', 'Total')}</span><span>৳{n(memo.total)}</span></p>
    </div>
  );
}
