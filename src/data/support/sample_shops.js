// Sample shops for Krishi Dokan: invented, one per demo upazila, every name ends in "(নমুনা)/(sample)" and every
// price is a DEMO number typed for the demo, never a market price, except the four fertilisers whose price the government fixes. Real sellers sign up on /seller
// and type their own prices (OWN). No sample machine-hire listings: Agros has no owner register and invents no rates.
import { fertById, fertListing } from '../../engine/fertiliser.js';
import { BAG_KG } from './fertilisers.js';

const UPZ = ['godagari', 'dhamrai', 'sitakunda', 'dacope', 'bakerganj', 'gangachara', 'gowainghat'];
const SHOP = {
  godagari: ['বরেন্দ্র কৃষি ঘর', 'Barind Krishi Ghar'],
  dhamrai: ['বংশী বীজ ভান্ডার', 'Bangshi Seed Store'],
  sitakunda: ['পাহাড়তলি কৃষি সেবা', 'Paharatoli Krishi Sheba'],
  dacope: ['পশুর নদী এগ্রো', 'Pashur River Agro'],
  bakerganj: ['কীর্তনখোলা কৃষি বিতান', 'Kirtankhola Krishi Bitan'],
  gangachara: ['তিস্তা কৃষি ও মুদি', 'Teesta Krishi & Mudi'],
  gowainghat: ['সারি নদী কৃষি ঘর', 'Sari River Krishi Ghar'],
};
const NEXT = { godagari: ['tanore'], dhamrai: ['savar'], sitakunda: ['mirsharai'], dacope: ['batiaghata'], bakerganj: ['babuganj'], gangachara: ['kaunia'], gowainghat: ['jaintiapur'] };

export const SAMPLE_SELLERS = UPZ.map((u, i) => ({
  id: `SHOP-${u}`, sample: true, upazila: u, serves: NEXT[u], name: { bn: `${SHOP[u][0]} (নমুনা)`, en: `${SHOP[u][1]} (sample)` },
  phone: null, deliveryFee: 30 + (i % 3) * 10, freeOver: 1500, delivery: true, opens: '08:00', closes: '20:00',
  licences: { seed: { number: `DEMO-SD-${i + 1}`, checkedBy: 'sample office (DEMO)' }, fertiliser: { number: `DEMO-FD-${i + 1}`, checkedBy: 'sample office (DEMO)' }, pesticide: i % 2 ? { number: `DEMO-PR-${i + 1}` } : null },
}));

