// Names for the 26 crops trained in Dec 2026, each from one Project AgML photo set (NEW_CROPS in
// notebooks/local/run_doctor_crops.py). The keys are the sets' own label names, spelling mistakes included; a label that
// does not say what the problem is ("dot", "viral_disease") keeps that vagueness here. Pure data.
const healthy = (bn, en) => ({ bn: `সুস্থ ${bn}`, en: `Healthy ${en}` });

export const NEW_CROP_LIST = [
  { id: 'jute', name: { bn: 'পাট', en: 'Jute' } }, { id: 'onion', name: { bn: 'পেঁয়াজ', en: 'Onion' } },
  { id: 'sugarcane', name: { bn: 'আখ', en: 'Sugarcane' } }, { id: 'tea', name: { bn: 'চা', en: 'Tea' } },
  { id: 'betel', name: { bn: 'পান', en: 'Betel leaf' } }, { id: 'papaya', name: { bn: 'পেঁপে', en: 'Papaya' } },
  { id: 'guava', name: { bn: 'পেয়ারা', en: 'Guava' } }, { id: 'lemon', name: { bn: 'লেবু', en: 'Lemon' } },
  { id: 'cauliflower', name: { bn: 'ফুলকপি', en: 'Cauliflower' } }, { id: 'bean', name: { bn: 'শিম ও বরবটি', en: 'Bean and cowpea' } },
  { id: 'okra', name: { bn: 'ঢেঁড়স', en: 'Okra' } }, { id: 'radish', name: { bn: 'মুলা', en: 'Radish' } },
  { id: 'spinach', name: { bn: 'পালংশাক', en: 'Spinach' } }, { id: 'malabar', name: { bn: 'পুঁইশাক', en: 'Malabar spinach' } },
  { id: 'ashgourd', name: { bn: 'চালকুমড়া', en: 'Ash gourd' } }, { id: 'luffa', name: { bn: 'ধুন্দুল', en: 'Sponge gourd' } },
  { id: 'taro', name: { bn: 'কচু', en: 'Taro' } }, { id: 'watermelon', name: { bn: 'তরমুজ', en: 'Watermelon' } },
  { id: 'turmeric', name: { bn: 'হলুদ', en: 'Turmeric' } }, { id: 'groundnut', name: { bn: 'চিনাবাদাম', en: 'Groundnut' } },
  { id: 'blackgram', name: { bn: 'মাষকলাই', en: 'Black gram' } }, { id: 'soybean', name: { bn: 'সয়াবিন', en: 'Soybean' } },
  { id: 'sunflower', name: { bn: 'সূর্যমুখী', en: 'Sunflower' } }, { id: 'cotton', name: { bn: 'তুলা', en: 'Cotton' } },
  { id: 'carambola', name: { bn: 'কামরাঙা', en: 'Carambola' } }, { id: 'hogplum', name: { bn: 'আমড়া', en: 'Hog plum' } },
];

