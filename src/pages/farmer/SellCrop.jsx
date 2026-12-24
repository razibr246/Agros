// ফসল বিক্রি · Sell my crop (/farmer/sell), the farmer's own selling page. Farmers only: it lives in the farmer area,
// and an account of any other role signed in here is sent to its own desk.
//   1. which crop, how much (kg or maund), the farmer's own photo
//   2. what it is worth: the published farm-gate price and the full cost of growing, each with its year and source
//      (RECORD), and the farmer's profit worked out from them (RULE); the ask is the farmer's own (OWN)
//   3. when it usually sells best: DAM's monthly prices 2008-2023 (RECORD), never a forecast
//   4. where to sell: the shared Bazar, the co-op, a cold store, a shared truck (FosolSetu desks)
//   5. the sale post: a preview as buyers see it, a message to send by SMS or WhatsApp, and the post itself
//      (to the shared Bazar with a checked farmer account on a live server; otherwise kept on this phone, and it says so)
// Numbers come from engine/sellCrop.js (pure, tested). Crop photos are Wikimedia Commons files bundled by `npm run photos:crops`
// (credited on the picture); a crop with no true photo of it gets a drawn tile, never a photo of something else.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SectionNav } from '../../components/SectionNav';
import { Bot, Printer, ReceiptText, Users2, Volume2, Square, Share2, BadgeCheck, Handshake, Warehouse, Store, Camera, Scale, Coins, CalendarClock, Users, Snowflake, Truck, Send, Copy, CheckCircle2, Trash2, AlertTriangle, TrendingUp, TrendingDown, ExternalLink, Package, Smartphone, LogIn, Image as ImageIcon } from 'lucide-react';
import { useStore, demo } from '../../store';
import { Card, Button, Input, Select, Textarea, Note, Tags, RISK_STYLE } from '../../components/ui';
import Photo from '../../components/Photo';
import PriceSeason from '../../components/charts/PriceSeason';
import { useAccounts } from '../../accounts/AccountsProvider';
import { useSignedInFarmer } from '../../accounts/useSignedInFarmer';
import { bazarPost } from '../../accounts/useBazar';
import { canPost } from '../../engine/bazar';
import { RABI_CROPS, MAUND_KG } from '../../engine/crops';
import { SELL_CROPS, cropMoney, sellTiming, saleSums, suggestAsk, saleMessage, checkOffer, holdVsSell, salesSummary, spokenSummary, saleReceipt, receiptOk } from '../../engine/sellCrop';
import { num, bnDigits } from '../../engine/dates';
import { shrinkPhoto } from '../../components/photoShrink';
import SellHeroFilm from '../../components/farmer/SellHeroFilm';
import CropPicture from '../../components/CropPicture';
import DirectSaleCheck from '../../components/fields/DirectSaleCheck';
import { STORAGE_PREFIX } from '../../config/brand';

