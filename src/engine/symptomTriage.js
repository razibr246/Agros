// Bilingual 28-Crop Bangladesh Dictionary & Anti-Hallucination Symptom Triage Engine.
// Adapted from agro-ai/Onkur's nlp_intake.py for Agros:
// - Recognizes Bangla, Banglish, and English crop names, plant parts, and vague symptom words.
// - Blocks chemical guesswork on brief unconfirmed text symptoms and recommends a Crop Doctor photo scan.

export const BD_CROP_DICTIONARY = [
  { id: 'brinjal', label: { bn: 'বেগুন', en: 'Brinjal' }, tokens: ['বেগুন', 'বেগুনের', 'বেগুনগাছ', 'brinjal', 'eggplant', 'aubergine', 'begun', 'beguner'] },
  { id: 'banana', label: { bn: 'কলা', en: 'Banana' }, tokens: ['কলা', 'কলার', 'কলাগাছ', 'banana', 'kola', 'kolar'] },
  { id: 'potato', label: { bn: 'আলু', en: 'Potato' }, tokens: ['আলু', 'আলুর', 'আলুগাছ', 'potato', 'potatoes', 'alu', 'aloor', 'alugach'] },
  { id: 'rice', label: { bn: 'ধান', en: 'Rice (Paddy)' }, tokens: ['ধান', 'ধানের', 'ধানগাছ', 'বোরো', 'আমন', 'আউশ', 'rice', 'paddy', 'dhan', 'dhaner', 'boro', 'aman', 'aus'] },
  { id: 'wheat', label: { bn: 'গম', en: 'Wheat' }, tokens: ['গম', 'গমের', 'গমগাছ', 'wheat', 'gom', 'gomer'] },
  { id: 'maize', label: { bn: 'ভুট্টা', en: 'Maize' }, tokens: ['ভুট্টা', 'ভুট্টার', 'maize', 'corn', 'vutta', 'bhutta'] },
  { id: 'tomato', label: { bn: 'টমেটো', en: 'Tomato' }, tokens: ['টমেটো', 'টমেটোর', 'tomato', 'tometo'] },
  { id: 'chilli', label: { bn: 'মরিচ', en: 'Chilli' }, tokens: ['মরিচ', 'মরিচের', 'কাঁচামরিচ', 'chilli', 'chili', 'pepper', 'morich', 'moricher'] },
  { id: 'onion', label: { bn: 'পেঁয়াজ', en: 'Onion' }, tokens: ['পেঁয়াজ', 'পেঁয়াজের', 'পিয়াজ', 'পেয়াজ', 'onion', 'peyaj', 'peyajer'] },
  { id: 'garlic', label: { bn: 'রসুন', en: 'Garlic' }, tokens: ['রসুন', 'রসুনের', 'garlic', 'roshun'] },
  { id: 'ginger', label: { bn: 'আদা', en: 'Ginger' }, tokens: ['আদা', 'আদার', 'ginger', 'ada'] },
  { id: 'cucumber', label: { bn: 'শসা', en: 'Cucumber' }, tokens: ['শসা', 'শসার', 'শশা', 'cucumber', 'shosha'] },
  { id: 'bottle_gourd', label: { bn: 'লাউ', en: 'Bottle Gourd' }, tokens: ['লাউ', 'লাউয়ের', 'bottle gourd', 'lau'] },
  { id: 'pumpkin', label: { bn: 'মিষ্টি কুমড়া', en: 'Pumpkin' }, tokens: ['মিষ্টি কুমড়া', 'মিষ্টিকুমড়া', 'কুমড়া', 'pumpkin', 'kumra'] },
  { id: 'cabbage', label: { bn: 'বাঁধাকপি', en: 'Cabbage' }, tokens: ['বাঁধাকপি', 'বাঁধাকপির', 'cabbage', 'badhakopi'] },
  { id: 'cauliflower', label: { bn: 'ফুলকপি', en: 'Cauliflower' }, tokens: ['ফুলকপি', 'ফুলকপির', 'cauliflower', 'phulkopi'] },
  { id: 'beans', label: { bn: 'শিম', en: 'Beans' }, tokens: ['শিম', 'শিমের', 'bean', 'beans', 'shim'] },
  { id: 'jute', label: { bn: 'পাট', en: 'Jute' }, tokens: ['পাট', 'পাটের', 'jute', 'pat'] },
  { id: 'mustard', label: { bn: 'সরিষা', en: 'Mustard' }, tokens: ['সরিষা', 'সরিষার', 'সরষে', 'mustard', 'sorisha'] },
  { id: 'mango', label: { bn: 'আম', en: 'Mango' }, tokens: ['আম', 'আমের', 'আমগাছ', 'mango', 'mangoes', 'amer'] },
  { id: 'guava', label: { bn: 'পেয়ারা', en: 'Guava' }, tokens: ['পেয়ারা', 'পেয়ারা', 'guava', 'peyara'] },
  { id: 'papaya', label: { bn: 'পেঁপে', en: 'Papaya' }, tokens: ['পেঁপে', 'পেপে', 'papaya', 'pepe'] },
  { id: 'lemon', label: { bn: 'লেবু', en: 'Lemon' }, tokens: ['লেবু', 'লেবুর', 'lemon', 'lime', 'lebu'] },
  { id: 'jackfruit', label: { bn: 'কাঁঠাল', en: 'Jackfruit' }, tokens: ['কাঁঠাল', 'কাঁঠালের', 'jackfruit', 'kathal'] },
  { id: 'litchi', label: { bn: 'লিচু', en: 'Litchi' }, tokens: ['লিচু', 'লিচুর', 'litchi', 'lychee', 'lichu'] },
  { id: 'watermelon', label: { bn: 'তরমুজ', en: 'Watermelon' }, tokens: ['তরমুজ', 'watermelon', 'tormuj'] },
  { id: 'betel', label: { bn: 'পান', en: 'Betel Leaf' }, tokens: ['পান', 'পানের', 'পানপাতা', 'betel', 'betel leaf'] },
  { id: 'tea', label: { bn: 'চা', en: 'Tea' }, tokens: ['চা', 'চায়ের', 'চাবাগান', 'tea'] },
];