// [category, bn, en, unit, demo price, stock, label field, label value, crop id for the picture]
const ITEMS = [
  ['seed', 'বোরো ধানের বীজ', 'Boro rice seed', 'kg', 75, 80, 'variety', 'BRRI dhan89', 'rice'],
  ['seed', 'আমন ধানের বীজ', 'Aman rice seed', 'kg', 70, 60, 'variety', 'BRRI dhan87', 'rice'],
  ['seed', 'আলুর বীজ', 'Seed potato', 'kg', 55, 200, 'variety', 'BARI Alu-7 (Diamant)', 'potato'],
  ['seed', 'সরিষার বীজ', 'Mustard seed', 'kg', 180, 40, 'variety', 'BARI Sarisha-14', 'mustard'],
  ['seed', 'ভুট্টার বীজ', 'Maize seed', 'kg', 420, 30, 'variety', 'BARI Hybrid Bhutta-9', 'maize'],
  ['seed', 'মসুর ডালের বীজ', 'Lentil seed', 'kg', 160, 25, 'variety', 'BARI Masur-8', 'lentil'],
  ['fertiliser', 'ইউরিয়া', 'Urea', 'kg', 30, 900, 'grade', 'N 46%', null],
  ['fertiliser', 'টিএসপি', 'TSP', 'kg', 32, 500, 'grade', 'P₂O₅ 46%', null],
  ['fertiliser', 'এমওপি (পটাশ)', 'MoP (potash)', 'kg', 24, 500, 'grade', 'K₂O 60%', null],
  ['fertiliser', 'জিপসাম', 'Gypsum', 'kg', 18, 300, 'grade', 'S 18%', null],
  ['protect', 'মাজরা পোকার ওষুধ', 'Stem borer control', 'ml', 3, 2000, 'ingredient', 'Chlorantraniliprole 18.5% SC', null],
  ['protect', 'ছত্রাকনাশক', 'Fungicide', 'g', 2, 3000, 'ingredient', 'Tricyclazole 75% WP', null],
  ['organic', 'ভার্মি কম্পোস্ট', 'Vermicompost', 'kg', 15, 600, null, null, null],
  ['tools', 'হাত স্প্রেয়ার ১৬ লিটার', 'Knapsack sprayer 16 L', 'piece', 1450, 8, null, null, null],
  ['tools', 'কাস্তে', 'Sickle', 'piece', 180, 30, null, null, null],
  ['irrigation', 'সেচের পাইপ ১০০ ফুট', 'Irrigation pipe 100 ft', 'piece', 2200, 6, null, null, null],
  ['feed', 'মাছের খাবার (ভাসমান)', 'Fish feed (floating)', 'kg', 62, 400, null, null, null],
  ['feed', 'গরুর দানাদার খাদ্য', 'Cattle feed', 'kg', 48, 300, null, null, null],
  ['grocery', 'মোটা চাল', 'Coarse rice', 'kg', 55, 500, null, null, 'rice'],
  ['grocery', 'মসুর ডাল', 'Lentils', 'kg', 110, 150, null, null, 'lentil'],
  ['grocery', 'সয়াবিন তেল', 'Soybean oil', 'litre', 170, 120, null, null, null],
  ['grocery', 'পেঁয়াজ', 'Onion', 'kg', 70, 200, null, null, 'onion'],
  ['grocery', 'আলু', 'Potato', 'kg', 30, 300, null, null, 'potato'],
  ['grocery', 'লবণ', 'Salt', 'kg', 40, 200, null, null, null],
  ['grocery', 'চিনি', 'Sugar', 'kg', 130, 100, null, null, null],
  ['home', 'সাবান', 'Bath soap', 'piece', 45, 200, null, null, null],
  ['home', 'কেরোসিন', 'Kerosene', 'litre', 120, 80, null, null, null],
  ['home', 'এলইডি বাল্ব', 'LED bulb', 'piece', 150, 40, null, null, null],
];

// Fertiliser: the four with a government price are sold at exactly that price; the others carry a DEMO price.
const FERT = [['urea', 1800], ['urea', 24, 'bag'], ['tsp', 700], ['dap', 1100], ['dap', 12, 'bag'], ['mop', 900], ['gypsum', 400, 'kg', 15], ['znso4_mono', 40, 'kg', 210], ['boric_acid', 25, 'kg', 260], ['mixed', 300, 'kg', 34]];
const fertOfShop = (s, si) => FERT.filter((_, k) => k < 7 || (k + si) % 3).map(([fert, stock, unit = 'kg', demo]) => ({
  ...fertListing({ fert, unit, price: (fertById(fert).price ?? demo) * (unit === 'bag' ? BAG_KG : 1), stock: Math.max(5, stock - si * (unit === 'bag' ? 1 : 10)), grade: 'N 12%, P₂O₅ 15%, K₂O 20%, S 6%' }),
  id: `${s.id}-fert-${fert}${unit === 'bag' ? '-bag' : ''}`, sellerId: s.id, sample: true, crop: null,
}));

export const SAMPLE_LISTINGS = SAMPLE_SELLERS.flatMap((s, si) => ITEMS
  .filter((_, k) => (k + si) % 4 !== 0 || k < 2)          // each sample shop carries most, not all, items
  .map((it, k) => {
    if (it[0] === 'fertiliser') return null;   // sold from FERT below; the old rows stay so the other items keep their ids
    const [category, bn, en, unit, price, stock, labelKey, labelVal, crop] = it;
    const l = { id: `${s.id}-${k}`, sellerId: s.id, sample: true, category, name: { bn, en }, unit, price: price + ((si * 3 + k) % 5), stock, crop };
    if (labelKey) l[labelKey] = labelVal;
    if (category === 'protect' && !s.licences.pesticide) return null;
    return l;
  }).filter(Boolean).concat(fertOfShop(s, si)));