// A true photo of the crop (data/cropPhotos.js, with its credit); a crop with no photo gets a drawn tile.
const CROP_TILE = { wheat: ['🌾', 'from-amber-100 to-amber-200'], tomato: ['🍅', 'from-red-100 to-orange-100'], lentil: ['🫘', 'from-orange-100 to-amber-100'], boro: ['🌾', 'from-lime-100 to-emerald-100'], mustard: ['🌼', 'from-yellow-100 to-lime-100'] };
const MONTHS = { bn: ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'], en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] };
// The desk each non-farmer role lands on (same map as pages/desk/Desk.jsx DESK_OF, kept here so this page stays small).
const DESK_OF = { coop: 'coop', coldstore: 'coldstore', driver: 'driver', bank: 'bank', buyer: 'bank' };
// The page's parts, in order. The farmer home links straight to one with /farmer/sell?part=<id>.
const SELL_PARTS = [
  { id: 'crop', bn: 'ফসল ও পরিমাণ', en: 'Crop and amount' },
  { id: 'worth', bn: 'কত পাবেন', en: 'What it is worth' },
  { id: 'when', bn: 'কখন বেচবেন', en: 'When to sell' },
  { id: 'where', bn: 'কোথায় বেচবেন', en: 'Where to sell' },
  { id: 'offer', bn: 'দর যাচাই', en: 'Check an offer' },
  { id: 'post', bn: 'বিক্রির পোস্ট', en: 'Sale post' },
  { id: 'record', bn: 'আমার হিসাব', en: 'My record' },
];
// The source's year in brackets, unless its own words already name it.
const withYear = (what, y, lang) => (!y || String(what?.en ?? '').includes(String(y)) ? '' : ` (${lang === 'bn' ? bnDigits(String(y)) : y})`);
const draftKey = (id) => `${STORAGE_PREFIX}:sell-draft:${id}`;
const readDraft = (id) => { try { return JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null') ?? {}; } catch { return {}; } };
const listKey = (id) => `${STORAGE_PREFIX}:sell:${id}`;
const readList = (id) => { try { const j = JSON.parse(localStorage.getItem(listKey(id)) ?? '[]'); return Array.isArray(j) ? j : []; } catch { return []; } };

function CropTile({ id, className = '' }) {
  const [emoji, bg] = CROP_TILE[id] ?? ['🌱', 'from-primary-50 to-primary-100'];
  const tile = <div aria-hidden="true" className={`grid place-items-center bg-gradient-to-br ${bg} text-[44px] ${className}`}>{emoji}</div>;
  return <CropPicture crop={id} className={className} sizes="240px" fallback={tile} />;
}

export default function SellCrop() {
  const { name: greetName } = useSignedInFarmer();
  const { s, T, L, farmer, chosen, decision } = useStore();
  const { me, mode } = useAccounts();
  const lang = s.lang;
  const n = (x, dp = 0) => num(x, lang, { dp });
  const month = new Date().getMonth() + 1;
  const planned = chosen?.crop?.id;
  // A half-filled form is kept for this farmer on this phone (not the photo), so a reload or a call loses nothing.
  const [draft] = useState(() => readDraft(farmer.id));
  const [crop, setCrop] = useState(SELL_CROPS.includes(draft.crop) ? draft.crop : SELL_CROPS.includes(planned) ? planned : 'boro');
  const [qty, setQty] = useState(draft.qty ?? '500');
  const [unit, setUnit] = useState(draft.unit ?? 'kg');
  const [ask, setAsk] = useState(draft.ask ?? '');
  const [readyOn, setReadyOn] = useState(draft.readyOn ?? '');
  const [note, setNote] = useState(draft.note ?? '');
  const [speaking, setSpeaking] = useState(false);
  const [soldForm, setSoldForm] = useState({});
  const keepAsk = useRef(Boolean(draft.ask));
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState(() => readList(farmer.id));
  useEffect(() => { setList(readList(farmer.id)); }, [farmer.id]);

  const money = cropMoney(crop);
  const timing = sellTiming(crop, month);
  const suggested = suggestAsk(crop, month);
  useEffect(() => { if (keepAsk.current) { keepAsk.current = false; return; } setAsk(String(suggested ?? '')); }, [crop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(draftKey(farmer.id), JSON.stringify({ crop, qty, unit, ask, readyOn, note })); } catch { /* full */ } }, [farmer.id, crop, qty, unit, ask, readyOn, note]);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* */ } }, []);
  const sums = saleSums(crop, { qty, unit, askKg: ask });
  const cropName = L(RABI_CROPS[crop]?.name ?? { bn: crop, en: crop });
  const union = demo.unions.find((u) => u.id === farmer.union);
  const place = union ? L(union) : '';
  const message = sums ? saleMessage({ cropName, kg: Math.round(sums.kg), priceKg: sums.priceKg, readyOn, place }, lang) : '';
  // Will many neighbours harvest this crop in the same weeks? The season plan's glut check for this crop, planted now
  // (or as the farmer chose). The neighbours' plans in the demo are sample farmers, so it carries DEMO.
  const glutRow = crop === chosen?.crop?.id ? chosen : decision?.all?.find((r) => r.crop.id === crop && r.shift === 0);
  const shared = mode === 'live' && me && !me.sample && me.role === 'farmer' && canPost(me);

  // Inside the farmer area the person is the farmer, so the page is always open. A signed-in account of another role
  // (a buyer, a driver ...) keeps its posts on this phone only: the shared Bazar takes posts from farmer accounts.
  const otherRole = me && me.role !== 'farmer' ? me.role : null;
  const [params] = useSearchParams();
  const part = params.get('part');
  useEffect(() => {
    if (!part) return undefined;
    const t = setTimeout(() => document.getElementById(`sell-${part}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    return () => clearTimeout(t);
  }, [part]);

  const pick = async (e) => { const f = e.target.files?.[0]; if (!f) return; try { setPhoto(await shrinkPhoto(f)); setMsg(null); } catch { setMsg(T('ছবিটি খোলা গেল না', 'Could not read that photo')); } };
  const copy = async () => { try { await navigator.clipboard.writeText(message); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setMsg(T('কপি করা গেল না; লেখাটি হাতে বেছে নিন।', 'Could not copy; select the text by hand.')); } };
  const post = async () => {
    if (!sums) return;
    if (shared) {
      setBusy(true);
      const r = await bazarPost({ op: 'post', crop: cropName, qty: Number(qty), unit, price: unit === 'maund' ? sums.priceKg * MAUND_KG : sums.priceKg, readyOn, note, photo });
      setBusy(false);
      if (!r.ok) { setMsg(`${L(r.message)}${r.fields ? ` (${r.fields.join(', ')})` : ''}`); return; }
      setMsg(null);
    }
    const row = { id: `S${Date.now().toString(36)}`, crop, cropName, kg: sums.kg, priceKg: sums.priceKg, readyOn, note, photo, at: new Date().toISOString(), onBazar: shared };
    const next = [row, ...list];
    try { localStorage.setItem(listKey(farmer.id), JSON.stringify(next)); } catch { /* full: keep on screen only */ }
    setList(next); setPhoto(null); setNote('');
  };
  const saveList = (next) => { try { localStorage.setItem(listKey(farmer.id), JSON.stringify(next)); } catch { /* */ } setList(next); };
  const markSold = (x) => {
    const f = soldForm[x.id] ?? {};
    const priceKg = Number(f.price ?? x.priceKg), kg = Number(f.kg ?? x.kg);
    if (!(priceKg > 0) || !(kg > 0)) return;
    const at = new Date().toISOString();
    const receipt = saleReceipt({ id: x.id, at, farmer: L(farmer.name), buyer: f.buyer ?? '', crop: x.cropName, kg, priceKg, place });
    saveList(list.map((y) => (y.id === x.id ? { ...y, sold: { priceKg, kg, at, buyer: receipt.buyer, receipt } } : y)));
  };
  const record = salesSummary(list);
  // Phones that can share: the message, with the crop photo when there is one.
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const share = async () => {
    try {
      let files;
      if (photo && navigator.canShare) {
        const blob = await (await fetch(photo)).blob();
        const f = new File([blob], 'crop.jpg', { type: 'image/jpeg' });
        if (navigator.canShare({ files: [f] })) files = [f];
      }
      await navigator.share({ text: message, ...(files ? { files } : {}) });
    } catch { /* closed or refused: nothing to do */ }
  };
  // Listen: the page's sums read aloud, in the page's language, where the phone has such a voice.
  const listen = () => {
    const synth = window.speechSynthesis;
    if (!synth || !sums) return;
    if (speaking) { synth.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(spokenSummary({ cropName, kg: Math.round(sums.kg), priceKg: sums.priceKg, gross: sums.gross, profit: sums.profit, advice: typeof advice === 'string' ? advice : '' }, lang));
    const want = lang === 'bn' ? 'bn' : 'en';
    u.lang = lang === 'bn' ? 'bn-BD' : 'en-GB';
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith(want));
    if (v) u.voice = v;
    else if (lang === 'bn') setMsg(T('এই ফোনে বাংলা কণ্ঠ পাওয়া যায়নি; ফোনের সেটিংসে বাংলা কণ্ঠ (টেক্সট-টু-স্পিচ) যোগ করুন।', 'No Bangla voice on this phone; add one in the phone’s text-to-speech settings.'));
    u.onend = () => setSpeaking(false); u.onerror = () => setSpeaking(false);
    setSpeaking(true); synth.speak(u);
  };
  const askChakra = () => {
    const q = sums ? T(`আমি ${n(Math.round(sums.kg))} কেজি ${cropName} ৳${n(sums.priceKg, 1)}/কেজি দরে বেচতে চাই। এখন বেচব না রেখে দেব, আর কোথায় বেচলে ভালো দাম পাব?`, `I want to sell ${Math.round(sums.kg)} kg of ${cropName} at ৳${sums.priceKg}/kg. Should I sell now or store it, and where would I get a better price?`) : T('আমার ফসল কখন আর কোথায় বেচব?', 'When and where should I sell my crop?');
    window.dispatchEvent(new CustomEvent('chakra-ask', { detail: { text: q } }));
  };
  const receiptText = (r) => [
    T('বিক্রির রসিদ', 'Sale receipt') + ` ${r.no}`,
    `${T('তারিখ', 'Date')}: ${new Date(r.at).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB')}`,
    `${T('কৃষক', 'Farmer')}: ${r.farmer}${r.place ? `, ${r.place}` : ''}`,
    r.buyer ? `${T('ক্রেতা', 'Buyer')}: ${r.buyer}` : null,
    `${T('ফসল', 'Crop')}: ${r.crop}`,
    `${T('ওজন', 'Weight')}: ${n(r.kg)} ${T('কেজি', 'kg')} × ৳${n(r.priceKg, 2)} = ৳${n(r.totalBdt)}`,
    `${T('সিল', 'Seal')} (SHA-256): ${r.hash.slice(0, 16)}…`,
  ].filter(Boolean).join('\n');
  const printReceipt = (r) => {
    const w = window.open('', '_blank', 'width=420,height=600');
    if (!w) return;
    const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(r.no)}</title><body style="font:16px/1.6 system-ui,sans-serif;padding:24px"><pre style="white-space:pre-wrap;font:inherit">${esc(receiptText(r))}</pre><p style="font-size:12px;color:#555">${esc(T('দুই পক্ষের রাজি হওয়া বিক্রির নোট; এটি কর বা সরকারি দলিল নয়।', 'A note of the sale both sides agreed; not a tax or government document.'))}</p><script>window.print()</script></body>`);
    w.document.close();
  };
  const drop = (id) => saveList(list.filter((x) => x.id !== id));

  const advice = {
    hold: timing?.gain != null && T(`সাধারণত ${MONTHS.bn[timing.bestMonth - 1]} মাসে দাম এ মাসের চেয়ে প্রায় ${bnDigits(Math.round(timing.gain * 100))}% বেশি থাকে। রাখার খরচ (গুদাম/হিমাগার, সুদ) এর চেয়ে কম হলে রেখে বেচা লাভের।`, `Prices are usually about ${Math.round(timing.gain * 100)}% higher in ${MONTHS.en[timing.bestMonth - 1]} than this month. Holding pays if storage and interest cost less than that.`),
    sell_now: T('সামনের চার মাসে সাধারণত দাম তেমন বাড়ে না: রেখে দিলে লাভ কম, এখন বেচাই ভালো।', 'Prices do not usually rise much in the next four months: holding gains little, so selling now is reasonable.'),
    sell_fresh: T('এই ফসল বেশিদিন রাখা যায় না: তোলার পরপরই বেচুন, দামের ভালো মাসে রোপণ পরিকল্পনা করুন।', 'This crop does not keep: sell soon after picking, and plan planting for the better-price months.'),
    no_record: T('এ মাসে এই ফসলের দামের সরকারি রেকর্ড নেই।', 'There is no government price record for this crop in this month.'),
  }[timing?.advice ?? 'no_record'];

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      {/* Hero */}
      <section className="relative isolate min-h-[340px] overflow-hidden rounded-3xl bg-primary-900 text-white">
        <SellHeroFilm chips={money ? [
          { label: T(`${cropName} · সরকারি দাম`, `${cropName} · published price`), value: T(`৳${n(money.priceKg, 1)}/কেজি`, `৳${n(money.priceKg, 1)}/kg`) },
          { label: T('উৎপাদন খরচ', 'Cost of growing'), value: T(`৳${n(money.costKg, 1)}/কেজি`, `৳${n(money.costKg, 1)}/kg`) },
          ...(timing?.bestMonth ? [{ label: T('দাম সাধারণত বেশি', 'Usually best price'), value: T(MONTHS.bn[timing.bestMonth - 1], MONTHS.en[timing.bestMonth - 1]) }] : []),
        ] : []} />
        <div className="relative max-w-2xl p-6 pb-16 sm:p-9 sm:pb-16">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[12.5px] font-bold uppercase tracking-[0.12em]"><Store size={14} />{T('ফসল বিক্রি', 'Sell my crop')}</p>
          <h1 className="mt-3 text-[28px] font-bold leading-tight sm:text-[36px]">{T(`${greetName}, আপনার ফসলের ন্যায্য দাম জানুন, তারপর বেচুন`, `${greetName}, know your crop’s fair price, then sell`)}</h1>
          <p className="mt-2 text-[15.5px] leading-7 text-white/85">{T('সরকারি দামের রেকর্ড, আপনার উৎপাদন খরচ, কোন মাসে দাম সাধারণত বেশি — সব এক পাতায়। দাম ঠিক করেন আপনি।', 'Government price records, your cost of growing and the months prices are usually higher, on one page. You set the price.')}</p>
          {typeof window !== 'undefined' && 'speechSynthesis' in window && <button type="button" onClick={listen} className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[15px] font-bold text-primary-900 shadow">{speaking ? <Square size={16} /> : <Volume2 size={16} />}{speaking ? T('থামান', 'Stop') : T('শুনুন: আমার ফসলের হিসাব', 'Listen: my crop’s sums')}</button>}
          <button type="button" onClick={askChakra} className="ml-2 mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-[15px] font-bold text-white ring-1 ring-white/40 backdrop-blur">{<Bot size={16} />}{T('চক্রকে জিজ্ঞেস করুন', 'Ask Chakra')}</button>
        </div>
      </section>

      {/* Middlemen: gate offer vs carrying it to the hat, with the cited truck fare */}
      <DirectSaleCheck />

      <SectionNav label={T('পাতার অংশ', 'Page sections')} sections={SELL_PARTS.map((x) => ({ id: `sell-${x.id}`, label: T(x.bn, x.en) }))} />

      {otherRole && <Note tone="gold">{T('আপনি এখন কৃষক নন এমন অ্যাকাউন্টে ঢুকে আছেন। হিসাব সবই চলবে, তবে পোস্ট শুধু এই ফোনে থাকবে; সবার বাজারে পোস্ট দিতে কৃষকের অ্যাকাউন্ট লাগে। আপনার নিজের ডেস্ক: ', 'You are signed in with an account that is not a farmer’s. Every sum works, but posts stay on this phone; posting to the shared Bazar needs a farmer account. Your own desk: ')}<Link className="font-bold underline" to={`/desk/${DESK_OF[otherRole] ?? 'coop'}`}>{T('ফসলসেতু', 'FosolSetu')}</Link></Note>}

      {/* 1. Crop and amount */}
      <Card id="sell-crop" className="scroll-mt-32 p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-[14px] text-white">{n(1)}</span>{T('কোন ফসল, কতটা', 'Which crop, how much')}</h2>
        <div role="radiogroup" aria-label={T('ফসল', 'Crop')} className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {SELL_CROPS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={crop === id} onClick={() => setCrop(id)} className={`overflow-hidden rounded-2xl text-left ring-2 transition ${crop === id ? 'ring-primary-600 shadow-md' : 'ring-border hover:ring-primary-300'}`}>
              <CropTile id={id} className="h-24 w-full" />
              <span className="block px-3 py-2 text-[14.5px] font-bold">{L(RABI_CROPS[id]?.name ?? { bn: id, en: id })}{id === planned && <span className="ml-1 rounded-full bg-primary-100 px-1.5 text-[11px] text-primary-800">{T('আপনার পরিকল্পনা', 'your plan')}</span>}<span className="block text-[12.5px] font-semibold text-muted">৳{n(cropMoney(id)?.priceKg ?? 0, 1)}/{T('কেজি', 'kg')}</span></span>
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-[13.5px] font-semibold">{T('পরিমাণ', 'Quantity')}<div className="flex gap-2"><Input type="number" min="1" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} /><Select aria-label={T('একক', 'Unit')} value={unit} onChange={(e) => setUnit(e.target.value)}><option value="kg">{T('কেজি', 'kg')}</option><option value="maund">{T('মণ', 'maund')}</option></Select></div></label>
          <label className="text-[13.5px] font-semibold">{T('আপনার চাওয়া দাম (৳/কেজি)', 'Your asking price (৳/kg)')}<Input type="number" min="0.5" step="0.5" inputMode="decimal" value={ask} onChange={(e) => setAsk(e.target.value)} /></label>
          <label className="text-[13.5px] font-semibold">{T('কবে প্রস্তুত', 'Ready on')}<Input type="date" value={readyOn} onChange={(e) => setReadyOn(e.target.value)} /></label>
        </div>
        {suggested != null && <p className="mt-2 text-[13px] text-muted">{T(`শুরুর প্রস্তাব ৳${n(suggested, 1)}/কেজি: প্রকাশিত কৃষকের দাম, এ মাসের সাধারণ ওঠানামা অনুযায়ী, খরচের নিচে কখনো নয়।`, `Suggested start ৳${suggested}/kg: the published farm-gate price moved by this month’s usual swing, never below the cost of growing.`)} <Tags list={['RULE']} /> {unit === 'maund' && T(`১ মণ = ${n(MAUND_KG, 2)} কেজি।`, `1 maund = ${MAUND_KG} kg.`)}</p>}
      </Card>

      {/* 2. Worth */}
      {money && sums && (
        <Card id="sell-worth" className="scroll-mt-32 p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-[14px] text-white">{n(2)}</span>{T('কত পাবেন', 'What it is worth')}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <Stat icon={Scale} label={T('ওজন', 'Weight')} value={T(`${n(sums.kg)} কেজি`, `${n(sums.kg)} kg`)} sub={T(`প্রায় ${n(sums.maund, 1)} মণ`, `about ${n(sums.maund, 1)} maund`)} tags={['OWN']} />
            <Stat icon={Coins} label={T('বিক্রি', 'Sale')} value={`৳${n(sums.gross)}`} sub={T(`৳${n(sums.priceKg, 1)}/কেজি`, `৳${n(sums.priceKg, 1)}/kg`)} tags={['OWN', 'RULE']} />
            <Stat icon={Package} label={T('উৎপাদন খরচ', 'Cost of growing')} value={`৳${n(sums.cost)}`} sub={T(`৳${n(money.costKg, 1)}/কেজি`, `৳${n(money.costKg, 1)}/kg`)} tags={['RECORD', 'RULE']} />
            <Stat icon={sums.profit >= 0 ? TrendingUp : TrendingDown} label={T('লাভ', 'Profit')} value={`${sums.profit < 0 ? '−' : ''}৳${n(Math.abs(sums.profit))}`} sub={T('খরচ বাদে', 'after cost')} tone={sums.profit >= 0 ? 'ok' : 'warn'} tags={['RULE']} />
          </div>
          {sums.belowCost && <Note tone="warn" className="mt-3"><AlertTriangle size={15} className="mr-1 inline" />{T(`এই দাম (৳${n(sums.priceKg, 1)}) প্রকাশিত উৎপাদন খরচের (৳${n(money.costKg, 1)}/কেজি) নিচে: এতে লোকসান।`, `This price (৳${sums.priceKg}) is below the published cost of growing (৳${money.costKg}/kg): it sells at a loss.`)}</Note>}
          <ul className="mt-3 space-y-1 text-[13px] text-muted">
            <li>{T('কৃষকের দাম', 'Farm-gate price')}: <b className="text-ink">৳{n(money.priceKg, 2)}/{T('কেজি', 'kg')}</b> · {L(money.priceWhat)}{withYear(money.priceWhat, money.priceYear, lang)} <a href={money.priceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">{T('উৎস', 'source')}<ExternalLink size={11} /></a> <Tags list={['RECORD']} /></li>
            <li>{T('উৎপাদন খরচ', 'Cost of growing')}: <b className="text-ink">৳{n(money.costKg, 2)}/{T('কেজি', 'kg')}</b> · {L(money.costWhat)}{withYear(money.costWhat, money.costYear, lang)} <a href={money.costUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">{T('উৎস', 'source')}<ExternalLink size={11} /></a> <Tags list={['RECORD']} /></li>
            <li>{T('দুটির বছর আলাদা হতে পারে; খরচ আপনার জমিতে আলাদা হবে।', 'The two may come from different years; your own field’s cost will differ.')}</li>
          </ul>
        </Card>
      )}

      {/* 3. When */}
      {timing && (
        <Card id="sell-when" className="scroll-mt-32 p-5">
          <h2 className="flex items-center gap-2 text-[18px] font-bold"><span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-[14px] text-white">{n(3)}</span><CalendarClock size={18} />{T('কখন বেচবেন', 'When to sell')}</h2>
          <Note tone={timing.advice === 'hold' ? 'gold' : 'info'} className="mt-3">
            {timing.vsUsual != null && <b>{T(`এ মাসে (${MONTHS.bn[month - 1]}) দাম সাধারণত বছরের গড়ের চেয়ে ${bnDigits(Math.abs(Math.round(timing.vsUsual * 100)))}% ${timing.vsUsual >= 0 ? 'বেশি' : 'কম'}। `, `This month (${MONTHS.en[month - 1]}) prices are usually ${Math.abs(Math.round(timing.vsUsual * 100))}% ${timing.vsUsual >= 0 ? 'above' : 'below'} the year’s usual. `)}</b>}
            {advice} <Tags list={['RECORD', 'RULE']} />
          </Note>
          {glutRow?.glut && (
            <div className={`mt-3 flex flex-wrap items-start gap-3 rounded-2xl p-3.5 text-[14px] ${RISK_STYLE[glutRow.glut.level]?.cls ?? ''}`}>
              <Users2 size={20} className="mt-0.5 shrink-0" />
              <span className="min-w-0 flex-1">
                <b>{T(`একসাথে তোলার ঝুঁকি: ${RISK_STYLE[glutRow.glut.level]?.bn}`, `Glut risk: ${RISK_STYLE[glutRow.glut.level]?.en}`)}</b>
                {' '}{T(`আপনার ইউনিয়নের ${n(Math.round(glutRow.glut.share * 100))}% জমিতে প্রতিবেশীরাও ${cropName} লাগিয়েছেন; আপনার তোলা প্রায় ${new Date(glutRow.hw.start).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' })}–${new Date(glutRow.hw.end).toLocaleDateString('bn-BD', { day: 'numeric', month: 'long' })}।`, `Neighbours grow ${cropName} on ${Math.round(glutRow.glut.share * 100)}% of your union’s land; your harvest is about ${new Date(glutRow.hw.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}–${new Date(glutRow.hw.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}.`)}
                {glutRow.glut.level !== 'Low' && ` ${T('অনেকে একই সপ্তাহে বেচলে দাম পড়ে: আগে ক্রেতা ঠিক করুন, সমিতিতে একসাথে বেচুন, বা রাখা যায় এমন ফসল হলে পরে বেচুন।', 'When many sell in the same weeks prices fall: line up a buyer early, sell together through the co-op, or sell later if the crop keeps.')}`}
                {' '}<Tags list={['MODEL', 'DEMO', 'RULE']} />
              </span>
            </div>
          )}
          <div className="mt-4"><PriceSeason crop={crop} cropLabel={cropName} /></div>
          {timing.storable && sums && <HoldCalc crop={crop} month={month} priceKg={sums.priceKg} kg={sums.kg} />}
          <p className="mt-2 text-[12.5px] text-muted">{T(`কৃষি বিপণন অধিদপ্তরের মাসিক দাম, ${bnDigits(timing.years[0])}–${bnDigits(timing.years[1])}: অতীতের ধরন, ভবিষ্যতের দাম নয়।`, `DAM monthly prices, ${timing.years[0]}–${timing.years[1]}: the past pattern, not a forecast.`)}</p>
        </Card>
      )}

      {/* 4. Where */}
      <Card id="sell-where" className="scroll-mt-32 p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-[14px] text-white">{n(4)}</span>{T('কোথায় বেচবেন', 'Where to sell')}</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Way icon={Store} to="/bazar" title={T('বাজারে সরাসরি', 'Straight to buyers')} text={T('ছবিসহ পোস্ট দিন; যাচাই করা ক্রেতা দর দেন, আপনি নেন বা না করেন।', 'Post with a photo; checked buyers make offers, you accept or decline.')} />
          <Way icon={Users} to="/desk/coop" title={T('সমিতির মাধ্যমে', 'Through the co-op')} text={T('প্রতিবেশীদের ফসলের সাথে এক বড় লটে বেচুন; গ্রেড ও ওজন অনুযায়ী টাকা।', 'Sell in one big lot with neighbours’ crop; paid by grade and weight.')} />
          <Way icon={Snowflake} to="/desk/coldstore" title={T('হিমাগারে রেখে', 'Hold in a cold store')} text={timing?.storable ? T('দাম বাড়ার মাস পর্যন্ত রাখুন; গেটের ওজনে রসিদ পাবেন।', 'Keep it until the better months; you get a receipt on the gate weight.') : T('টমেটোর মতো পচনশীল ফসল বেশিদিন রাখা যায় না।', 'Perishable crops like tomato do not keep long.')} muted={!timing?.storable} />
          <Way icon={Truck} to="/desk/driver" title={T('এক ট্রাকে ভাগে', 'Share a truck')} text={T('একই পথের ছোট লট এক ট্রাকে; ভাড়া ওজন অনুযায়ী ভাগ।', 'Small lots going the same way on one truck; the fare shared by weight.')} />
        </div>
      </Card>

      {sums && <div id="sell-offer" className="scroll-mt-32"><OfferCheck crop={crop} askKg={sums.priceKg} kg={sums.kg} /></div>}

      {/* 5. The post */}
      <Card id="sell-post" className="scroll-mt-32 p-5">
        <h2 className="flex items-center gap-2 text-[18px] font-bold"><span className="grid h-7 w-7 place-items-center rounded-full bg-primary-700 text-[14px] text-white">{n(5)}</span>{T('বিক্রির পোস্ট', 'Your sale post')}</h2>
        <div className="mt-3 grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            <label className="grid h-44 cursor-pointer place-items-center overflow-hidden rounded-2xl border-2 border-dashed border-primary-300 bg-primary-50 text-center text-[13.5px] font-semibold text-primary-800">
              {photo ? <img src={photo} alt={T('আপনার ফসলের ছবি', 'Your crop photo')} className="h-full w-full object-cover" /> : <span className="flex flex-col items-center gap-1.5 p-3"><Camera size={26} />{T('ফসলের ছবি তুলুন বা বাছুন', 'Take or choose a photo of your crop')}<span className="text-[12px] font-normal text-muted">{T('ছবিসহ পোস্টে ক্রেতা বেশি আসে', 'Posts with a photo get more buyers')}</span></span>}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={pick} />
            </label>
            <label className="block text-[13.5px] font-semibold">{T('নোট (জাত, মান, কোথা থেকে নিতে হবে)', 'Note (variety, quality, where to collect)')}<Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            {msg && <Note tone="warn">{msg}</Note>}
            {shared
              ? <Note tone="ok">{T('আপনার যাচাই করা কৃষক অ্যাকাউন্ট থেকে পোস্টটি সবার বাজারে যাবে।', 'The post goes to the shared Bazar from your checked farmer account.')}</Note>
              : <Note tone="gold"><Smartphone size={14} className="mr-1 inline" />{T('এখন পোস্ট এই ফোনেই থাকবে, বাজারে যাবে না। সবার বাজারে দিতে নিজের কৃষক অ্যাকাউন্টে সাইন ইন করুন; ততক্ষণ নিচের বার্তাটি ক্রেতাদের পাঠাতে পারেন।', 'For now the post stays on this phone, not on the Bazar. Sign in to your own farmer account to post to the shared Bazar; meanwhile you can send the message below to buyers.')} {!me && <Link to="/login" className="inline-flex items-center gap-1 font-bold underline"><LogIn size={13} />{T('সাইন ইন', 'Sign in')}</Link>}</Note>}
            <Button loading={busy} disabled={!sums || !(Number(ask) > 0)} onClick={post}><Send size={16} />{shared ? T('বাজারে দিন', 'Post to the Bazar') : T('এই ফোনে রাখুন', 'Keep on this phone')}</Button>
          </div>
          <div className="space-y-3">
            <p className="text-[13px] font-bold uppercase tracking-wide text-muted">{T('ক্রেতা যেমন দেখবেন', 'What buyers see')}</p>
            <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-border">
              {photo ? <img src={photo} alt="" className="h-40 w-full object-cover" /> : <CropTile id={crop} className="h-40 w-full" />}
              <div className="p-4">
                <div className="flex items-center gap-2"><h3 className="text-[18px] font-bold">{cropName}</h3><span className="ml-auto font-bold text-primary-800">৳{n(sums?.priceKg ?? 0, 1)}/{T('কেজি', 'kg')}</span></div>
                <p className="text-[14px]">{sums && T(`${n(sums.kg)} কেজি (প্রায় ${n(sums.maund, 1)} মণ)`, `${n(sums.kg)} kg (about ${n(sums.maund, 1)} maund)`)}{place && ` · ${place}`}</p>
                {note && <p className="mt-1 text-[13px] text-muted">“{note}”</p>}
                {!photo && <p className="mt-1 inline-flex items-center gap-1 text-[12px] text-muted"><ImageIcon size={12} />{T('ছবি যোগ করলে এখানে আপনার ফসল দেখাবে', 'Add a photo to show your own crop here')}</p>}
              </div>
            </div>
            <p className="text-[13px] font-bold uppercase tracking-wide text-muted">{T('এসএমএস / হোয়াটসঅ্যাপ বার্তা', 'SMS / WhatsApp message')}</p>
            <pre className="whitespace-pre-wrap rounded-xl bg-paper p-3 text-[13.5px] ring-1 ring-border">{message}</pre>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copy}>{copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}{copied ? T('কপি হয়েছে', 'Copied') : T('কপি করুন', 'Copy')}</Button>
              <Button variant="secondary" onClick={() => window.open(`sms:?body=${encodeURIComponent(message)}`, '_self')}><Smartphone size={16} />{T('এসএমএস', 'SMS')}</Button>
              <Button variant="secondary" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener')}><Send size={16} />WhatsApp</Button>
              {canShare && <Button variant="secondary" onClick={share}><Share2 size={16} />{photo ? T('ছবিসহ পাঠান', 'Share with photo') : T('পাঠান', 'Share')}</Button>}
            </div>
          </div>
        </div>
      </Card>

      {list.length > 0 && (
        <Card id="sell-record" className="scroll-mt-32 p-5">
          <h2 className="text-[17px] font-bold">{T('আমার বিক্রির পোস্ট ও হিসাব', 'My sale posts and record')}</h2>
          {record.sold > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-4">
              <Mini label={T('বিক্রি হয়েছে', 'Sold')} value={T(`${n(record.sold)}টি পোস্ট · ${n(record.kg)} কেজি`, `${record.sold} posts · ${n(record.kg)} kg`)} />
              <Mini label={T('মোট আয়', 'Income')} value={`৳${n(record.income)}`} />
              <Mini label={T('খরচ বাদে লাভ', 'Profit after cost')} value={`${record.profit < 0 ? '−' : ''}৳${n(Math.abs(record.profit))}`} bad={record.profit < 0} />
              <Mini label={T('গড় দাম, সরকারি দামের তুলনায়', 'Average price vs published')} value={`৳${n(record.avgKg, 1)} (${record.vsPublished >= 0 ? '+' : '−'}${n(Math.abs(Math.round(record.vsPublished * 100)))}%)`} bad={record.vsPublished < 0} />
            </div>
          )}
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((x) => (
              <div key={x.id} className="overflow-hidden rounded-2xl ring-1 ring-border">
                {x.photo ? <img src={x.photo} alt="" className="h-28 w-full object-cover" /> : <CropTile id={x.crop} className="h-28 w-full" />}
                <div className="p-3 text-[13.5px]">
                  <p className="font-bold">{x.cropName} · ৳{n(x.priceKg, 1)}/{T('কেজি', 'kg')}</p>
                  <p>{T(`${n(x.kg)} কেজি`, `${n(x.kg)} kg`)} · {new Date(x.at).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB')}</p>
                  <p className={`mt-1 text-[12px] font-bold ${x.onBazar ? 'text-emerald-700' : 'text-amber-700'}`}>{x.onBazar ? T('বাজারে আছে', 'On the Bazar') : T('শুধু এই ফোনে', 'On this phone only')} <Tags list={['OWN']} /></p>
                  {x.sold ? (
                    <div className="mt-1 space-y-1">
                      <p className="inline-flex items-center gap-1 font-bold text-emerald-800"><BadgeCheck size={14} />{T(`বিক্রি: ${n(x.sold.kg)} কেজি × ৳${n(x.sold.priceKg, 1)}`, `Sold: ${n(x.sold.kg)} kg × ৳${n(x.sold.priceKg, 1)}`)}{x.sold.buyer && ` · ${x.sold.buyer}`}</p>
                      {x.sold.receipt && (
                        <>
                          <p className="flex items-center gap-1 text-[12px] text-muted"><ReceiptText size={13} />{x.sold.receipt.no} · <span className="font-mono">{x.sold.receipt.hash.slice(0, 10)}…</span> {receiptOk(x.sold.receipt) ? <span className="font-bold text-emerald-700">✓ {T('সিল ঠিক আছে', 'seal intact')}</span> : <span className="font-bold text-red-700">✗ {T('বদলানো হয়েছে', 'changed')}</span>}</p>
                          <div className="flex flex-wrap gap-1.5">
                            <Button variant="secondary" onClick={() => (canShare ? navigator.share({ text: receiptText(x.sold.receipt) }).catch(() => {}) : navigator.clipboard?.writeText(receiptText(x.sold.receipt)))}><Share2 size={14} />{T('রসিদ পাঠান', 'Send receipt')}</Button>
                            <Button variant="ghost" onClick={() => printReceipt(x.sold.receipt)}><Printer size={14} />{T('ছাপুন', 'Print')}</Button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2 flex flex-wrap items-end gap-1.5">
                      <label className="w-full text-[11.5px] font-semibold">{T('ক্রেতার নাম (ইচ্ছা করলে)', 'Buyer’s name (optional)')}<Input value={soldForm[x.id]?.buyer ?? ''} onChange={(e) => setSoldForm((f) => ({ ...f, [x.id]: { ...f[x.id], buyer: e.target.value } }))} /></label>
                      <label className="text-[11.5px] font-semibold">{T('পাওয়া দাম ৳/কেজি', 'Price got ৳/kg')}<Input className="w-24" type="number" min="0.5" step="0.5" placeholder={String(x.priceKg)} value={soldForm[x.id]?.price ?? ''} onChange={(e) => setSoldForm((f) => ({ ...f, [x.id]: { ...f[x.id], price: e.target.value } }))} /></label>
                      <label className="text-[11.5px] font-semibold">{T('কেজি', 'kg')}<Input className="w-24" type="number" min="1" placeholder={String(x.kg)} value={soldForm[x.id]?.kg ?? ''} onChange={(e) => setSoldForm((f) => ({ ...f, [x.id]: { ...f[x.id], kg: e.target.value } }))} /></label>
                      <Button variant="secondary" onClick={() => markSold(x)}><BadgeCheck size={14} />{T('বিক্রি হয়েছে', 'Mark sold')}</Button>
                    </div>
                  )}
                  <Button variant="ghost" className="mt-1" onClick={() => drop(x.id)}><Trash2 size={14} />{T('মুছুন', 'Remove')}</Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone, tags }) {
  return (
    <div className={`rounded-2xl p-4 ring-1 ${tone === 'warn' ? 'bg-red-50 ring-red-200' : tone === 'ok' ? 'bg-emerald-50 ring-emerald-200' : 'bg-white ring-border'}`}>
      <p className="flex items-center gap-1.5 text-[12.5px] font-bold uppercase tracking-wide text-muted"><Icon size={14} />{label}</p>
      <p className="mt-1 text-[22px] font-bold leading-tight">{value}</p>
      <p className="text-[12.5px] text-muted">{sub} {tags && <Tags list={tags} />}</p>
    </div>
  );
}

function Way({ icon: Icon, to, title, text, muted }) {
  return (
    <Link to={to} className={`group rounded-2xl p-4 ring-1 ring-border transition hover:bg-primary-50 hover:ring-primary-300 ${muted ? 'opacity-70' : ''}`}>
      <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary-700 text-white"><Icon size={18} /></span>
      <span className="mt-2 block text-[15px] font-bold">{title}</span>
      <span className="mt-0.5 block text-[13px] text-muted">{text}</span>
    </Link>
  );
}

// "Got an offer?": a buyer's price checked against the farmer's own cost, the published price and the ask.
function OfferCheck({ crop, askKg, kg }) {
  const { s, T } = useStore();
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  const [offer, setOffer] = useState('');
  const [qty, setQty] = useState('');
  const c = checkOffer(crop, { offerKg: offer, offerQtyKg: qty || kg, askKg });
  const pct = (v) => `${v >= 0 ? '+' : '−'}${n(Math.abs(Math.round(v * 100)))}%`;
  const say = c && {
    below_cost: [T('এই দামে লোকসান: উৎপাদন খরচের চেয়ে কম।', 'This price loses money: it is below the cost of growing.'), 'warn'],
    low: [T('প্রকাশিত কৃষকের দামের চেয়ে কম: দরাদরি করুন।', 'Below the published farm-gate price: worth bargaining.'), 'gold'],
    fair: [T('প্রকাশিত কৃষকের দামের সমান বা বেশি, তবে আপনার চাওয়ার চেয়ে কম।', 'At or above the published farm-gate price, but under your ask.'), 'info'],
    meets_ask: [T('আপনার চাওয়া দাম বা তার বেশি: ভালো দর।', 'Meets or beats your ask: a good offer.'), 'ok'],
  }[c.verdict];
  return (
    <Card className="p-5">
      <h2 className="flex items-center gap-2 text-[18px] font-bold"><Handshake size={18} />{T('দর পেয়েছেন? যাচাই করুন', 'Got an offer? Check it')}</h2>
      <p className="mt-1 text-[13.5px] text-muted">{T('ক্রেতা যে দাম বলেছেন তা লিখুন: খরচ, সরকারি দাম আর আপনার চাওয়ার সাথে মিলিয়ে দেখাবে, আর পাল্টা দাম প্রস্তাব করবে।', 'Type the price a buyer named: it is set against your cost, the published price and your ask, with a counter-offer.')}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-[13.5px] font-semibold">{T('ক্রেতার দাম (৳/কেজি)', 'Buyer’s price (৳/kg)')}<Input type="number" min="0.5" step="0.5" inputMode="decimal" value={offer} onChange={(e) => setOffer(e.target.value)} /></label>
        <label className="text-[13.5px] font-semibold">{T('কত কেজি নেবেন', 'How many kg')}<Input type="number" min="1" inputMode="decimal" placeholder={String(Math.round(kg))} value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      </div>
      {c && (
        <div className="mt-3 space-y-2">
          <Note tone={say[1]}><b>{say[0]}</b> <Tags list={['OWN', 'RULE']} /></Note>
          <div className="grid gap-2 text-[13.5px] sm:grid-cols-4">
            <Mini label={T('খরচের তুলনায়', 'vs cost of growing')} value={pct(c.vsCost)} bad={c.vsCost < 0} />
            <Mini label={T('সরকারি দামের তুলনায়', 'vs published price')} value={pct(c.vsPublished)} bad={c.vsPublished < 0} />
            {c.vsAsk != null && <Mini label={T('আপনার চাওয়ার তুলনায়', 'vs your ask')} value={pct(c.vsAsk)} bad={c.vsAsk < 0} />}
            {c.total != null && <Mini label={T('মোট / লাভ', 'Total / profit')} value={`৳${n(c.total)} / ${c.profit < 0 ? '−' : ''}৳${n(Math.abs(c.profit))}`} bad={c.profit < 0} />}
          </div>
          {c.counter != null && <p className="text-[14.5px]">{T('পাল্টা প্রস্তাব দিতে পারেন', 'You could counter at')}: <b className="text-[18px] text-primary-800">৳{n(c.counter, 1)}/{T('কেজি', 'kg')}</b> <span className="text-[12.5px] text-muted">{T('(ক্রেতার দাম আর আপনার চাওয়ার মাঝামাঝি, খরচের নিচে নয়)', '(halfway between the offer and your ask, never below cost)')}</span></p>}
        </div>
      )}
    </Card>
  );
}

function Mini({ label, value, bad }) {
  return <div className={`rounded-xl p-2.5 ring-1 ${bad ? 'bg-red-50 ring-red-200' : 'bg-emerald-50 ring-emerald-200'}`}><p className="text-[11.5px] font-bold uppercase tracking-wide text-muted">{label}</p><p className="font-bold">{value}</p></div>;
}

// "Sell now or store it?": the usual price pattern against the farmer's own storage, interest and loss.
function HoldCalc({ crop, month, priceKg, kg }) {
  const { s, T } = useStore();
  const n = (x, dp = 0) => num(x, s.lang, { dp });
  const t = sellTiming(crop, month);
  const options = [1, 2, 3, 4, 5, 6].map((k) => ((month - 1 + k) % 12) + 1).filter((m) => t.index[m - 1] != null);
  const [to, setTo] = useState(t.bestMonth ?? options[0]);
  const [store, setStore] = useState('0.5');
  const [rate, setRate] = useState('12');
  const [loss, setLoss] = useState('2');
  useEffect(() => { setTo(t.bestMonth ?? options[0]); }, [crop]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!options.length || t.nowIndex == null) return null;
  const r = holdVsSell(crop, { month, toMonth: Number(to), priceKg, kg, storeKgMonth: Number(store), interestYear: Number(rate) / 100, lossShare: Number(loss) / 100 });
  return (
    <div className="mt-4 rounded-2xl bg-paper p-4 ring-1 ring-border">
      <h3 className="flex items-center gap-2 text-[16px] font-bold"><Warehouse size={17} />{T('এখন বেচবেন, না রেখে পরে?', 'Sell now, or store it and sell later?')}</h3>
      <p className="mt-1 text-[13px] text-muted">{T('রাখার খরচ, সুদ আর গুদামে নষ্ট হওয়া আপনার নিজের হিসাবে লিখুন; পরের দাম অতীতের মাসিক ধরন থেকে, ভবিষ্যদ্বাণী নয়।', 'Put in your own storage cost, interest and loss in store; the later price follows the past monthly pattern, not a forecast.')}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <label className="text-[13px] font-semibold">{T('কোন মাসে বেচবেন', 'Sell in')}<Select value={to} onChange={(e) => setTo(Number(e.target.value))}>{options.map((m) => <option key={m} value={m}>{MONTHS[s.lang][m - 1]}</option>)}</Select></label>
        <label className="text-[13px] font-semibold">{T('রাখার খরচ (৳/কেজি/মাস)', 'Storage (৳/kg/month)')}<Input type="number" min="0" step="0.1" value={store} onChange={(e) => setStore(e.target.value)} /></label>
        <label className="text-[13px] font-semibold">{T('সুদ (% বছরে)', 'Interest (% a year)')}<Input type="number" min="0" step="1" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label className="text-[13px] font-semibold">{T('নষ্ট হবে (%)', 'Loss in store (%)')}<Input type="number" min="0" max="50" step="0.5" value={loss} onChange={(e) => setLoss(e.target.value)} /></label>
      </div>
      {r && (
        <div className="mt-3 space-y-2 text-[14px]">
          <div className="grid gap-2 sm:grid-cols-3">
            <Mini label={T('এখন বেচলে', 'Sell now')} value={`৳${n(r.nowTk)}`} />
            <Mini label={T(`${MONTHS.bn[to - 1]} মাসে বেচলে`, `Sell in ${MONTHS.en[to - 1]}`)} value={`৳${n(r.laterTk)} (৳${n(r.laterKg, 1)}/${T('কেজি', 'kg')})`} />
            <Mini label={T('রাখার খরচ + সুদ', 'Storage + interest')} value={`৳${n(r.storeTk + r.interestTk)}`} bad />
          </div>
          <Note tone={r.better === 'hold' ? 'ok' : 'gold'}>
            <b>{r.better === 'hold' ? T(`রেখে বেচলে প্রায় ৳${n(r.net)} বেশি`, `Storing gains about ৳${n(r.net)}`) : T(`রেখে বেচলে প্রায় ৳${n(Math.abs(r.net))} কম: এখন বেচাই ভালো`, `Storing loses about ৳${n(Math.abs(r.net))}: selling now is better`)}</b>
            {' '}{T(`(${n(r.months)} মাস, ${n(r.lossKg)} কেজি নষ্ট ধরে)। রাখার খরচ ৳${n(r.breakEvenStoreKgMonth, 2)}/কেজি/মাসের বেশি হলে রাখা লাভের নয়।`, `(${r.months} months, ${r.lossKg} kg lost). Storing stops paying above ৳${r.breakEvenStoreKgMonth}/kg a month.`)} <Tags list={['OWN', 'RECORD', 'RULE']} />
          </Note>
        </div>
      )}
    </div>
  );
}