const PART_TOKENS = [
  { id: 'leaf', label: { bn: 'পাতা', en: 'Leaf' }, tokens: ['পাতা', 'পাতায়', 'পাতার', 'pata', 'patai', 'patay', 'leaf', 'leaves'] },
  { id: 'fruit', label: { bn: 'ফল', en: 'Fruit' }, tokens: ['ফল', 'ফলে', 'ফলের', 'fol', 'fruit', 'tuber'] },
  { id: 'stem', label: { bn: 'কাণ্ড', en: 'Stem' }, tokens: ['কাণ্ড', 'ডগা', 'কান্ড', 'stem', 'stalk', 'doga', 'kando'] },
  { id: 'root', label: { bn: 'শিকড় / গোড়া', en: 'Root / base' }, tokens: ['শিকড়', 'গোড়া', 'root', 'roots', 'gora', 'shikor'] },
];

const SYMPTOM_WORDS = [
  'দাগ', 'পচা', 'হলুদ', 'কুঁকড়ানো', 'শুকিয়ে', 'মরে', 'পোকা', 'ছত্রাক', 'মড়ক', 'ব্লাস্ট', 'ধসা', 'ফোস্কা',
  'daag', 'dag', 'pocha', 'holud', 'kunkrano', 'poka', 'morok', 'blast', 'dhosha',
  'spot', 'spots', 'blight', 'rot', 'yellow', 'curl', 'wilt', 'pest', 'fungus', 'mildew', 'hole', 'rust',
];

export const CLARIFY_CHIPS = [
  { id: 'dark_wet', bn: 'পানিভেজা কালচে দাগ', en: 'Dark water-soaked spots' },
  { id: 'ring_dry', bn: 'গোল শুকনো বলয়াকার দাগ', en: 'Dry concentric ring spots' },
  { id: 'yellow_leaf', bn: 'পাতা হলুদ হয়ে যাচ্ছে', en: 'Leaves turning yellow' },
  { id: 'pest_holes', bn: 'পোকা বা ছিদ্র দেখা যাচ্ছে', en: 'Visible insects or holes' },
];

function includesToken(lower, token) {
  const t = token.toLowerCase();
  if (/^[a-z\s]+$/.test(t)) {
    const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  }
  return lower.includes(t);
}

/**
 * Analyze free-text Bangla, Banglish, or English farmer input for anti-hallucination symptom triage.
 */
export function triageSymptomText(text = '') {
  const raw = String(text || '').trim();
  if (!raw) {
    return { crop: null, part: null, hasVisualSymptom: false, needsPhotoScan: false, allowChemicalGuess: true, clarifyChips: [] };
  }
  const lower = raw.toLowerCase();

  const crop = BD_CROP_DICTIONARY.find((c) => c.tokens.some((tok) => includesToken(lower, tok))) || null;
  const part = PART_TOKENS.find((p) => p.tokens.some((tok) => includesToken(lower, tok))) || null;
  const matchedSymptoms = SYMPTOM_WORDS.filter((w) => includesToken(lower, w));
  const hasVisualSymptom = matchedSymptoms.length > 0;

  const isBrief = raw.split(/\s+/).length <= 8;
  const needsPhotoScan = hasVisualSymptom && (isBrief || Boolean(crop));

  return {
    crop: crop ? { id: crop.id, label: crop.label } : null,
    part: part ? { id: part.id, label: part.label } : null,
    matchedSymptoms,
    hasVisualSymptom,
    needsPhotoScan,
    allowChemicalGuess: !needsPhotoScan,
    ctaRoute: '/farmer/doctor',
    clarifyChips: needsPhotoScan ? CLARIFY_CHIPS : [],
    advisory: needsPhotoScan
      ? {
          bn: 'শুধু লেখার লক্ষণ দেখে কোনো কীটনাশকের নাম বা মাত্রা বলা নিরাপদ নয়। সঠিক শনাক্তকরণের জন্য ক্রপ ডক্টরে একটি পরিষ্কার পাতার ছবি দিন।',
          en: 'It is not safe to guess a pesticide from a brief text symptom alone. Please scan a clear leaf photo in Crop Doctor first.',
        }
      : null,
  };
}
