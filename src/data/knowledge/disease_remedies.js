// What to do about a crop problem without a spray, for the classes the photo models know: the farming steps that the
// Bangladesh government's picture guide Krishoker Janala (কৃষকের জানালা, krishokerjanala.gov.bd) gives for that problem.
// The steps are written here in the app's own short words, never copied, and each one is checked against the guide's page
// by `node scripts/fetch/krishoker_janala.mjs --check`: a step whose words are not on that problem's page fails.
// Rules: a class is listed only when the guide has a page for that same problem (`page` is the guide's title); a page that
// contradicts itself or is broader than the class is left out; no spray, product or dose is ever written here (`spray: true`
// only says that the guide also names one, for the officer); `kind` is given only when the page or its title says it.
export const GUIDE = { bn: 'কৃষকের জানালা (বাংলাদেশ সরকার)', en: 'Krishoker Janala (Government of Bangladesh)', url: 'https://krishokerjanala.gov.bd' };
export const CHECKED = '2026-12-23';
// The second source: BARI's own handbook, 6th edition, read from the scanned PDFs on bari.gov.bd (BOOK_REMEDIES below).
export const HANDBOOK = { bn: 'কৃষি প্রযুক্তি হাতবই, ৬ষ্ঠ সংস্করণ (বারি)', en: 'Krishi Projukti Hatboi, 6th edition (BARI)', url: 'https://bari.gov.bd/pages/static-pages/6922e0a1933eb65569e27ee8' };

