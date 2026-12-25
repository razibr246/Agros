// The fertilisers Krishi Dokan sells, and the rules of selling them. The government fixes what a farmer pays for four of
// them; those prices are read from the ministry's and BADC's own pages every day (scripts/fetch/fert-prices.mjs). The rest
// have no government retail price.
import FERT_PRICES from '../market/fert_prices.json' with { type: 'json' };
import { BARC_FERT_PRICE, FERTILIZER_GRADES } from '../../engine/barcFrg2024.js';

export const FERT_CHECKED = FERT_PRICES.checked;
export const FERT_SINCE = FERT_PRICES.since;
export const BAG_KG = 50;
export const FERT_SOURCES = {
  price: { ...FERT_PRICES.sources.moa.name, url: FERT_PRICES.sources.moa.url },
  badc: { ...FERT_PRICES.sources.badc.name, url: FERT_PRICES.sources.badc.url },
  policy: { bn: 'সার ডিলার নিয়োগ ও বিতরণ নীতিমালা ২০২৬ (২৭ আগস্ট ২০২৬), সংবাদ অনুযায়ী', en: 'Fertiliser dealer and distribution policy 2026 (27 August 2026), as reported', url: 'https://www.dinajpurtv.com/agricultural-news/45709' },
  law: { bn: 'সার (ব্যবস্থাপনা) আইন ২০০৬, ধারা ৮(১)', en: 'Fertiliser (Management) Act 2006, s.8(1)', url: 'https://bdlaws.minlaw.gov.bd/act-934/section-26880.html' },
  dose: { bn: 'বিএআরসি সার সুপারিশ নির্দেশিকা ২০২৪', en: 'BARC Fertilizer Recommendation Guide 2024' },
};
const G = FERTILIZER_GRADES;
// `price`: the fixed farmer price in taka a kg, null where the government sets none. `short`, `colour`: the drawn sack.
export const FERTILISERS = [
  { id: 'urea', bn: 'ইউরিয়া', en: 'Urea', short: 'N', gives: { bn: 'নাইট্রোজেন', en: 'nitrogen' }, grade: 'N 46%', price: BARC_FERT_PRICE.urea, colour: '#2f7d4f', words: /ইউরিয়া|ইউরিয়া|\burea\b/i },
  { id: 'tsp', bn: 'টিএসপি', en: 'TSP', short: 'P', gives: { bn: 'ফসফরাস', en: 'phosphorus' }, grade: 'P₂O₅ 46%', price: BARC_FERT_PRICE.tsp, colour: '#6b5a48', words: /টিএসপি|\btsp\b/i },
  { id: 'dap', bn: 'ডিএপি', en: 'DAP', short: 'N+P', gives: { bn: 'নাইট্রোজেন ও ফসফরাস', en: 'nitrogen and phosphorus' }, grade: 'N 18%, P₂O₅ 46%', price: BARC_FERT_PRICE.dap, colour: '#8a6d1f', words: /ডিএপি|\bdap\b/i },
  { id: 'mop', bn: 'এমওপি (পটাশ)', en: 'MoP (potash)', short: 'K', gives: { bn: 'পটাশ', en: 'potassium' }, grade: 'K₂O 60%', price: BARC_FERT_PRICE.mop, colour: '#b0432f', words: /এমওপি|পটাশ|\bmop\b|potash/i },
  { id: 'gypsum', bn: 'জিপসাম', en: 'Gypsum', short: 'S', gives: { bn: 'সালফার', en: 'sulphur' }, grade: `S ${G.gypsum.S * 100}%`, price: null, colour: '#5f7f8f', words: /জিপসাম|gypsum/i },
  { id: 'znso4_mono', bn: 'জিংক সালফেট (মনো)', en: 'Zinc sulphate (mono)', short: 'Zn', gives: { bn: 'দস্তা', en: 'zinc' }, grade: `Zn ${G.znso4_mono.Zn * 100}%`, price: null, colour: '#56639a', words: /জিংক|দস্তা|zinc/i },
  { id: 'boric_acid', bn: 'বরিক এসিড', en: 'Boric acid', short: 'B', gives: { bn: 'বোরন', en: 'boron' }, grade: `B ${G.boric_acid.B * 100}%`, price: null, colour: '#7a5a93', words: /বরিক|বোরন|boric|boron/i },
  { id: 'mixed', bn: 'মিশ্র সার (এনপিকেএস)', en: 'Mixed fertiliser (NPKS)', short: 'NPKS', gives: { bn: 'বস্তায় লেখা উপাদান', en: 'what the bag says' }, grade: '', price: null, colour: '#3f6f8f', words: /মিশ্র|এনপিকে|npk|mixed/i },
];
