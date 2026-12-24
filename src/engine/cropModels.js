// Phone-sized crop doctor models (tomato since 23 Dec 2026), trained by notebooks/local/run_doctor_crops.py on
// Kaggle and exported to public/models/doctor/<crop>_doctor.onnx + <crop>_labels.json. Pure (no ONNX, no DOM), so Node
// tests run it; src/ai/tomatoDoctor.js runs the network. [MODEL]
// Each model's record comes from src/data/models/colab/doctor_<crop>_results.json: its confidence cut-off was chosen
// on validation photos and its score measured once on held-back test photos from the same dataset (same places and
// cameras as training), so the page calls it a held-back test, never a field trial.

import { controlFor } from './diseaseControl.js';
import { isHealthyClass } from './doctorModel.js';
import { NEW_CROP_LIST, NEW_CROP_CLASS_NAMES, isNewCrop } from './newCropNames.js';

// Class folder (as run_doctor_crops.py names it) -> name shown, and the app's problem key (src/data/crop_problems.js)
// where one exists. A class missing here is shown by its folder name.
export const CROP_CLASS_NAMES = {
  ...NEW_CROP_CLASS_NAMES,
  wheat: {
    healthy: { bn: 'সুস্থ গম', en: 'Healthy wheat' },
    blast: { bn: 'গমের ব্লাস্ট', en: 'Wheat blast', key: 'wheat_blast' },
    brown_rust: { bn: 'পাতার মরিচা (বাদামি)', en: 'Leaf rust (brown rust)', key: 'leaf_rust' },
    yellow_rust: { bn: 'হলুদ মরিচা', en: 'Yellow (stripe) rust' },
    black_rust: { bn: 'কালো মরিচা (কাণ্ডের)', en: 'Black (stem) rust' },
    leaf_blight: { bn: 'পাতা ঝলসানো (বাইপোলারিস)', en: 'Leaf blight (Helminthosporium)', key: 'spot_blotch' },
    spot_blotch: { bn: 'পাতা ঝলসানো', en: 'Spot blotch', key: 'spot_blotch' },
    tan_spot: { bn: 'ট্যান দাগ', en: 'Tan spot' },
    septoria: { bn: 'সেপ্টোরিয়া পাতার দাগ', en: 'Septoria leaf blotch' },
    mildew: { bn: 'পাউডারি মিলডিউ', en: 'Powdery mildew' },
    powdery_mildew: { bn: 'পাউডারি মিলডিউ', en: 'Powdery mildew' },
    fusarium_head_blight: { bn: 'শিষ পচা (ফিউজেরিয়াম)', en: 'Fusarium head blight' },
    smut: { bn: 'আলগা ঝুল', en: 'Smut' },
    common_root_rot: { bn: 'গোড়া পচা', en: 'Common root rot' },
    aphid: { bn: 'জাব পোকা', en: 'Aphids' },
    mite: { bn: 'মাকড়', en: 'Mites' },
    stem_fly: { bn: 'কাণ্ডের মাছি', en: 'Stem fly' },
  },
  tomato: {
    healthy: { bn: 'সুস্থ টমেটো', en: 'Healthy tomato' },
    early_blight: { bn: 'আগাম ধসা', en: 'Early blight', key: 'early_blight' },
    late_blight: { bn: 'নাবি ধসা (মড়ক)', en: 'Late blight', key: 'late_blight' },
    leaf_mold: { bn: 'পাতার ছাতা', en: 'Leaf mould' },
    septoria_leaf_spot: { bn: 'সেপ্টোরিয়া পাতার দাগ', en: 'Septoria leaf spot' },
    bacterial_spot: { bn: 'ব্যাকটেরিয়াজনিত দাগ', en: 'Bacterial spot' },
    target_spot: { bn: 'টার্গেট দাগ', en: 'Target spot' },
    leaf_curl: { bn: 'পাতা কোঁকড়ানো ভাইরাস', en: 'Yellow leaf curl virus', key: 'leaf_curl' },
    mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' },
    spider_mites: { bn: 'মাকড় (লাল মাকড়)', en: 'Spider mites' },
    leaf_miner: { bn: 'পাতা সুড়ঙ্গকারী পোকা', en: 'Leaf miner' },
  },
  mustard: {
    healthy: { bn: 'সুস্থ সরিষা', en: 'Healthy mustard' },
    flea_beetle: { bn: 'ফ্লি বিটলের ক্ষতি', en: 'Flea beetle damage' },
    mild: { bn: 'ফ্লি বিটলের হালকা ক্ষতি', en: 'Flea beetle damage, mild' },
    moderate: { bn: 'ফ্লি বিটলের মাঝারি ক্ষতি', en: 'Flea beetle damage, moderate' },
    severe: { bn: 'ফ্লি বিটলের তীব্র ক্ষতি', en: 'Flea beetle damage, severe' },
    aphid: { bn: 'জাব পোকা', en: 'Aphids', key: 'aphid' },
    // learned only once someone adds real photos (AGROS_EXTRA_MUSTARD in run_doctor_crops.py): no open set has them
    white_rust: { bn: 'সাদা মরিচা', en: 'White rust', key: 'white_rust' },
    alternaria: { bn: 'পাতা ঝলসানো (অল্টারনারিয়া)', en: 'Alternaria blight', key: 'alternaria' },
  },
  lentil: {
    healthy: { bn: 'সুস্থ মসুর', en: 'Healthy lentil' },
    rust: { bn: 'মরিচা রোগ', en: 'Rust', key: 'lentil_rust' },
    ascochyta_blight: { bn: 'অ্যাসকোকাইটা ব্লাইট', en: 'Ascochyta blight' },
    powdery_mildew: { bn: 'পাউডারি মিলডিউ', en: 'Powdery mildew' },
  },
  rice: {
    healthy: { bn: 'সুস্থ ধান', en: 'Healthy rice' },
    blast: { bn: 'ব্লাস্ট', en: 'Blast', key: 'blast' },
    brown_spot: { bn: 'বাদামি দাগ', en: 'Brown spot' },
    narrow_brown_spot: { bn: 'সরু বাদামি দাগ', en: 'Narrow brown spot' },
    bacterial_leaf_blight: { bn: 'পাতা পোড়া (ব্যাকটেরিয়া)', en: 'Bacterial leaf blight' },
    leaf_scald: { bn: 'পাতার ফোসকা (লিফ স্ক্যাল্ড)', en: 'Leaf scald' },
    sheath_blight: { bn: 'খোল পোড়া', en: 'Sheath blight', key: 'sheath_blight' },
    tungro: { bn: 'টুংরো', en: 'Tungro' },
    leaf_folder: { bn: 'পাতা মোড়ানো পোকা', en: 'Leaf folder' },
    stripe_virus: { bn: 'স্ট্রাইপ ভাইরাস', en: 'Stripe virus' },
    // from Paddy Doctor (Tamil Nadu field photos)
    bacterial_leaf_streak: { bn: 'ব্যাকটেরিয়াজনিত পাতায় দাগ (লিফ স্ট্রিক)', en: 'Bacterial leaf streak' },
    bacterial_panicle_blight: { bn: 'ব্যাকটেরিয়াজনিত শীষ ঝলসানো', en: 'Bacterial panicle blight' },
    dead_heart: { bn: 'মরা ডিগ (মাজরা পোকার ক্ষতি)', en: 'Dead heart (stem borer damage)', key: 'stem_borer' },
    downy_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' },
    hispa: { bn: 'পামরি পোকা', en: 'Rice hispa' },
  },
  potato: {
    late_blight: { bn: 'আলুর নাবি ধসা (লেট ব্লাইট)', en: 'Late blight', key: 'late_blight' },
    bacterial: { bn: 'ব্যাকটেরিয়াজনিত রোগ', en: 'Bacterial disease' },
    fungal: { bn: 'ছত্রাকজনিত রোগ', en: 'Fungal disease' },
    viral: { bn: 'ভাইরাসজনিত রোগ', en: 'Viral disease' },
    nematode: { bn: 'কৃমি (নেমাটোড)', en: 'Nematode damage' },
    pest: { bn: 'পোকার আক্রমণ', en: 'Insect damage' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  maize: {
    common_rust: { bn: 'ভুট্টার মরিচা রোগ', en: 'Common rust' },
    gray_leaf_spot: { bn: 'ধূসর পাতা দাগ', en: 'Gray leaf spot' },
    leaf_blight: { bn: 'পাতা ঝলসানো (লিফ ব্লাইট)', en: 'Leaf blight' },
    maize_lethal_necrosis: { bn: 'ভুট্টার প্রাণঘাতী নেক্রোসিস (ভাইরাস)', en: 'Maize lethal necrosis (virus)' },
    maize_streak_virus: { bn: 'ভুট্টার স্ট্রিক ভাইরাস', en: 'Maize streak virus' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  mango: {
    anthracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' },
    bacterial_canker: { bn: 'ব্যাকটেরিয়াল ক্যাঙ্কার', en: 'Bacterial canker' },
    cutting_weevil: { bn: 'পাতা কাটা উইভিল', en: 'Cutting weevil' },
    die_back: { bn: 'আগা মরা (ডাই ব্যাক)', en: 'Die back' },
    gall_midge: { bn: 'গল মিজ', en: 'Gall midge' },
    powdery_mildew: { bn: 'পাউডারি মিলডিউ', en: 'Powdery mildew' },
    sooty_mould: { bn: 'শুটি মোল্ড (কালো ছাতা)', en: 'Sooty mould' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  banana: {
    sigatoka: { bn: 'সিগাটোকা (পাতার দাগ)', en: 'Sigatoka leaf spot' },
    cordana: { bn: 'কর্ডানা পাতা দাগ', en: 'Cordana leaf spot' },
    pestalotiopsis: { bn: 'পেস্টালোশিওপসিস পাতা দাগ', en: 'Pestalotiopsis leaf spot' },
    panama_wilt: { bn: 'পানামা রোগ (ঢলে পড়া)', en: 'Panama wilt' },
    moko: { bn: 'মোকো রোগ', en: 'Moko disease' },
    bract_mosaic_virus: { bn: 'ব্র্যাক্ট মোজাইক ভাইরাস', en: 'Bract mosaic virus' },
    insect_pest: { bn: 'পোকার আক্রমণ', en: 'Insect damage' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  eggplant: {
    leaf_spot: { bn: 'পাতার দাগ', en: 'Leaf spot' },
    mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' },
    little_leaf: { bn: 'ছোট পাতা রোগ', en: 'Little leaf' },
    white_mold: { bn: 'সাদা ছত্রাক', en: 'White mould' },
    wilt: { bn: 'ঢলে পড়া (উইল্ট)', en: 'Wilt' },
    insect_pest: { bn: 'পোকার আক্রমণ', en: 'Insect damage' },
    fruit_shoot_borer: { bn: 'ডগা ও ফল ছিদ্রকারী পোকা', en: 'Shoot and fruit borer' },
    phomopsis_blight: { bn: 'ফোমপসিস ব্লাইট (ফল পচা)', en: 'Phomopsis blight' },
    fruit_rot: { bn: 'ফল পচা (ভেজা পচা)', en: 'Fruit rot (wet rot)' },
    fruit_cracking: { bn: 'ফল ফেটে যাওয়া', en: 'Fruit cracking' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  chili: {
    leaf_curl: { bn: 'পাতা কোঁকড়ানো', en: 'Leaf curl' },
    leaf_spot: { bn: 'পাতার দাগ', en: 'Leaf spot' },
    whitefly: { bn: 'সাদা মাছি', en: 'Whitefly', key: 'whitefly' },
    yellowish: { bn: 'পাতা হলুদ হওয়া', en: 'Yellowing leaves' },
    healthy: { bn: 'সুস্থ', en: 'Healthy' },
  },
  // the harvested part, not the leaf (HARVEST below)
  tomatofruit: {
    healthy: { bn: 'সুস্থ টমেটো', en: 'Healthy fruit' },
    blossom_end_rot: { bn: 'ফলের নিচের দিক পচা (ব্লোজম ইন্ড রট)', en: 'Blossom end rot' },
    pest_damage: { bn: 'পোকায় ছিদ্র করা বা খাওয়া ফল', en: 'Fruit eaten or bored by insects' },
    bacterial_spot: { bn: 'ব্যাকটেরিয়াজনিত দাগ', en: 'Bacterial spot' },
    catface: { bn: 'বিকৃত ফল (ক্যাটফেস)', en: 'Misshapen fruit (catface)' },
  },
  potatotuber: {
    healthy: { bn: 'সুস্থ আলু', en: 'Healthy tuber' },
    common_scab: { bn: 'দাদ রোগ (স্ক্যাব)', en: 'Common scab' },
    black_scurf: { bn: 'কালো দাগ (স্কার্ফ)', en: 'Black scurf' },
    dry_rot: { bn: 'শুকনো পচা', en: 'Dry rot' },
    soft_rot: { bn: 'নরম পচা', en: 'Soft rot' },
    brown_rot: { bn: 'বাদামি পচা (ব্যাকটেরিয়া)', en: 'Brown rot' },
    blackleg: { bn: 'কালো পা রোগ', en: 'Blackleg' },
    pink_rot: { bn: 'গোলাপি পচা', en: 'Pink rot' },
    bruising: { bn: 'আঘাতে ভেতরে কালো দাগ', en: 'Blackspot bruising' },
  },
  pest: {
    rice_leaf_roller: { bn: 'পাতা মোড়ানো পোকা', en: 'Rice leaf roller' },
    rice_leaf_caterpillar: { bn: 'ধানের পাতা খাওয়া লেদা', en: 'Rice leaf caterpillar' },
    paddy_stem_maggot: { bn: 'ধানের কাণ্ডের মাছি', en: 'Paddy stem maggot' },
    stem_borer: { bn: 'মাজরা পোকা', en: 'Stem borer', key: 'stem_borer' },
    rice_gall_midge: { bn: 'গল মাছি', en: 'Rice gall midge' },
    rice_stemfly: { bn: 'কাণ্ডের মাছি', en: 'Rice stem fly' },
    brown_planthopper: { bn: 'বাদামি গাছফড়িং (কারেন্ট পোকা)', en: 'Brown planthopper', key: 'bph' },
    whitebacked_planthopper: { bn: 'সাদা-পিঠ গাছফড়িং', en: 'White-backed planthopper' },
    small_brown_planthopper: { bn: 'ছোট বাদামি গাছফড়িং', en: 'Small brown planthopper' },
    rice_water_weevil: { bn: 'পানির উইভিল', en: 'Rice water weevil' },
    green_leafhopper: { bn: 'সবুজ পাতাফড়িং', en: 'Green leafhopper' },
    thrips: { bn: 'থ্রিপস', en: 'Thrips' },
    rice_hispa_or_shell_pest: { bn: 'ধানের খোলস পোকা', en: 'Rice shell pest' },
    mole_cricket: { bn: 'উচ্চিংড়া', en: 'Mole cricket' },
    cutworm: { bn: 'কাটুই পোকা', en: 'Cutworm' },
    red_spider_mite: { bn: 'লাল মাকড়', en: 'Red spider mite' },
    corn_borer: { bn: 'ভুট্টার মাজরা', en: 'Corn borer' },
    armyworm: { bn: 'লেদা পোকা (আর্মিওয়ার্ম)', en: 'Armyworm' },
    aphid: { bn: 'জাব পোকা', en: 'Aphids', key: 'aphid' },
    flea_beetle: { bn: 'ফ্লি বিটল', en: 'Flea beetle' },
    cabbage_armyworm: { bn: 'বাঁধাকপির লেদা', en: 'Cabbage armyworm' },
    beet_armyworm: { bn: 'বিট আর্মিওয়ার্ম', en: 'Beet armyworm' },
    cabbage_butterfly: { bn: 'বাঁধাকপির প্রজাপতি (শুঁয়োপোকা)', en: 'Cabbage white butterfly' },
    whitefly: { bn: 'সাদা মাছি', en: 'Whitefly', key: 'whitefly' },
    fruit_fly: { bn: 'ফলের মাছি', en: 'Fruit fly' },
    spodoptera_litura: { bn: 'তামাকের লেদা পোকা', en: 'Tobacco cutworm (Spodoptera)' },
    leafhopper: { bn: 'পাতাফড়িং', en: 'Leafhopper' },
  },
};

// The app's crops -> the phone model that covers them (rice covers all three rice seasons).
export const MODEL_FOR = {
  boro: 'rice', aman: 'rice', aus: 'rice', rice: 'rice', wheat: 'wheat', mustard: 'mustard', lentil: 'lentil', tomato: 'tomato',
  potato: 'potato', maize: 'maize', mango: 'mango', banana: 'banana', eggplant: 'eggplant', chili: 'chili',
  ...Object.fromEntries(NEW_CROP_LIST.map((c) => [c.id, c.id])),
};

// The part a farmer harvests has a model of its own: a leaf model shown a fruit or a tuber names a leaf disease. The farmer
// says which part the photo shows (components/doctor/PhoneCropModel.jsx). Its id stands in for the crop wherever classes are read.
export const HARVEST = {
  tomato: { model: 'tomatofruit', part: { bn: 'টমেটো ফল', en: 'Tomato fruit' } },
  potato: { model: 'potatotuber', part: { bn: 'আলু (কন্দ)', en: 'Potato tuber' } },
};
/** The crop a model id belongs to: tomatofruit -> tomato; any other id is returned as it is. */
export const baseCrop = (id) => Object.keys(HARVEST).find((c) => HARVEST[c].model === id) ?? id;
export const isHarvest = (id) => baseCrop(id) !== id;

/**
 * A harvest model's answer. It was also taught 'other' (leaves, other produce, everyday things): when that is its first
 * guess the photo is not of this part, and no problem may be named; otherwise 'other' is left out of what is shown.
 */
export function harvestAnswer(res) {
  if (!res) return { notThis: false, res };
  if (res.ranked?.[0]?.id === 'other') return { notThis: true, res: null };
  const { other, ...probs } = res.probs ?? {};
  return { notThis: false, res: { ...res, ranked: (res.ranked ?? []).filter((r) => r.id !== 'other'), probs } };
}

// Crops with a phone photo model but no place in the rotation engine (engine/crops.js): offered on the Crop Doctor page
// for photos only.
export const PHOTO_MODEL_CROPS = [
  { id: 'potato', name: { bn: 'আলু', en: 'Potato' } }, { id: 'maize', name: { bn: 'ভুট্টা', en: 'Maize' } },
  { id: 'eggplant', name: { bn: 'বেগুন', en: 'Eggplant' } }, { id: 'chili', name: { bn: 'মরিচ', en: 'Chili' } },
  { id: 'mango', name: { bn: 'আম', en: 'Mango' } }, { id: 'banana', name: { bn: 'কলা', en: 'Banana' } },
  ...NEW_CROP_LIST,
];

// What each model cannot see, said beside every answer.
export const CROP_MODEL_LIMITS = {
  wheat: { bn: 'শুধু গমের রোগ-পোকার ছবি চেনে; অন্য উৎসের ছবিতে এর নিশ্চিত উত্তর ৮৭% ঠিক হয়েছে।', en: 'It knows wheat diseases and pests only; on photos from other sources its sure answers were right 87% of the time.' },
  mustard: {
    bn: 'ফ্লি বিটলের ক্ষতি আর জাব পোকা চেনে; জাব পোকার ছবি সরিষার নয়, অন্য গাছের (IP102)। অল্টারনারিয়া বা সাদা মরিচা চেনে না: এদের খোলা ছবির সেট নেই; লক্ষণ লিখে জানালে লক্ষণ মিলিয়ে দেখা হয়।',
    en: 'It knows flea beetle damage and aphids; the aphid photos are from other host plants (IP102), not mustard. It does not know Alternaria or white rust: no open photo set of them on mustard exists; describe the symptom in words and the symptom match checks it.',
  },
  tomato: { bn: 'টমেটো পাতার ১১টি অবস্থা চেনে; অন্য এলাকার মাঠের ছবিতে এর নিশ্চিত উত্তর ৫৯% ঠিক হয়েছে, তাই এটি শুধু সম্ভাব্য রোগ দেখায়।', en: 'It knows eleven tomato leaf conditions; on field photos from other places its sure answers were right 59% of the time, so it shows possibilities only.' },
  tomatofruit: { bn: 'শুধু টমেটো ফলের ছবি, পাতা নয়।', en: 'Photos of the tomato fruit only, not leaves.' },
  potatotuber: { bn: 'শুধু আলুর (কন্দের) ছবি, গাছ বা পাতা নয়; প্রশিক্ষণের ছবিগুলো প্লেট বা টেবিলে তোলা।', en: 'Photos of the potato itself only, not the plant; the training photos were taken on plates and tables.' },
  lentil: { bn: 'মসুরের চারটি অবস্থা চেনে।', en: 'It knows four lentil leaf conditions.' },
  rice: { bn: 'বাংলাদেশের ধানক্ষেতের ছবিতে শেখা; ধানের পাতার রোগ চেনে, পোকা নয়।', en: 'Trained on Bangladeshi rice field photos; it knows rice leaf diseases, not insects.' },
  potato: { bn: 'বাংলাদেশের মাঠের আলুর পাতার ছবিতে শেখা; অন্য খামারের ছবিতে এখনো মাপা হয়নি।', en: 'Trained on field photos of potato leaves from Bangladesh; not yet measured on photos from other farms.' },
  maize: { bn: 'ভুট্টার পাতার চারটি অবস্থা চেনে; অন্য খামারের ছবিতে এখনো মাপা হয়নি।', en: 'It knows four maize leaf conditions; not yet measured on photos from other farms.' },
  mango: { bn: 'অন্য উৎসের ছবিতে এর নিশ্চিত উত্তর ৭৩% ঠিক হয়েছে; তাই এটি শুধু সম্ভাব্য রোগ দেখায়।', en: 'On photos from another source its sure answers were right 73% of the time, so it shows possibilities only.' },
  banana: { bn: 'কলার পাতার রোগ চেনে; অন্য উৎসের ছবিতে এর নিশ্চিত উত্তর ৮২% ঠিক হয়েছে।', en: 'It knows banana leaf diseases; on photos from another source its sure answers were right 82% of the time.' },
  eggplant: { bn: 'মাত্র ৩৯২টি ছবিতে শেখা; বাংলাদেশের অন্য একটি ছবির সেটে নিশ্চিত উত্তর ৪৬% ঠিক হয়েছে।', en: 'Trained on only 392 photos; on another Bangladeshi photo set its sure answers were right 46% of the time.' },
  chili: { bn: 'মরিচ পাতার পাঁচটি অবস্থা চেনে; ইন্দোনেশিয়ার আলাদা ছবিতে এর নিশ্চিত উত্তর ৭৯% ঠিক হয়েছে।', en: 'It knows five chili leaf conditions; on separate photos from Indonesia its sure answers were right 79% of the time.' },
  ...Object.fromEntries(NEW_CROP_LIST.map((c) => [c.id, c.id === 'soybean'
    ? { bn: 'ব্রাজিলের একটি ছবির সেটে শেখা; বাংলাদেশের মাঠের ছবিতে মাপা হয়নি।', en: 'Trained on one photo set from Brazil; not measured on field photos from Bangladesh.' }
    : { bn: 'একটি ছবির সেটে শেখা; অন্য খামারের ছবিতে এখনো মাপা হয়নি।', en: 'Trained on one photo set; not yet measured on photos from other farms.' }])),
  pest: { bn: 'পোকাটির কাছের ছবি দিন; বাংলাদেশের মাঠ-ফসলের প্রধান পোকা চেনে (IP102)।', en: 'Use a close-up of the insect; it knows the main pests of Bangladesh field crops (IP102).' },
};

/** Fallback name for a class not in the table: "brown_rust" -> "Brown rust". */
export function prettyClass(id) {
  const s = String(id ?? '').replace(/[_-]+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

/** The class-name map readOut() needs for one crop's labels: known names first, folder names for the rest. */
export function namesFor(crop, classes = []) {
  const known = CROP_CLASS_NAMES[crop] ?? {};
  // A folder kept from a dataset's own split ("blast_test") is the same problem as its base class.
  const base = (c) => c.replace(/_(train|test|valid|val|training|testing)\d*$/, '');
  return Object.fromEntries(classes.map((c) => [c, known[c] ?? known[base(c)] ?? { bn: prettyClass(c), en: prettyClass(c) }]));
}

/** The only shared networks there are: the name comes from a downloaded results file and becomes a path and a URL. */
export const SHARED_MODELS = ['many'];

/**
 * A model's measured record from doctor_<crop>_results.json: the held-back test at the cut-off validation chose.
 * Returns null when the file is missing or malformed. `cut` null means no cut-off reached the target on validation,
 * so the model must name nothing and show only its closest guesses.
 */
export function heldOutRecord(results) {
  const run = results?.results?.[results?.best];
  const t = run?.test;
  if (!t || !Number.isFinite(t.n) || !Number.isFinite(t.accuracy)) return null;
  const cut = Number.isFinite(results.cut_from_validation) ? results.cut_from_validation : null;
  const at = cut != null ? t.at_cut : null;
  return {
    // one network shared by many crops (train_many): the file's name and where this crop's classes sit in its output
    shared: SHARED_MODELS.includes(results.shared?.file) && results.shared.at?.length === results.classes?.length ? { file: results.shared.file, at: results.shared.at } : null,
    version: String(results.generated ?? ''), crop: results.crop, n: t.n, accuracy: t.accuracy, ci95: t.ci95 ?? null, cut, target: results.target ?? 0.95,
    answered: at?.answered ?? 0, right: at?.right ?? 0, coverage: at?.coverage ?? 0,
    // photos from another source (other farms and cameras) the model never trained on; only sets with photos it knows
    field: (results.field_check ?? []).filter((f) => Number.isFinite(f.accuracy) && f.own_classes > 0)
      .map((f) => ({ source: f.source, n: f.own_classes, accuracy: f.accuracy, sure: f.sure ?? 0, sureRight: f.sure_right ?? 0,
        unknown: f.unknown_problem ?? 0, falseAlarms: f.false_alarms ?? 0 })),
    classes: results.classes ?? [], sources: results.data?.sources ?? (results.data?.source ? [{ source: results.data.source, licence: results.data.licence }] : []),
  };
}

/** The phone models whose results file is present, keyed by crop (input: { path: json } from import.meta.glob). */
export function phoneModels(files) {
  const out = {};
  for (const [path, mod] of Object.entries(files ?? {})) {
    const m = /doctor_([a-z]+)_results\.json$/.exec(path);
    const rec = m && m[1] !== 'colab' ? heldOutRecord(mod?.default ?? mod) : null;
    if (rec) out[m[1]] = rec;
  }
  return out;
}

/**
 * The version of a model file, for its address. Phones keep a model once downloaded (public/sw.js), so without it a phone that
 * had the old file would read its answers with the new model's class names. A shared file has one version for all its crops.
 */
export function fileVersion(models, name) {
  const all = Object.entries(models).filter(([crop, r]) => (r.shared?.file ?? crop) === name).map(([, r]) => r.version).sort();
  return (all.at(-1) ?? '').replace(/[^0-9A-Za-z]/g, '');
}

/**
 * What DAE (BAMIS) says to do about the problem a phone model named, quoted with its page, or null when DAE has no written
 * entry for it (the page then says to ask the officer; nothing here writes advice). `farmCrop` is the farmer's crop
 * (a rice season picks that season's page); `top` is readOut()'s answer ({ id, key? }). The insect model serves every
 * crop, so its answer is looked up on the farmer's crop page.
 */
export function treatmentFor(farmCrop, top) {
  if (!top || isHealthyClass(top.id)) return null;
  const crop = MODEL_FOR[farmCrop] ?? farmCrop;
  const season = crop === 'rice' && farmCrop !== 'rice' ? farmCrop : undefined;
  for (const label of [top.id, top.key]) {
    const r = label ? controlFor(crop, label, { season }) : null;
    if (r) return r;
  }
  return null;
}

// The crop check (run_doctor_crops.py "gate"): what the photo shows, before any disease is named.
export const GATE_NAMES = {
  rice: { bn: 'ধান', en: 'rice' }, wheat: { bn: 'গম', en: 'wheat' }, lentil: { bn: 'মসুর', en: 'lentil' },
  mustard: { bn: 'সরিষা', en: 'mustard' }, tomato: { bn: 'টমেটো', en: 'tomato' }, insect: { bn: 'পোকা', en: 'an insect' },
  other_plant: { bn: 'অন্য কোনো গাছ', en: 'another plant' }, not_plant: { bn: 'গাছ বা ফসল নয়', en: 'not a plant' },
  potato: { bn: 'আলু', en: 'potato' }, maize: { bn: 'ভুট্টা', en: 'maize' }, mango: { bn: 'আম', en: 'mango' },
  banana: { bn: 'কলা', en: 'banana' }, eggplant: { bn: 'বেগুন', en: 'eggplant' }, chili: { bn: 'মরিচ', en: 'chili' },
  ...Object.fromEntries(NEW_CROP_LIST.map((c) => [c.id, c.name])), // the 26 crops the check learned on 23 Dec 2026
};

/**
 * May this model name a problem on this photo? `res` is readOut() of the crop check. A crop model is stopped when the
 * check is sure the photo shows something else (another crop, an insect, another plant, no plant); the insect model, which
 * serves every crop, only when it is sure there is no plant or insect at all. An unsure check stops nothing, and says so.
 */
// A photo is stopped only when the check gives the other answer at least GATE_STOP. Its own validation cut (0.3) names
// the crop right 97% of the time on held-back photos, but on independent field photos it wrongly stopped 14% of real rice
// (UCI, India) and 2% of real wheat (Ethiopia); at 0.85 it wrongly stopped 0-1.7% and still caught 62-82% of photos of
// the wrong crop (scripts/eval/doctor_field_check.mjs). Turning a farmer's real photo away costs more than a missed check.
export const GATE_STOP = 0.85;
// Crops the check cannot recognise in the field. Chili (23 Dec 2026, 100 field photos from Indonesia it never trained on):
// none were called chili and 17 would have been turned away, so for chili it only says it is unsure. The round 3 check
// (r3gate, 98% held back) was not shipped: it knew more field rice (94 of 100, not 81) but turned away 50 of the 100 chili.
// The 37-crop check that is shipped since then (r4gate37, 95.3% held back) was not scored on those chili photos, so chili stays here.
// On photos it never learned from (scripts/eval/gate_compare.mjs) it named the crop on 338 of 422 whole plants, 102 of 130 of the main
// crops (the check before it: 23), and 147 of 265 sick leaves (102); at GATE_STOP it wrongly stopped 12 of the 265 (25).
export const GATE_BLIND = ['chili'];
// Crops whose own model names insects: a photo full of them is what that model learned, so "an insect" does not stop it. Mustard
// (aphid, flea beetle): the check turned away 8 of 34 web photos, and the mustard model is right on 33 of the 34 (24 Dec 2026).
export const INSECT_IS_THE_PROBLEM = ['mustard'];

export function gateVerdict(modelCrop, res) {
  if (!res?.ranked?.length) return { ok: true, checked: false };
  const seen = res.ranked[0].id;
  if (!res.sure || !(res.ranked[0].prob >= GATE_STOP)) return { ok: true, checked: true, unsure: true, seen };
  // sick leaves of the newer crops have no independent photo test yet: the check may recognise one, but it never turns one away
  if ((isNewCrop(modelCrop) || GATE_BLIND.includes(modelCrop)) && seen !== modelCrop) return { ok: true, checked: true, unsure: true, seen };
  if (seen === 'insect' && INSECT_IS_THE_PROBLEM.includes(modelCrop)) return { ok: true, checked: true, unsure: true, seen };
  if (modelCrop === 'pest') return { ok: seen !== 'not_plant', checked: true, seen };
  return { ok: seen === modelCrop, checked: true, seen, insect: seen === 'insect' };
}

// Per-disease deployment gate (Dec 2026). A model's validation cut-off makes it 95% right on its sure answers as a whole,
// but one disease can still be named wrongly far more often than another. A class is named on its own ('auto') only
// when, on held-back test photos at that cut-off, at least AUTO_MIN_NAMED of the model's sure answers named it and at
// least AUTO_TARGET of those were right; otherwise it is shown as one possibility ('possible') with the officer offered.
export const AUTO_TARGET = 0.95;
export const AUTO_MIN_NAMED = 20;
/** Below this share of right sure answers on any field set, a model's guesses are withheld. */
export const UNFIT_BELOW = 0.5;

/** Wilson 95% interval for k right of n. */
export function wilson(k, n, z = 1.96) {
  if (!n) return [null, null];
  const p = k / n, d = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [c - h, c + h];
}

/**
 * Status of every class of one model from its results file: { status: 'auto'|'possible', named, right, accuracy, ci95 }.
 * `perClass` false means the file predates per-class records: the whole model then passes or fails on its overall
 * sure-answer score, and the page says the per-disease check has not been run.
 */
/**
 * Field evidence (Dec 2026): on the held-back test (photos from the training source) mango scored 100% and eggplant 93%,
 * but on independent field photos from other farms their sure answers were right 44% and 46% of the time. A held-back
 * score alone is no licence to name a disease. A model's field record passes only when it has at least one field set and,
 * on every field set with at least minNamed sure answers, those answers reached the target.
 */
export function fieldRecord(results, { target = AUTO_TARGET, minNamed = AUTO_MIN_NAMED } = {}) {
  const sets = (results?.field_check ?? []).map((f) => ({
    source: f.source, sure: f.sure ?? 0, right: f.sure_right ?? 0, photos: f.own_classes ?? f.photos ?? null, accuracy: f.accuracy ?? null,
    sureAccuracy: f.sure ? (f.sure_right ?? 0) / f.sure : null, ci95: wilson(f.sure_right ?? 0, f.sure ?? 0),
  }));
  const counted = sets.filter((f) => f.sure >= minNamed);
  const ok = counted.length > 0 && counted.every((f) => f.sureAccuracy >= target);
  // more often wrong than right when sure, on photos from other farms: its guesses are not shown at all (maize, Dec 2026:
  // 13 of 1,984 sure answers right on healthy Indian field maize)
  // pooled over every field set, so one small odd set cannot veto a model that holds up elsewhere (rice: 7 of 52 on the
  // UCI India set, 201 of 231 on the Bangladeshi one)
  const worst = counted.reduce((w, f) => (!w || f.sureAccuracy < w.sureAccuracy ? f : w), null);
  const pooled = counted.length ? { source: counted.map((f) => f.source).join(' + '), right: counted.reduce((a, f) => a + f.right, 0), sure: counted.reduce((a, f) => a + f.sure, 0) } : null;
  const unfit = Boolean(pooled && pooled.right / pooled.sure < UNFIT_BELOW);
  return { sets, ok, unfit, worst, pooled, reason: ok ? null : unfit ? 'field-unfit' : counted.length ? 'field-below-target' : 'no-field-check' };
}

export function classGate(results, { target = AUTO_TARGET, minNamed = AUTO_MIN_NAMED } = {}) {
  const rec = heldOutRecord(results);
  if (!rec) return null;
  const t = results.results[results.best].test;
  const per = rec.cut != null ? t.at_cut_per_class : null;
  const field = fieldRecord(results, { target, minNamed });
  const classes = {};
  if (per) {
    for (const c of rec.classes) {
      const { named = 0, right = 0 } = per[c] ?? {};
      const accuracy = named ? right / named : null;
      const heldOut = named >= minNamed && accuracy >= target;
      classes[c] = { status: heldOut && field.ok ? 'auto' : 'possible', heldOut, reason: !heldOut ? 'class-not-validated' : field.reason, named, right, accuracy, ci95: wilson(right, named) };
    }
  } else {
    const heldOut = rec.cut != null && rec.answered >= minNamed && rec.right / rec.answered >= target;
    for (const c of rec.classes) classes[c] = { status: heldOut && field.ok ? 'auto' : 'possible', heldOut, reason: !heldOut ? 'class-not-validated' : field.reason, named: null, right: null, accuracy: null, ci95: [null, null] };
  }
  const auto = Object.keys(classes).filter((c) => classes[c].status === 'auto');
  const heldOutPass = Object.keys(classes).filter((c) => classes[c].heldOut);
  return { crop: rec.crop, perClass: Boolean(per), cut: rec.cut, classes, auto, heldOutPass, field, possible: rec.classes.filter((c) => !auto.includes(c)) };
}

/** A readOut() answer after the gate: a sure answer naming a class that is not 'auto' becomes unsure, and says why. */
export function gatedAnswer(res, gate) {
  if (!res || !gate) return res;
  if (!res.sure && !gate.field?.unfit) return res;
  if (gate.field?.unfit) {
    const w = gate.field.pooled;
    return { sure: false, gated: true, withheld: true, gateReason: 'field-unfit', healthy: false, top: null, ranked: [],
      fieldMiss: { source: w.source, right: w.right, sure: w.sure } };
  }
  const c = gate.classes?.[res.top?.id];
  if (c?.status === 'auto') return res;
  return { ...res, sure: false, gated: true, gateReason: c?.reason ?? 'class-not-validated' };
}