// one farming step: the app's words, and the words the guide's page must hold for the step to be used
export const STEPS = {
  cut_parts: { bn: 'আক্রান্ত পাতা, ডগা বা ফল কেটে জমির বাইরে নিয়ে নষ্ট করুন।', en: 'Cut off the affected leaves, shoots or fruit and destroy them away from the field.', on: /পাতা|ডগা|ডাল|অংশ|ফল/ },
  pull_plants: { bn: 'আক্রান্ত গাছ গোড়াসহ তুলে জমি থেকে সরিয়ে নষ্ট করুন।', en: 'Pull out affected plants with their roots and destroy them away from the field.', on: /গাছ.{0,40}(তুলে|সংগ্রহ|অপসারণ|উঠিয়ে)|ঝড় শিকড়/ },
  fallen: { bn: 'গাছের নিচে ঝরে পড়া পাতা, মুকুল ও ফল কুড়িয়ে নষ্ট করুন।', en: 'Collect and destroy fallen leaves, blossom and fruit under the tree.', on: /নিচে.{0,30}(পড়া|পড়ে)|নিচের পড়ে/ },
  prune: { bn: 'ফল তোলার পর মরা, রোগাক্রান্ত ও বেশি ঘন ডাল ছেঁটে বাগানে আলো-বাতাস ঢুকতে দিন।', en: 'After harvest prune dead, diseased and crowded branches so light and air get in.', on: /প্রুনিং|ছাটাই/ },
  clean: { bn: 'জমি ও আশপাশ আগাছামুক্ত ও পরিষ্কার রাখুন।', en: 'Keep the field and its edges clean and free of weeds.', on: /পরিস্কার|পরিষ্কার|পরিচ্ছন্ন|আগাছা/ },
  residue: { bn: 'ফসল তোলার পর জমিতে পড়ে থাকা আক্রান্ত অংশ রেখে দেবেন না, সরিয়ে নষ্ট করুন।', en: 'After harvest do not leave affected crop remains in the field; remove and destroy them.', on: /পরিত্য|নাড়া|কাটার পর|সংগ্রহের পর|উঠানোর পর|মুড়ি গাছ না রেখে/ },
  balanced: { bn: 'সুষম সার দিন, সম্ভব হলে মাটি পরীক্ষা করে।', en: 'Give balanced fertiliser, after a soil test if you can.', on: /সুষম|পরিমিত সার/ },
  no_urea: { bn: 'আক্রান্ত অবস্থায় বাড়তি ইউরিয়া দেবেন না।', en: 'Do not add extra urea while the crop is affected.', on: /নাইট্রোজেন সার প্রয়োগ (না|করবেন না)|অতিরিক্ত (ইউরিয়া|নাইট্রোজেন)|পরিমিত ইউরিয়া/ },
  urea_potash: { bn: 'নাইট্রোজেন ও পটাশের ঘাটতি থাকলে পূরণ করুন, পরিমাণ অফিসারের কাছে জানুন।', en: 'Correct any shortage of nitrogen and potash; ask your officer how much.', on: /নাইট্রোজেন ও পটাশ/ },
  keep_water: { bn: 'জমিতে পানি ধরে রাখুন, শুকাতে দেবেন না।', en: 'Keep water standing in the field; do not let it dry.', on: /পানি ধরে রাখা/ },
  wet_dry: { bn: 'জমিতে একবার পানি দিন, একবার শুকান; পালা করে করুন।', en: 'Flood and dry the field in turns.', on: /পর্যায়ক্রমে.{0,20}পানি দেয়া|পর্যায়ক্রমে পানি/ },
  drain_week: { bn: 'জমির পানি বের করে কয়েক দিন (জমি বুঝে ৭–১০ দিন) শুকিয়ে নিন।', en: 'Drain the field and let it dry for some days (7–10, depending on the land).', on: /পানি বের করে.{0,40}শুকানো/ },
  drainage: { bn: 'পানি যেন না জমে, সেই নালা রাখুন।', en: 'Keep good drainage so water does not stand.', on: /নিস্ক|নিষ্কা/ },
  morning_water: { bn: 'সেচ দিন সকালে, শেষ বিকেলে নয়, যাতে পাতা রাতে ভেজা না থাকে।', en: 'Irrigate in the morning, not late afternoon, so leaves are not wet at night.', on: /সকালে সেচ/ },
  root_water: { bn: 'গাছের ওপর দিয়ে নয়, গোড়ায় সেচ দিন।', en: 'Water at the base, not over the plants.', on: /গোড়ায় সেচ/ },
  no_flood: { bn: 'জমি ভাসিয়ে সেচ দেবেন না।', en: 'Do not flood-irrigate.', on: /প্লাবন সেচের পরিবর্তে/ },
  steady_water: { bn: 'নিয়মিত পরিমিত সেচ দিন।', en: 'Water regularly and in moderation.', on: /পরিমিত সেচ|নিয়মিত সেচ|পরিমিত ও সময়মত/ },
  dry_work: { bn: 'পাতা শুকনো থাকলে তবেই বাগানে কাজ করুন; ভেজা পাতায় রোগ ছড়ায়।', en: 'Work among the plants only when leaves are dry; wet leaves spread the disease.', on: /পাতা শুকনো/ },
  hand_kill: { bn: 'শুরুতে অল্প পোকা থাকলে হাতে পিষে মেরে ফেলুন।', en: 'Early on, when there are few, crush the insects by hand.', on: /হাত দিয়ে (পিশে|ডিম)/ },
  hand_net: { bn: 'হাতজাল দিয়ে পোকা ধরে মেরে ফেলুন।', en: 'Catch the insects with a hand net and kill them.', on: /হাত ?জাল/ },
  light_trap: { bn: 'সন্ধ্যার পর জমি থেকে দূরে আলোর ফাঁদ বসান।', en: 'Set a light trap after dusk, away from the crop.', on: /আলোর ফাঁদ|আলোক ফাঁদ/ },
  sticky_trap: { bn: 'আঠালো ফাঁদ বসান।', en: 'Put up sticky traps.', on: /আঠা/ },
  pheromone: { bn: 'চারা লাগানোর ২–৩ সপ্তাহের মধ্যে ফেরোমন ফাঁদ বসান।', en: 'Set pheromone traps within 2–3 weeks of transplanting.', on: /ফেরোমন/ },
  weekly_pick: { bn: 'সপ্তাহে অন্তত একবার আক্রান্ত ডগা ও ফল বেছে নষ্ট করুন।', en: 'At least once a week pick off and destroy bored shoots and fruit.', on: /সপ্তাহে অন্ততঃ/ },
  perches: { bn: 'জমিতে ডাল পুঁতে দিন, পাখি বসে পোকা খাবে।', en: 'Put up branches as perches; birds will eat the insects.', on: /ডালপালা পুঁতে|খুটি পুতে/ },
  egg_leaves: { bn: 'পোকার ডিম বা কীড়াসহ পাতা তুলে নষ্ট করুন।', en: 'Pick and destroy leaves carrying eggs or larvae.', on: /ডিম/ },
  leaf_tips: { bn: 'আক্রান্ত পাতার আগা ৩–৪ সেমি কেটে নষ্ট করুন।', en: 'Clip 3–4 cm off the tips of affected leaves and destroy them.', on: /পাতা ৩/ },
  ladybirds: { bn: 'লেডিবার্ড বিটলের মতো উপকারী পোকা বাঁচিয়ে রাখুন।', en: 'Protect helpful insects such as ladybird beetles.', on: /লেডিবার্ড/ },
  ash: { bn: 'আক্রান্ত গাছে ছাই ছিটান।', en: 'Dust ash on the affected plants.', on: /ছাই ছিটা/ },
  net_cover: { bn: 'চারা জাল দিয়ে ঢেকে রাখুন।', en: 'Cover seedlings with a net.', on: /জাল দিয়ে ঢেকে/ },
  tools: { bn: 'কাজের যন্ত্রপাতি জীবাণুমুক্ত রাখুন।', en: 'Keep tools disinfected.', on: /যন্ত্রপাতি জীবানুমুক্ত/ },
  replant_clean: { bn: 'ফাঁকা জায়গায় রোগমুক্ত চারা লাগান।', en: 'Fill the gaps with healthy plants.', on: /রোগমুক্ত চারা রোপন|কুশি এনে/ },
  stop_water: { bn: 'আক্রান্ত জমিতে সেচ বন্ধ রাখুন।', en: 'Stop irrigating the affected field.', on: /সেচ বন্ধ/ },
  loosen: { bn: 'সেচ বা বৃষ্টির পর গাছের গোড়ার মাটি আলগা করে দিন।', en: 'After irrigation or rain loosen the soil at the base of the plants.', on: /গোড়ার মাটি আলগা/ },
  mulch: { bn: 'খড় বা শুকনা কচুরিপানা দিয়ে গাছের গোড়ার মাটি ঢেকে দিন, যাতে রস থাকে।', en: 'Cover the soil with straw or dry water hyacinth so it stays moist.', on: /মালচিং|ঢেকে দেয়া/ },
  pick_bored: { bn: 'প্রতিদিন পোকাধরা ফুল ও ফল তুলে নষ্ট করুন।', en: 'Pick off and destroy bored flowers and fruit every day.', on: /প্রতিদিন পোকাসহ/ },
  less_water: { bn: 'অতিরিক্ত সেচ দেবেন না।', en: 'Do not over-irrigate.', on: /অতিরিক্ত সেচ/ },
  sort_store: { bn: 'আলু ভালো করে বেছে তবেই গুদামে রাখুন।', en: 'Sort the potatoes well before storing them.', on: /বাছাই/ },
  cure: { bn: 'গুদামে তোলার আগে আলু ঠিকমতো কিউরিং করুন।', en: 'Cure the potatoes properly before storage.', on: /কিউরিং/ },
  no_injured: { bn: 'কাটা বা থেঁতলানো আলু ব্যবহার করবেন না।', en: 'Do not use cut or crushed potatoes.', on: /ক্ষতিগ্রস্ত টিউবার/ },
  // steps of the wider problem list (crop_problems.json, checked line by line in scripts/build/crop_problems.mjs)
  pheromone_trap: { bn: 'ফেরোমন ফাঁদ বসান।', en: 'Set pheromone traps.', on: /ফেরোমন/ },
  bagging: { bn: 'কচি ফল কাগজ বা ব্যাগ দিয়ে ঢেকে দিন।', en: 'Cover young fruit with paper or a bag.', on: /ব্যাগিং|দিয়ে ঢেকে/ },
  water_jet: { bn: 'পরিষ্কার পানি জোরে ছিটিয়ে পোকা ধুয়ে ফেলুন।', en: 'Wash the insects off with a strong spray of clean water.', on: /পানি/ },
  dig_cutworm: { bn: 'সকালে কাটা চারার গোড়ার মাটি খুঁড়ে পোকা বের করে মেরে ফেলুন।', en: 'In the morning dig around the cut seedlings, find the caterpillars and kill them.', on: /মাটি/ },
  trash_trap: { bn: 'রাতে জমিতে আবর্জনা জড়ো করে রাখুন; সকালে তার নিচে জমা পোকা মেরে ফেলুন।', en: 'Leave small heaps of trash in the field at night and kill the caterpillars under them in the morning.', on: /আবর্জনা/ },
  trench: { bn: 'পোকা যেন পাশের জমিতে যেতে না পারে, চারপাশে নালা কাটুন।', en: 'Dig a trench around the field so the caterpillars cannot cross.', on: /নালা/ },
  termite_nest: { bn: 'উইপোকার ঢিবি খুঁজে রানীসহ নষ্ট করুন।', en: 'Find the termite mound and destroy it with its queen.', on: /ঢিবি/ },
  termite_trap: { bn: 'মাটির পাতিলে পাটখড়ি ভরে জমিতে পুঁতে রাখুন; জমা হওয়া উইপোকা তুলে নষ্ট করুন।', en: 'Bury a clay pot filled with jute sticks, then take out and destroy the termites that gather.', on: /পাতিল|হাড়ি/ },
  flood_field: { bn: 'সেচ দিয়ে জমি কিছু সময় ডুবিয়ে রাখুন।', en: 'Flood the field for a while.', on: /ডুবিয়ে/ },
  wash_plant: { bn: 'গাছ পানি দিয়ে ধুয়ে পরিষ্কার করুন।', en: 'Wash the plant clean with water.', on: /পানি/ },
  neem: { bn: 'নিমের রস (পাতা বা বীজের শাঁস পিষে পানিতে ভিজিয়ে ছেঁকে) আক্রান্ত গাছে দিন।', en: 'Apply neem extract (crushed leaves or seed kernels, soaked in water and strained) to the affected plants.', on: /নিম/ },
  soap_water: { bn: 'পরিষ্কার পানিতে সামান্য সাবান গুলে পাতার নিচের পোকায় ছিটান।', en: 'Mix a little soap in clean water and spray it on the insects under the leaves.', on: /সাবান/ },
  wire_hole: { bn: 'কাণ্ডের গর্তে সরু তার ঢুকিয়ে ভেতরের পোকা মেরে ফেলুন।', en: 'Push a thin wire into the hole in the stem and kill the insect inside.', on: /গর্ত/ },
  feed_lack: { bn: 'যে সারের অভাব, অফিসারের কাছে পরিমাণ জেনে সেই সার উপরি দিন।', en: 'Top-dress the nutrient that is short; ask your officer how much.', on: /সার|পটাশ|দস্তা|ইউরিয়া|বোরন|বোরিক/ },
  night_search: { bn: 'রাতে টর্চ দিয়ে খুঁজে পোকা মেরে ফেলুন।', en: 'Look for the caterpillars at night with a torch and kill them.', on: /টর্চ|হারিকেন/ },
  trap_crop: { bn: 'জমির চারপাশে ফাঁদ ফসল লাগান।', en: 'Plant a trap crop around the field.', on: /ফাঁদ (শস্য|ফসল)/ },
  compost: { bn: 'মাটিতে পর্যাপ্ত জৈব সার দিন।', en: 'Give the soil enough organic manure.', on: /জৈব|কম্পোস্ট/ },
  scout: { bn: 'নিয়মিত জমি ঘুরে দেখুন, প্রথম লক্ষণেই ব্যবস্থা নিন।', en: 'Walk the field regularly and act at the first sign.', on: /পরিদর্শন|লক্ষণ/ },
  lime: { bn: 'মাটি অম্লীয় হলে চুন লাগে কি না, মাটি পরীক্ষা করে অফিসারের কাছে জানুন।', en: 'If the soil is acid, have it tested and ask your officer whether it needs lime.', on: /চুন/ },
  solarize: { bn: 'রোদের সময় ভেজা মাটি পলিথিন দিয়ে ঢেকে রেখে শোধন করুন।', en: 'Cover the soil with polythene in strong sun to clean it.', on: /সোলারাইজেশন/ },
  // for the next crop
  shallow: { bn: 'বীজ আলু বেশি গভীরে লাগাবেন না।', en: 'Do not plant the seed potatoes too deep.', on: /বেশি গভীরে/ },
  clean_seed: { bn: 'পরের বার রোগমুক্ত বীজ বা চারা নিন।', en: 'Next time use disease-free seed or seedlings.', on: /(রোগমুক্ত|ভাইরাসমুক্ত|সুস্থ|সুস্থ্য|স্বাস্থ্যবান).{0,40}(বীজ|চারা|গাছ|জমি|রাইজোম|কন্দ)|রোগমুক্ত আনূমোদিত বীজ/ },
  no_own_seed: { bn: 'এই জমি বা বাগান থেকে বীজ, চারা বা কন্দ রাখবেন না।', en: 'Do not keep seed, seedlings or corms from this field.', on: /(থেকে|খেকে) (বীজ|চারা).{0,60}না/ },
  tolerant: { bn: 'রোগ-সহনশীল জাত চাষ করুন; আপনার এলাকার জাত অফিসারের কাছে জানুন।', en: 'Grow a tolerant variety; ask your officer which suits your area.', on: /সহনশীল|প্রতিরোধ/ },
  spacing: { bn: 'সঠিক দূরত্বে চারা লাগান, ঘন করবেন না।', en: 'Plant at the right spacing, not crowded.', on: /দ[ুূ]রত্ব|অতি ঘন/ },
  early: { bn: 'আগাম বপন করুন, দেরি করবেন না।', en: 'Sow early; do not delay.', on: /আগাম|বিলম্বে/ },
  rotate: { bn: 'একই জমিতে বারবার একই ফসল করবেন না।', en: 'Do not grow the same crop on this land again and again.', on: /বার বার|শস্য পর্যায়|ছাড়া অন্য ফসল|আবাদ না করে/ },
  rest4: { bn: 'আক্রান্ত জমিতে অন্তত ৪ বছর কলা করবেন না।', en: 'Do not grow banana on the affected land for at least 4 years.', on: /৪ বছর/ },
  no_ratoon: { bn: 'আক্রান্ত জমিতে মুড়ি আখ রাখবেন না।', en: 'Do not keep a ratoon crop in the affected field.', on: /মুড়ি/ },
  deep_plough: { bn: 'লাগানোর আগে গভীর চাষ দিন।', en: 'Plough deep before planting.', on: /গভীরভাবে চাষ|মাটি চাষ/ },
  no_nursery: { bn: 'আক্রান্ত জমির পাশে বীজতলা করবেন না।', en: 'Do not make a seedbed beside the affected field.', on: /বীজতলা করা থেকে বিরত/ },
};