export const NEW_CROP_CLASS_NAMES = {
  jute: {
    healthy: healthy('পাট', 'jute'), dieback: { bn: 'আগা মরা (ডাইব্যাক)', en: 'Dieback' }, holed: { bn: 'পাতায় ছিদ্র (পোকার খাওয়া)', en: 'Holes in the leaf' },
    mosaic: { bn: 'পাতার মোজাইক', en: 'Mosaic' }, stem_soft_rot: { bn: 'কাণ্ডের নরম পচা', en: 'Stem soft rot' },
  },
  onion: {
    healthy: healthy('পেঁয়াজ', 'onion'), iris_yellow_virus: { bn: 'আইরিশ ইয়েলো স্পট ভাইরাস', en: 'Iris yellow spot virus' }, purple_blotch: { bn: 'পার্পল ব্লচ', en: 'Purple blotch' },
    stemphylium_leaf_blight_and_collectrichum_leaf_blight: { bn: 'পাতা ঝলসানো (স্টেমফাইলিয়াম বা কোলেটোট্রিকাম)', en: 'Leaf blight (Stemphylium or Colletotrichum)' },
  },
  sugarcane: {
    healthy: healthy('আখ', 'sugarcane'), banded_chlorosis: { bn: 'পাতায় ফ্যাকাশে ডোরা (ব্যান্ডেড ক্লোরোসিস)', en: 'Banded chlorosis' }, brown_spot: { bn: 'বাদামি দাগ', en: 'Brown spot' },
    brownrust: { bn: 'বাদামি মরিচা', en: 'Brown rust' }, dried: { bn: 'শুকনো পাতা', en: 'Dried leaf' }, grassy_shoot: { bn: 'গ্রাসি শুট (ঘাসের মতো কুশি)', en: 'Grassy shoot' },
    pokkah_boeng: { bn: 'পোক্কা বোয়েং', en: 'Pokkah boeng' }, sett_rot: { bn: 'বীজখণ্ড পচা (সেট রট)', en: 'Sett rot' }, smut: { bn: 'কালো শিষ (স্মাট)', en: 'Smut' },
    viral_disease: { bn: 'ভাইরাসজনিত রোগ', en: 'Viral disease' }, yellow_leaf: { bn: 'হলুদ পাতা', en: 'Yellow leaf' },
  },
  tea: {
    healthy: healthy('চা পাতা', 'tea leaf'), brown_blight: { bn: 'ব্রাউন ব্লাইট', en: 'Brown blight' }, gray_blight: { bn: 'গ্রে ব্লাইট', en: 'Gray blight' },
    green_mirid_bug: { bn: 'সবুজ মিরিড পোকা', en: 'Green mirid bug' }, helopeltis: { bn: 'চায়ের মশা (হেলোপেলটিস)', en: 'Tea mosquito bug (Helopeltis)' },
    red_spider: { bn: 'লাল মাকড়', en: 'Red spider mite' }, tea_algal_leaf_spot: { bn: 'শৈবালজনিত পাতার দাগ', en: 'Algal leaf spot' },
  },
  betel: {
    healthy: healthy('পান', 'betel leaf'), bacterial_leaf_disease: { bn: 'ব্যাকটেরিয়াজনিত পাতার রোগ', en: 'Bacterial leaf disease' }, dried_leaf: { bn: 'শুকনো পাতা', en: 'Dried leaf' },
    fungal_brown_spot_disease: { bn: 'ছত্রাকজনিত বাদামি দাগ', en: 'Fungal brown spot' },
  },
  papaya: {
    healthy: healthy('পেঁপে', 'papaya'), antracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' }, bacterial_spot: { bn: 'ব্যাকটেরিয়াজনিত দাগ', en: 'Bacterial spot' },
    leaf_curl: { bn: 'পাতা কোঁকড়ানো', en: 'Leaf curl' }, mealybug: { bn: 'ছাতরা পোকা (মিলিবাগ)', en: 'Mealybug' }, mite_disease: { bn: 'মাকড়ের ক্ষতি', en: 'Mite damage' },
    mosaic: { bn: 'মোজাইক', en: 'Mosaic' }, ring_spot: { bn: 'রিং স্পট', en: 'Ring spot' },
  },
  guava: {
    healthy: healthy('পেয়ারা', 'guava'), anthracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' }, canker: { bn: 'ক্যাংকার', en: 'Canker' }, dot: { bn: 'ফোঁটা দাগ', en: 'Dot-like spots' },
    rust: { bn: 'মরিচা', en: 'Rust' }, scab: { bn: 'স্ক্যাব (খসখসে দাগ)', en: 'Scab' }, styler_end_root: { bn: 'ফলের আগা পচা', en: 'Stylar end rot' },
  },
  lemon: {
    healthy: healthy('লেবু', 'lemon'), anthracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' }, bacterial_blight: { bn: 'ব্যাকটেরিয়াজনিত ব্লাইট', en: 'Bacterial blight' },
    citrus_canker: { bn: 'লেবুর ক্যাংকার', en: 'Citrus canker' }, curl_virus: { bn: 'পাতা কোঁকড়ানো ভাইরাস', en: 'Leaf curl virus' }, deficiency_leaf: { bn: 'পুষ্টির অভাব', en: 'Nutrient deficiency' },
    dry_leaf: { bn: 'শুকনো পাতা', en: 'Dry leaf' }, sooty_mould: { bn: 'শুটি মোল্ড', en: 'Sooty mould' }, spider_mites: { bn: 'মাকড়', en: 'Spider mites' },
  },
  cauliflower: { healthy: healthy('ফুলকপি', 'cauliflower'), black_rot: { bn: 'কালো পচা (ব্ল্যাক রট)', en: 'Black rot' }, insect_hole: { bn: 'পোকার ছিদ্র', en: 'Insect holes' } },
  bean: {
    healthy: healthy('শিম', 'bean'), bacterial_wilt: { bn: 'ব্যাকটেরিয়াজনিত ঢলে পড়া', en: 'Bacterial wilt' }, blight: { bn: 'ব্লাইট (ঝলসানো)', en: 'Blight' },
    mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' }, rust: { bn: 'মরিচা', en: 'Rust' }, septoria_leaf_spot: { bn: 'সেপ্টোরিয়া পাতার দাগ', en: 'Septoria leaf spot' },
  },
  okra: {
    healthy: healthy('ঢেঁড়স', 'okra'), alternaria_leaf_spot: { bn: 'অল্টারনারিয়া পাতার দাগ', en: 'Alternaria leaf spot' }, cercospora_leaf_spot: { bn: 'সারকোস্পোরা পাতার দাগ', en: 'Cercospora leaf spot' },
    downy_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' }, leaf_curly_virus: { bn: 'পাতা কোঁকড়ানো ভাইরাস', en: 'Leaf curl virus' }, phyllosticta_leaf_spot: { bn: 'ফাইলোস্টিকটা পাতার দাগ', en: 'Phyllosticta leaf spot' },
  },
  radish: {
    healthy: healthy('মুলা', 'radish'), black_leaf_spot: { bn: 'পাতার কালো দাগ', en: 'Black leaf spot' }, downey_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' },
    flea_beetle: { bn: 'ফ্লি বিটল', en: 'Flea beetle' }, mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' },
  },
  spinach: {
    healthy: healthy('পালংশাক', 'spinach'), anthracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' }, 'bacterial-spot': { bn: 'ব্যাকটেরিয়াজনিত দাগ', en: 'Bacterial spot' },
    'downy-mildew': { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' }, 'pest-damage': { bn: 'পোকার ক্ষতি', en: 'Pest damage' },
  },
  malabar: { healthy: healthy('পুঁইশাক', 'Malabar spinach'), anthracnose_leaf_spot: { bn: 'অ্যানথ্রাকনোজ পাতার দাগ', en: 'Anthracnose leaf spot' }, straw_mite: { bn: 'মাকড় (স্ট্র মাইট)', en: 'Straw mite' } },
  ashgourd: {
    healthy: healthy('চালকুমড়া', 'ash gourd'), aphid: { bn: 'জাব পোকা', en: 'Aphids' }, downy_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' },
    leaf_curl: { bn: 'পাতা কোঁকড়ানো', en: 'Leaf curl' }, leaf_miner: { bn: 'পাতা সুড়ঙ্গকারী পোকা', en: 'Leaf miner' },
  },
  luffa: {
    healthy: healthy('ধুন্দুল', 'sponge gourd'), alternaria: { bn: 'অল্টারনারিয়া', en: 'Alternaria' }, angular_spot: { bn: 'কোণাকৃতি দাগ', en: 'Angular spot' },
    holed: { bn: 'পাতায় ছিদ্র (পোকার খাওয়া)', en: 'Holes in the leaf' }, mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' },
  },
  taro: { healthy: healthy('কচু', 'taro'), leaf_blight: { bn: 'পাতা ঝলসানো', en: 'Leaf blight' }, mosaic: { bn: 'মোজাইক', en: 'Mosaic' }, root_rot: { bn: 'গোড়া পচা', en: 'Root rot' } },
  watermelon: { healthy: healthy('তরমুজ', 'watermelon'), anthracnose: { bn: 'অ্যানথ্রাকনোজ', en: 'Anthracnose' }, downy_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' }, mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' } },
  turmeric: {
    healthy: healthy('হলুদ পাতা', 'turmeric leaf'), dry_leaf: { bn: 'শুকনো পাতা', en: 'Dry leaf' }, leaf_blotch: { bn: 'পাতার ছোপ (লিফ ব্লচ)', en: 'Leaf blotch' },
    rhizome_disease_root: { bn: 'কন্দের রোগ', en: 'Diseased rhizome' }, rhizome_healthy_root: { bn: 'সুস্থ কন্দ', en: 'Healthy rhizome' },
  },
  groundnut: {
    healthy: healthy('চিনাবাদাম', 'groundnut'), early_leaf_spot: { bn: 'আগাম পাতার দাগ (টিক্কা)', en: 'Early leaf spot' }, late_leaf_spot: { bn: 'নাবি পাতার দাগ (টিক্কা)', en: 'Late leaf spot' },
    nutrition_deficiency: { bn: 'পুষ্টির অভাব', en: 'Nutrient deficiency' }, rust: { bn: 'মরিচা', en: 'Rust' },
  },
  blackgram: {
    healthy: healthy('মাষকলাই', 'black gram'), cercospora_leaf_spot: { bn: 'সারকোস্পোরা পাতার দাগ', en: 'Cercospora leaf spot' }, insect: { bn: 'পোকার ক্ষতি', en: 'Insect damage' },
    leaf_crinkle: { bn: 'পাতা কুঁচকানো', en: 'Leaf crinkle' }, yellow_mosaic: { bn: 'হলুদ মোজাইক', en: 'Yellow mosaic' },
  },
  soybean: { healthy: healthy('সয়াবিন', 'soybean'), caterpillar: { bn: 'শুঁয়োপোকার ক্ষতি', en: 'Caterpillar damage' }, diabrotica_speciosa: { bn: 'ডায়াব্রোটিকা বিটলের ক্ষতি (ব্রাজিলের পোকা)', en: 'Diabrotica beetle damage (a Brazilian pest)' } },
  sunflower: { healthy: healthy('সূর্যমুখী', 'sunflower'), downy_mildew: { bn: 'ডাউনি মিলডিউ', en: 'Downy mildew' }, gray_mold: { bn: 'ধূসর ছাতা (গ্রে মোল্ড)', en: 'Gray mould' }, leaf_scars: { bn: 'পাতায় ক্ষতের দাগ', en: 'Leaf scars' } },
  cotton: {
    healthy: healthy('তুলা', 'cotton'), bacterial_blight: { bn: 'ব্যাকটেরিয়াজনিত ব্লাইট', en: 'Bacterial blight' }, curl_virus: { bn: 'পাতা কোঁকড়ানো ভাইরাস', en: 'Leaf curl virus' },
    herbicide_growth_damage: { bn: 'আগাছানাশকের ক্ষতি', en: 'Herbicide damage' }, leaf_hopper_jassids: { bn: 'পাতাফড়িং (জ্যাসিড)', en: 'Leafhopper (jassids)' },
    leaf_redding: { bn: 'পাতা লাল হওয়া', en: 'Leaf reddening' }, leaf_variegation: { bn: 'পাতায় ছোপ ছোপ রং', en: 'Leaf variegation' },
  },
  carambola: {
    healthy_fruits: { bn: 'সুস্থ ফল', en: 'Healthy fruit' }, healthy_leaves: { bn: 'সুস্থ পাতা', en: 'Healthy leaf' }, insect_hole_leaves: { bn: 'পাতায় পোকার ছিদ্র', en: 'Insect holes in the leaf' },
    unhealthy_fruits: { bn: 'ফলে সমস্যা (কোন রোগ তা বলে না)', en: 'Unhealthy fruit (cause not named)' }, yellow_leaves: { bn: 'হলুদ পাতা', en: 'Yellow leaves' },
  },
  hogplum: { healthy: healthy('আমড়া', 'hog plum'), not_healthy: { bn: 'সুস্থ নয় (কোন রোগ তা বলে না)', en: 'Not healthy (cause not named)' } },
};

const NEW_IDS = new Set(NEW_CROP_LIST.map((c) => c.id));
export const isNewCrop = (id) => NEW_IDS.has(id);