const p = (page, now, next = [], more = {}) => ({ page, now, next, spray: true, ...more });
const TIKKA = p('চীনাবাদামের টিক্কা রোগ', ['cut_parts', 'clean'], ['residue', 'tolerant']);
export const REMEDIES = {
  rice: { cropId: 1, of: {
    blast: p('ধানের ব্লাস্ট রোগ', ['keep_water'], ['balanced', 'residue', 'no_own_seed']),
    sheath_blight: p('ধানের খোলপোড়া রোগ', ['wet_dry', 'clean'], ['balanced', 'spacing', 'tolerant', 'no_own_seed']),
    brown_spot: p('ধানের বাদামী দাগ রোগ', ['steady_water', 'urea_potash'], ['clean_seed', 'residue', 'no_own_seed']),
    bacterial_leaf_blight: p('ধানের ব্যাকটেরিয়াজনিত পাতা পোড়া রোগ', ['drain_week', 'no_urea', 'replant_clean'], ['balanced', 'tolerant', 'residue', 'no_own_seed'], { kind: 'bacterium' }),
    bacterial_leaf_streak: p('ধানের পাতার লালচে রেখা রোগ', ['wet_dry', 'clean'], ['balanced', 'spacing', 'tolerant', 'no_own_seed'], { spray: false }),
    tungro: p('ধানের টুংরো রোগ', ['light_trap', 'clean'], ['no_nursery']),
    narrow_brown_spot: p('ধানের সরু বাদামী দাগ রোগ', ['wet_dry', 'clean'], ['balanced', 'spacing', 'tolerant', 'no_own_seed']),
    leaf_scald: p('ধানের পাতা ফোস্কা রোগ', ['clean', 'no_urea'], ['balanced', 'spacing', 'no_own_seed']),
    dead_heart: p('ধানের মাজরা পোকা', ['egg_leaves', 'hand_net', 'perches', 'light_trap'], ['spacing', 'balanced', 'no_urea'], { kind: 'pest' }),
    hispa: p('ধানের পামরী পোকা', ['hand_net', 'leaf_tips', 'clean'], [], { kind: 'pest' }),
    leaf_folder: p('ধানের পাতা মোড়ানো পোকা', ['egg_leaves', 'light_trap', 'perches'], ['spacing', 'balanced', 'no_urea'], { kind: 'pest' }),
  } },
  wheat: { cropId: 2, of: {
    aphid: p('গমের জাবপোকা বা এফিড', ['hand_kill', 'cut_parts', 'ladybirds'], ['early'], { kind: 'pest' }),
    leaf_blight: p('গমের পাতা ঝলসানো রোগ', [], ['clean_seed', 'residue', 'early']),
    brown_rust: p('গমের পাতার মরিচা রোগ', [], ['clean_seed', 'residue', 'early']),
    smut: p('গমের লুজ স্মাট বা ঝুল রোগ', [], ['clean_seed', 'residue', 'no_own_seed']),
  } },
  maize: { cropId: 3, of: { leaf_blight: p('ভুট্টার পাতা ঝলসানো রোগ', [], ['tolerant', 'residue', 'no_own_seed']) } },
  sugarcane: { cropId: 4, of: {
    sett_rot: p('আখের বীজ পঁচা রোগ', ['pull_plants', 'drainage'], ['tolerant', 'no_own_seed']),
    smut: p('আখের কালো শীষ রোগ', ['pull_plants'], ['clean_seed', 'early', 'no_ratoon'], { spray: false }),
  } },
  cotton: { cropId: 7, of: { leaf_hopper_jassids: p('তুলার জেসিড পোকা', ['hand_net', 'ash', 'clean'], ['early', 'balanced', 'spacing'], { kind: 'pest' }) } },
  groundnut: { cropId: 9, of: { early_leaf_spot: TIKKA, late_leaf_spot: TIKKA, rust: p('চীনাবাদামের পাতার মরিচা রোগ', ['cut_parts', 'clean'], ['residue', 'tolerant']) } },
  blackgram: { cropId: 12, of: { yellow_mosaic: p('মাসকলাইয়ের মোজাইক রোগ', ['pull_plants'], ['clean_seed', 'tolerant']) } },
  mango: { cropId: 24, of: {
    anthracnose: p('আমের এনথ্রাকনোজ', ['fallen', 'prune', 'clean']),
    die_back: p('আমের আগা মরা রোগ', ['prune', 'balanced', 'steady_water', 'clean'], [], { kind: 'fungus' }),
    gall_midge: p('আমের গলমাছি', ['cut_parts', 'prune', 'clean'], [], { kind: 'pest' }),
    powdery_mildew: p('আমের পাউডারি মিলডিউ রোগ', ['prune', 'clean'], [], { kind: 'fungus' }),
    sooty_mould: p('আমের শুটি মোল্ড', ['cut_parts', 'prune'], [], { kind: 'fungus' }),
    cutting_weevil: p('আমের পাতাকাটা উইভিল', ['fallen', 'prune', 'clean', 'deep_plough'], [], { kind: 'pest' }),
  } },
  guava: { cropId: 27, of: {
    anthracnose: p('পেয়ারার এনথ্রাকনোজ রোগ', ['cut_parts', 'fallen']),
    scab: p('পেয়ারার স্ক্যাব রোগ', ['dry_work', 'clean']),
  } },
  lemon: { cropId: 32, of: {
    citrus_canker: p('লেবুর ক্যাংকার রোগ', ['pull_plants', 'dry_work']),
    sooty_mould: p('লেবুর সুটিমোল্ড রোগ', ['cut_parts']),
    spider_mites: p('লেবুর মাকড়', ['cut_parts'], [], { kind: 'pest' }),
  } },
  papaya: { cropId: 36, of: {
    mealybug: p('পেপের মিলিবাগ বা ছাতরা পোকা', ['cut_parts', 'hand_kill'], [], { kind: 'pest' }),
    leaf_curl: p('পেপের ভাইরাসজনিত পাতা কুচকানো রোগ', ['pull_plants'], ['clean_seed'], { kind: 'virus' }),
    mosaic: p('পেপের ভাইরাসজনিত মোজাইক রোগ', ['pull_plants'], ['clean_seed'], { kind: 'virus' }),
  } },
  watermelon: { cropId: 37, of: { downy_mildew: p('তরমুজের ডাউনি মিলডিউ রোগ', ['cut_parts', 'clean', 'drainage'], ['early', 'balanced', 'tolerant', 'no_own_seed']) } },
  banana: { cropId: 40, of: {
    cordana: p('কলার কর্ডানা দাগ রোগ', [], ['residue', 'spacing', 'no_own_seed']),
    panama_wilt: p('কলার পানামা রোগ', ['pull_plants', 'replant_clean', 'clean'], ['rest4', 'rotate', 'no_own_seed'], { spray: false }),
    sigatoka: p('কলার সিগাটোকা রোগ', ['cut_parts', 'balanced']),
  } },
  bean: { cropId: 67, of: {
    rust: p('শিমের মরিচা রোগ', ['cut_parts'], [], { kind: 'fungus' }),
    mosaic_virus: p('সিমের ভাইরাসজনিত রোগ', ['pull_plants'], [], { kind: 'virus' }),
  } },
  potato: { cropId: 69, of: { late_blight: p('আলুর নাবী ধ্বসা রোগ', ['drainage', 'no_urea'] /* the guide's morning irrigation is left out: BARI says stop */, ['tolerant', 'balanced', 'rotate', 'no_own_seed']) } },
  potatotuber: { cropId: 69, of: {
    soft_rot: p('আলুর নরম পচা রোগ', ['pull_plants', 'drainage'], [], { spray: false }),
    common_scab: p('আলুর স্ক্যাব রোগ', [], ['clean_seed', 'no_urea']),
  } },
  tomatofruit: { cropId: 80, of: {
    blossom_end_rot: p('টমেটোর ব্লোজম ইন্ড রট রোগ', ['mulch', 'steady_water', 'balanced'], [], { spray: false }),
    pest_damage: p('টমেটোর ফল ছিদ্রকারী পোকা', ['pick_bored', 'fallen'], ['early', 'balanced'], { kind: 'pest' }),
  } },
  eggplant: { cropId: 70, of: {
    little_leaf: p('বেগুনের ক্ষুদে পাতা রোগ', ['pull_plants']),
    mosaic_virus: p('বেগুনের ভাইরাসজনিত মোজাইক রোগ', ['pull_plants'], [], { kind: 'virus' }),
    white_mold: p('বেগুনের হোয়াইট মোল্ড রোগ', ['cut_parts', 'no_flood'], ['deep_plough'], { kind: 'fungus' }),
    fruit_shoot_borer: p('বেগুনের ডগা ও ফল ছিদ্রকারী পোকা', ['weekly_pick', 'pheromone'], ['early', 'balanced', 'spacing'], { kind: 'pest' }),
    wilt: p('বেগুনের ঢলেপড়া রোগ', ['pull_plants', 'clean']),
  } },
  ashgourd: { cropId: 74, of: {
    downy_mildew: p('চালকুমড়ার ডাউনি মিলডিউ রোগ', ['cut_parts', 'clean', 'drainage'], ['early', 'balanced', 'tolerant', 'no_own_seed']),
    leaf_curl: p('চালকুমড়ার লিফ কার্ল রোগ', ['pull_plants'], ['clean_seed', 'tolerant'], { kind: 'virus' }),
    leaf_miner: p('চালকুমড়ার পাতা সুড়ঙ্গকারী পোকা', ['cut_parts', 'sticky_trap'], [], { kind: 'pest' }),
  } },
  cauliflower: { cropId: 75, of: { black_rot: p('ফুলকপির ব্লাক রট রোগ', ['cut_parts']) } },
  tomato: { cropId: 80, of: {
    late_blight: p('টমেটো নাবী ধ্বসা রোগ', ['morning_water', 'drainage', 'no_urea'], ['tolerant', 'balanced', 'rotate', 'no_own_seed']),
    early_blight: p('টমেটোর আগাম ধ্বসা রোগ', ['balanced'], ['tolerant', 'rotate', 'no_own_seed']),
    leaf_curl: p('টমেটো লিফ কার্ল রোগ', ['pull_plants'], ['clean_seed', 'tolerant'], { kind: 'virus' }),
  } },
  radish: { cropId: 82, of: {
    flea_beetle: p('মূলার ফ্লি বিটল পোকা', ['hand_net', 'net_cover', 'ash', 'clean'], ['early', 'balanced'], { kind: 'pest' }),
    mosaic_virus: p('মূলার মোজাইক রোগ', ['pull_plants', 'tools', 'clean'], ['early', 'balanced', 'no_own_seed']),
  } },
  taro: { cropId: 91, of: { leaf_blight: p('কচুর ব্লাইট রোগ', ['cut_parts', 'clean'], ['rotate', 'no_own_seed']) } },
  malabar: { cropId: 93, of: { anthracnose_leaf_spot: p('পুইশাকের পাতার দাগরোগ', ['cut_parts'], ['clean_seed'], { kind: 'fungus' }) } },
  chili: { cropId: 104, of: {
    whitefly: p('মরিচের সাদা মাছি পোকা', ['sticky_trap', 'light_trap'], [], { kind: 'pest' }),
    leaf_curl: p('মরিচের ভাইরাসজনিত রোগ', ['pull_plants'], ['clean_seed', 'balanced'], { kind: 'virus' }),
    leaf_spot: p('মরিচের পাতার দাগ রোগ', ['pull_plants', 'root_water'], ['clean_seed', 'balanced']),
  } },
  onion: { cropId: 106, of: { purple_blotch: p('পেঁয়াজের পার্পল ব্লচ রোগ', ['cut_parts', 'clean', 'balanced'], ['rotate', 'spacing']) } },
  turmeric: { cropId: 109, of: {
    leaf_blotch: p('হলুদের পাতার দাগরোগ', ['cut_parts'], ['balanced', 'residue'], { kind: 'fungus' }),
    rhizome_disease_root: p('হলুদের কন্দ পচা রোগ', ['cut_parts'], ['clean_seed', 'tolerant'], { kind: 'fungus' }),
  } },
  betel: { cropId: 116, of: { fungal_brown_spot_disease: p('পানের পাতার দাগ রোগ', ['cut_parts', 'clean'], ['tolerant', 'rotate', 'no_own_seed']) } },
  jute: { cropId: 121, of: {
    dieback: p('পাটের আগা মড়া রোগ', ['pull_plants', 'clean', 'drainage'], ['residue', 'rotate']),
    mosaic: p('পাটের মোজাইক রোগ', [], ['clean_seed', 'no_own_seed']),
  } },
  mustard: { cropId: 122, of: {
    aphid: p('সরিষার জাবপোকা বা এফিড', ['hand_kill', 'cut_parts', 'ladybirds'], ['early'], { kind: 'pest' }),
    flea_beetle: p('সরিষার ফ্লি বিটল পোকা', ['hand_net', 'net_cover', 'ash', 'clean'], ['early', 'balanced'], { kind: 'pest' }),
  } },
};

// What BARI's handbook adds (engine/cropSolution.js joins the two): `page` is the printed page, `kind` the sort of organism
// the book names, steps as above. Checked by `node scripts/fetch/bari_handbook.mjs`. Its varieties, sprays and doses are
// left out, and so is a problem whose name in the book is not clearly the class (wheat foot rot, brinjal গুচ্ছপাতা).
const b = (title, page, kind, next = [], now = []) => ({ title, page, kind, next, now });
export const BOOK_REMEDIES = {
  wheat: {
    spot_blotch: b('গমের পাতার দাগ রোগ', '২৭–২৮', 'fungus', ['clean_seed', 'residue']),
    brown_rust: b('গমের পাতার মরিচা রোগ', '২৭', 'fungus', ['tolerant', 'balanced']),
    smut: b('গমের আলগা ঝুল রোগ', '২৯', 'fungus', ['clean_seed', 'tolerant']),
  },
  maize: { leaf_blight: b('ভুট্টার পাতা ঝলসানো রোগ', '৯০', 'fungus', ['tolerant', 'residue']) },
  lentil: { rust: b('মসুরের মরিচা রোগ', '১৩৩', 'fungus', ['residue', 'tolerant']) },
  blackgram: {
    cercospora_leaf_spot: b('মাসকলাইয়ের পাতার দাগ রোগ', '১৬২', 'fungus', ['tolerant']),
    yellow_mosaic: b('মাসকলাইয়ের হলদে মোজাইক রোগ', '১৬৩', 'virus', ['clean_seed'], ['pull_plants']),
  },
  mustard: { alternaria: b('সরিষার পাতা ঝলসানো রোগ', '২১১', 'fungus', ['tolerant', 'clean_seed']) },
  groundnut: {
    early_leaf_spot: b('চীনাবাদামের পাতার দাগ রোগ', '২৪১', 'fungus', ['clean']),
    late_leaf_spot: b('চীনাবাদামের পাতার দাগ রোগ', '২৪১', 'fungus', ['clean']),
    rust: b('চীনাবাদামের মরিচা রোগ', '২৪২', 'fungus', ['residue']),
  },
  potato: { late_blight: b('আলুর মড়ক বা নাবী ধ্বসা রোগ', '৩৩৩', 'fungus', ['clean_seed'], ['stop_water']) },
  potatotuber: {
    common_scab: b('আলুর দাদ রোগ', '৩৩৫–৩৩৬', null, ['clean_seed']),
    black_scurf: b('আলুর স্টেম ক্যাঙ্কার বা স্কার্ফ রোগ', '৩৩৭', null, ['clean_seed', 'shallow']),
    soft_rot: b('আলুর নরম পচা রোগ', '৩৩৯', null, ['clean_seed', 'early'], ['less_water', 'sort_store']),
    blackleg: b('আলুর কালো পা ও নরম পচা রোগ', '৩৩৯', null, ['clean_seed', 'early'], ['less_water', 'sort_store']),
    brown_rot: b('আলুর ব্যাকটেরিয়াজনিত ঢলে পড়া রোগ', '৩৪০', 'bacterium', ['clean_seed'], ['pull_plants', 'stop_water']),
    dry_rot: b('আলুর শুকনো পচা রোগ', '৩৪১', 'fungus', ['early'], ['sort_store', 'cure', 'no_injured']),
  },
  eggplant: {
    phomopsis_blight: b('বেগুনের কাণ্ড পচা ও ফল পচা (ফমপসি)', '৪৬০–৪৬১', null, ['clean_seed', 'rotate', 'residue'], ['loosen']),
    wilt: b('বেগুনের ঢলেপড়া রোগ', '৪৬১', null, ['tolerant'], ['pull_plants']),
  },
  guava: { anthracnose: b('পেয়ারার এ্যানথ্রাকনোজ রোগ', '৫৪–৫৫', 'fungus', [], ['fallen']) },
  banana: { panama_wilt: b('কলার পানামা রোগ', '৩৪', 'fungus', ['tolerant'], ['pull_plants']) },
  lemon: { citrus_canker: b('কমলা ও লেবুজাতীয় ফলের ক্যাঙ্কার', '৯৩', 'bacterium', [], ['cut_parts']) },
};

// Videos made by the government's own agriculture offices for exactly this problem (title, channel and length read from the
// video's page on CHECKED). Nobody has yet compared what they say with the steps above, and they may name a spray, so the
// card offers them as something to watch, never as the app's advice. Private and company channels are not listed.
export const VIDEOS = {
  rice: { blast: { id: 'ciH70hrae7Q', title: 'ধানের ব্লাস্ট রোগ ও এর প্রতিকার', by: { bn: 'কৃষি তথ্য সার্ভিস, খুলনা', en: 'Agriculture Information Service, Khulna' }, seconds: 215 } },
  potato: { late_blight: { id: 'BMKekNah6DE', title: 'আলুর নাবি ধ্বসা রোগ', by: { bn: 'কৃষি মন্ত্রণালয়', en: 'Ministry of Agriculture' }, seconds: 125 } },
  eggplant: { fruit_shoot_borer: { id: 'K2ySN8DPTUQ', title: 'বেগুনের ডগা ও ফল ছিদ্রকারী পোকার আক্রমণ ও করণীয়', by: { bn: 'কৃষি তথ্য সার্ভিস', en: 'Agriculture Information Service' }, seconds: 199 } },
};
