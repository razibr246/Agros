// Companion crops (সাথী ফসল): a second crop on the same land at the same time (intercrop), sown into a crop before it
// is cut (relay), or mixed in. Hand-entered from field trials that were opened and read on CHECKED; every number is the
// paper's own (yield t/ha, LER, BCR, Tk/ha, days, kg/ha). Day counts marked `fromDates` were worked out from the dates
// the paper gives, not printed in it. Nothing here is a recommendation for a particular field: it is what a trial found.
// Never add a record, a number or a fertiliser dose from memory: open the source, copy it, set CHECKED.
//
// role of each crop in a pair: `main` keeps its full stand, `partner` is the added crop.
// fert: the trial's dose for the whole plot, per hectare, with what it is a dose of:
//   nutrient: kg of the element (N, P, K, S, Zn, B), or of the oxide where `oxide` is set (P2O5, K2O)
//   product:  kg of urea, TSP, MoP, gypsum as bought
//   asWritten: the paper's numbers, kept as written because they are ambiguous (see `fertNote`)
// steps: what was done, by day after the main crop was sown or transplanted (negative = before it).

export const CHECKED = '2026-12-17';

export const KIND = {
  intercrop: { bn: 'সারিতে সাথী ফসল', en: 'Row intercrop', help: { bn: 'দুই ফসল একসঙ্গে, নির্দিষ্ট সারির অনুপাতে।', en: 'Both crops at once, in a set ratio of rows.' } },
  relay: { bn: 'রিলে (আগের ফসল কাটার আগেই বোনা)', en: 'Relay (sown before the last crop is cut)', help: { bn: 'আগের ফসল মাঠে থাকতেই পরের ফসলের বীজ ছিটানো, যাতে মাটির রস কাজে লাগে আর সময় বাঁচে।', en: 'Seed goes into the standing crop, to use the soil’s moisture and save days.' } },
  mixed: { bn: 'মিশ্র ফসল (ছিটিয়ে)', en: 'Mixed (broadcast)', help: { bn: 'এক ফসল সারিতে, অন্যটা ছিটিয়ে বা একসঙ্গে মিশিয়ে।', en: 'One crop in rows, the other broadcast or mixed in.' } },
};

export const EVIDENCE = {
  bd2: { rank: 3, bn: 'বাংলাদেশে মাঠ পরীক্ষা, দুই মৌসুম', en: 'Bangladesh field trial, two seasons' },
  bd1: { rank: 2, bn: 'বাংলাদেশে মাঠ পরীক্ষা, এক মৌসুম', en: 'Bangladesh field trial, one season' },
  abroad: { rank: 1, bn: 'বাংলাদেশের বাইরে (ভারত), পর্যালোচনায় উল্লেখ', en: 'Outside Bangladesh (India), cited in a review' },
};

const P = {
  tomato: { bn: 'টমেটো', en: 'Tomato' }, spinach: { bn: 'পালংশাক', en: 'Spinach' }, danta: { bn: 'ডাঁটা', en: 'Danta (stem amaranth)' },
  pea: { bn: 'মটরশুঁটি', en: 'Garden pea' }, redAmaranth: { bn: 'লালশাক', en: 'Red amaranth' }, wheat: { bn: 'গম', en: 'Wheat' },
  mustard: { bn: 'সরিষা', en: 'Mustard' }, lentil: { bn: 'মসুর', en: 'Lentil' }, aman: { bn: 'রোপা আমন', en: 'T. Aman rice' },
  mungbean: { bn: 'মুগ', en: 'Mungbean' }, sesame: { bn: 'তিল', en: 'Sesame' }, boro: { bn: 'বোরো ধান (শুকনো জমিতে সরাসরি বোনা)', en: 'Boro rice (dry direct-seeded)' },
  gimaKalmi: { bn: 'গিমা কলমি', en: 'Gima kalmi' }, jute: { bn: 'পাট', en: 'Jute' },
};
export const PARTNER_NAMES = P;

const TOMATO_SRC = {
  title: 'Agro-economic performance of tomato intercropped with vegetables and legumes under different plant population',
  who: 'M. Rahman et al., BARI Regional Agricultural Research Station, Cumilla', journal: 'Bangladesh Agronomy Journal 29(1): 71–75', year: 2026,
  url: 'https://banglajol.info/index.php/BAJ/article/download/94649/60639',
};
const TOMATO_PLACE = { bn: 'বারি আঞ্চলিক কেন্দ্র, কুমিল্লা (AEZ-19), রবি ২০২৫–২৬', en: 'BARI regional station, Cumilla (AEZ-19), Rabi 2025–26', lat: 23.46, lon: 91.18 };
// Fertiliser used on every tomato plot (BARC 2024 guide), the same for the companion plots.
const TOMATO_FERT = { basis: 'nutrient', perHa: { N: 160, P: 60, K: 80, S: 28, Zn: 3, B: 1.5 } };
const tomatoSteps = (partner, rows, days) => [
  { day: -30, bn: 'বীজতলায় টমেটোর চারা (বারি টমেটো-১৫) তৈরি; ৩০ দিনের চারা লাগানো হয়েছিল।', en: 'Raise tomato seedlings (BARI Tomato-15) in a seedbed; 30-day-old seedlings were planted.' },
  { day: 0, bn: 'শেষ চাষে অর্ধেক গোবর আর পুরো ফসফরাস, সালফার, দস্তা, বোরন মাটিতে মেশানো; বাকি গোবর চারার গর্তে।', en: 'At the last ploughing: half the cow dung and all the P, S, Zn and B into the soil; the rest of the dung in the planting pits.' },
  { day: 0, bn: `টমেটো সারি থেকে সারি ৬০ সেমি, গাছ থেকে গাছ ৪০ সেমি। একই দিনে দুই টমেটো সারির মাঝে ${rows.bn}।`, en: `Tomato 60 cm between rows, 40 cm between plants. The same day, between two tomato rows: ${rows.en}.` },
  { day: 15, bn: 'নাইট্রোজেন (ইউরিয়া) আর পটাশের (এমওপি) অর্ধেক।', en: 'Half the nitrogen (urea) and potash (MoP).' },
  { day: 35, bn: 'বাকি অর্ধেক নাইট্রোজেন আর পটাশ।', en: 'The other half of the nitrogen and potash.' },
  { day: days, fromDates: true, bn: `${partner.bn} তোলা (বাজারে বেচার মতো হলে)।`, en: `${partner.en} harvested (at market size).` },
  { day: 70, fromDates: true, bn: 'টমেটো তোলা শুরু (রং ধরা থেকে পাকা), চলেছে ১১৮তম দিন পর্যন্ত।', en: 'Tomato picking starts (turning to red ripe) and ran to day 118.' },
];

export const INTERCROPS = [
  {
    id: 'tomato_spinach', kind: 'intercrop', main: 'tomato', partner: 'spinach', evidence: 'bd1', verdict: 'best',
    pattern: { main: 1, partner: 3, note: { bn: 'প্রতি দুই টমেটো সারির মাঝে ৩ সারি পালং, সারি ২০ সেমি, গাছ ১৫ সেমি', en: '3 rows of spinach between each pair of tomato rows, rows 20 cm, plants 15 cm' } },
    varieties: { bn: 'বারি টমেটো-১৫, বারি পালংশাক-২', en: 'BARI Tomato-15, BARI Palongshak-2' },
    partnerDays: { from: 0, to: 32 }, mainDays: { from: 0, to: 118 },
    findings: {
      mainSole: 66.03, mainWith: 63.33, partnerYield: 12.23, eqYield: 81.68, eqOf: 'tomato', bcr: 3.95, bcrSole: 3.06, unit: 't/ha',
      bn: 'টমেটোর ফলন একা ৬৬.০৩, পালংয়ের সঙ্গে ৬৩.৩৩ টন/হেক্টর (পরিসংখ্যানে পার্থক্য নেই)। বাড়তি পালং ১২.২৩ টন/হেক্টর। খরচের তুলনায় আয় (BCR) ৩.৯৫, একা টমেটোয় ৩.০৬ — পরীক্ষার সবচেয়ে লাভের জোড়া।',
      en: 'Tomato 66.03 t/ha alone, 63.33 with spinach (not significantly different). Spinach added 12.23 t/ha. Benefit-cost ratio 3.95 against 3.06 for tomato alone, the most profitable pair in the trial.',
    },
    fert: TOMATO_FERT, place: TOMATO_PLACE, source: TOMATO_SRC,
    steps: tomatoSteps(P.spinach, { bn: '৩ সারি পালং (সারি ২০ সেমি, গাছ ১৫ সেমি)', en: '3 rows of spinach (rows 20 cm, plants 15 cm)' }, 32),
    cautions: [{ bn: 'এক মৌসুমের, এক জায়গার পরীক্ষা (কুমিল্লা)। আপনার জমিতে ফল অন্য রকম হতে পারে।', en: 'One season at one place (Cumilla). Your field may differ.' }],
  },
  {
    id: 'tomato_pea', kind: 'intercrop', main: 'tomato', partner: 'pea', evidence: 'bd1', verdict: 'good',
    pattern: { main: 1, partner: 2, note: { bn: 'প্রতি দুই টমেটো সারির মাঝে ২ সারি মটর, সারি ৩০ সেমি, গাছ ১৫ সেমি', en: '2 rows of pea between each pair of tomato rows, rows 30 cm, plants 15 cm' } },
    varieties: { bn: 'বারি টমেটো-১৫, বারি মটরশুঁটি-৩', en: 'BARI Tomato-15, BARI Motorshuti-3' },
    partnerDays: { from: 0, to: 66 }, mainDays: { from: 0, to: 118 },
    findings: {
      mainSole: 66.03, mainWith: 58.0, partnerYield: 5.1, eqYield: 80.95, eqOf: 'tomato', bcr: 3.72, bcrSole: 3.06, unit: 't/ha',
      bn: 'টমেটো ৫৮.০০ টন/হেক্টর (একা ৬৬.০৩), সঙ্গে মটরশুঁটি ৫.১০ টন/হেক্টর। BCR ৩.৭২ (একা টমেটো ৩.০৬)। ডাল ফসল, তাই মাটিতে নাইট্রোজেনও যোগ করে বলে লেখকেরা উল্লেখ করেছেন।',
      en: 'Tomato 58.00 t/ha (66.03 alone) plus 5.10 t/ha of pea pods. BCR 3.72 (3.06 alone). A pulse, which the authors note adds nitrogen to the soil.',
    },
    fert: TOMATO_FERT, place: TOMATO_PLACE, source: TOMATO_SRC,
    steps: [...tomatoSteps(P.pea, { bn: '২ সারি মটর (সারি ৩০ সেমি, গাছ ১৫ সেমি)', en: '2 rows of pea (rows 30 cm, plants 15 cm)' }, 59).slice(0, 5),
      { day: 59, fromDates: true, bn: 'মটরশুঁটি তোলা শুরু, কয়েকবারে, চলেছে ৬৬তম দিন পর্যন্ত।', en: 'Pea pods picked several times, from day 59 to day 66.' },
      { day: 70, fromDates: true, bn: 'টমেটো তোলা শুরু, চলেছে ১১৮তম দিন পর্যন্ত।', en: 'Tomato picking starts and ran to day 118.' }],
    cautions: [{ bn: 'টমেটোর ফলন একার চেয়ে কম হয়েছে; বাড়তি আয় এসেছে মটর থেকে।', en: 'Tomato yielded less than alone; the gain came from the pea.' }],
  },
  {
    id: 'tomato_danta', kind: 'intercrop', main: 'tomato', partner: 'danta', evidence: 'bd1', verdict: 'good',
    pattern: { main: 1, partner: 3, note: { bn: 'প্রতি দুই টমেটো সারির মাঝে ৩ সারি ডাঁটা, সারি ২০ সেমি, গাছ ১০ সেমি', en: '3 rows of danta between each pair of tomato rows, rows 20 cm, plants 10 cm' } },
    varieties: { bn: 'বারি টমেটো-১৫, বারি ডাঁটা-৩', en: 'BARI Tomato-15, BARI Danta-3' },
    partnerDays: { from: 0, to: 39 }, mainDays: { from: 0, to: 118 },
    findings: {
      mainSole: 66.03, mainWith: 55.23, partnerYield: 14.53, eqYield: 72.67, eqOf: 'tomato', bcr: 3.57, bcrSole: 3.06, unit: 't/ha',
      bn: 'বাড়তি ফসলের মধ্যে ডাঁটার ফলন সবচেয়ে বেশি, ১৪.৫৩ টন/হেক্টর। তবে টমেটো নেমেছে ৫৫.২৩ টন/হেক্টরে (একা ৬৬.০৩)। BCR ৩.৫৭ (একা ৩.০৬)।',
      en: 'Danta gave the biggest added harvest, 14.53 t/ha, but tomato fell to 55.23 t/ha (66.03 alone). BCR 3.57 (3.06 alone).',
    },
    fert: TOMATO_FERT, place: TOMATO_PLACE, source: TOMATO_SRC,
    steps: tomatoSteps(P.danta, { bn: '৩ সারি ডাঁটা (সারি ২০ সেমি, গাছ ১০ সেমি)', en: '3 rows of danta (rows 20 cm, plants 10 cm)' }, 39),
    cautions: [{ bn: 'ডাঁটার সঙ্গে টমেটো গাছ সবচেয়ে খাটো হয়েছে; লেখকদের ধারণা গোড়ায় পানি ও খাবারের টানাটানি।', en: 'Tomato plants were shortest with danta; the authors put it down to competition for water and food at the roots.' }],
  },
  {
    id: 'tomato_redamaranth', kind: 'intercrop', main: 'tomato', partner: 'redAmaranth', evidence: 'bd1', verdict: 'avoid',
    pattern: { main: 1, partner: 3, note: { bn: 'প্রতি দুই টমেটো সারির মাঝে ৩ সারি লালশাক, সারি ২০ সেমি, গাছ ১০ সেমি', en: '3 rows of red amaranth between each pair of tomato rows, rows 20 cm, plants 10 cm' } },
    varieties: { bn: 'বারি টমেটো-১৫, বারি লালশাক-১', en: 'BARI Tomato-15, BARI Lalshak-1' },
    partnerDays: { from: 0, to: 28 }, mainDays: { from: 0, to: 118 },
    findings: {
      mainSole: 66.03, mainWith: 47.33, partnerYield: 7.13, eqYield: 54.46, eqOf: 'tomato', bcr: 2.85, bcrSole: 3.06, unit: 't/ha',
      bn: 'এই জোড়ায় লোকসান: টমেটো ৪৭.৩৩ টন/হেক্টর (একা ৬৬.০৩, প্রায় ২৮% কম), BCR ২.৮৫ — একা টমেটোর ৩.০৬-এর চেয়েও কম।',
      en: 'This pair lost: tomato 47.33 t/ha (66.03 alone, about 28% less) and BCR 2.85, below 3.06 for tomato alone.',
    },
    fert: TOMATO_FERT, place: TOMATO_PLACE, source: TOMATO_SRC,
    steps: [],
    cautions: [{ bn: 'শুরুর দিকে লালশাক টমেটোর আলো আর জায়গা কেড়ে নেয়; টমেটোর সঙ্গে লালশাক না দেওয়াই ভালো।', en: 'Early on, red amaranth took the tomato’s light and space; better not to pair them.' }],
  },
  {
    id: 'wheat_mustard', kind: 'intercrop', main: 'wheat', partner: 'mustard', evidence: 'bd1', verdict: 'best',
    pattern: { main: 3, partner: 1, note: { bn: '৩ সারি গম, ১ সারি সরিষা, আবার ৩ সারি গম…', en: '3 rows of wheat, 1 row of mustard, 3 rows of wheat…' } },
    varieties: { bn: 'বারি গম-৩০, বারি সরিষা-১৬', en: 'BARI Gom-30, BARI Sarisha-16' },
    partnerDays: { from: 0, to: 100 }, mainDays: { from: 0, to: 120 },
    findings: {
      mainSole: 3.4, mainWith: 3.4, partnerYield: 0.46, eqYield: 5.03, eqOf: 'wheat', ler: 1.45, bcr: 2.04, unit: 't/ha',
      bn: 'গমের ফলন একা যতটা (৩.৪ টন/হেক্টর) ৩:১ সারিতেও ততটাই, সঙ্গে বাড়তি সরিষা ০.৪৬ টন/হেক্টর। জমি সমতুল্য অনুপাত (LER) ১.৪৫: একই ফসল আলাদা জমিতে পেতে ৪৫% বেশি জমি লাগত। BCR ২.০৪। সরিষার সারি বাড়ালে গমের ফলন কমেছে।',
      en: 'Wheat gave the same 3.4 t/ha in 3:1 rows as alone, plus 0.46 t/ha of mustard. Land equivalent ratio 1.45: growing the same on separate plots would have needed 45% more land. BCR 2.04. More mustard rows cut the wheat.',
    },
    fert: { basis: 'nutrient', oxide: true, perHa: { N: 100, P2O5: 80, K2O: 30, S: 20 } },
    place: { bn: 'শেরেবাংলা কৃষি বিশ্ববিদ্যালয়, ঢাকা, রবি ২০১৫–১৬', en: 'Sher-e-Bangla Agricultural University, Dhaka, Rabi 2015–16', lat: 23.77, lon: 90.38 },
    source: { title: 'Production potential and competitive indices of mustard based intercropping with wheat under different row ratios', who: 'P.K. Biswas, H. Chakma, T.S. Roy, Sher-e-Bangla Agricultural University', journal: 'Bangladesh Agronomy Journal 22(2): 161–169', year: 2019, url: 'https://distantreader.org/stacks/journals-ojs/baj/baj-47644.pdf' },
    steps: [
      { day: 0, bn: 'শেষ চাষে টিএসপি, এমওপি, জিপসাম পুরোটা আর ইউরিয়ার অর্ধেক।', en: 'At the last ploughing: all the TSP, MoP and gypsum and half the urea.' },
      { day: 0, bn: 'একই দিনে দুটোই বোনা (পরীক্ষায় ২৪ নভেম্বর): ৩ সারি গম, ১ সারি সরিষা পালা করে।', en: 'Sow both the same day (24 November in the trial): 3 rows of wheat, then 1 of mustard, in turn.' },
      { day: null, bn: 'বাকি অর্ধেক ইউরিয়া ফুল আসার আগে (কত দিনে, পত্রে লেখা নেই)।', en: 'The other half of the urea before flowering (the paper does not give the day).' },
      { day: null, bn: 'দুবার হাতে নিড়ানি; সেচ দেওয়া হয়েছে যেন পানির টান না পড়ে।', en: 'Two hand weedings; watered so the crop never ran short.' },
      { day: 100, bn: 'সরিষা কাটা।', en: 'Mustard cut.' },
      { day: 120, bn: 'গম কাটা।', en: 'Wheat cut.' },
    ],
    cautions: [
      { bn: 'এক মৌসুমের পরীক্ষা, ঢাকায়, পর্যাপ্ত সেচে। সারির দূরত্ব পত্রে আলাদা করে লেখা নেই।', en: 'One season, in Dhaka, fully watered. The paper does not give the row spacing.' },
      { bn: '২:২ বা ৩:২ সারিতে গমের ফলন প্রায় অর্ধেক হয়ে গেছে (১.৮৭–১.৯০ টন/হেক্টর)। ৩:১-এর বেশি সরিষা দেবেন না।', en: 'In 2:2 or 3:2 rows wheat nearly halved (1.87–1.90 t/ha). Do not go beyond 1 mustard row in 4.' },
    ],
  },
  {
    id: 'lentil_mustard', kind: 'intercrop', main: 'lentil', partner: 'mustard', evidence: 'bd2', verdict: 'best',
    pattern: { main: 3, partner: 1, note: { bn: '৩ সারি মসুর, ১ সারি সরিষা (সারি ৩০ সেমি, গাছ ২০ সেমি)', en: '3 rows of lentil, 1 row of mustard (rows 30 cm, plants 20 cm)' } },
    varieties: { bn: 'বারি মসুর-৬, বারি সরিষা-১৫', en: 'BARI Masur-6, BARI Sarisha-15' },
    partnerDays: null, mainDays: { from: 0, to: 112 },
    findings: {
      mainSole: 1.91, mainWith: 1.61, eqYield: 2.29, eqOf: 'lentil', ler: 1.65, bcr: 2.29, unit: 't/ha',
      bn: 'মসুর একা ১.৯১ টন/হেক্টর; সাথী সরিষায় মসুর ১৭–৩৪% কমেছে, কিন্তু সরিষায় তা পুষিয়ে গেছে। সেরা জোড়ায় LER ১.৬৫, মসুর-সমতুল্য ফলন ২.২৯ টন/হেক্টর, নিট আয় ১,০৩,২০০ টাকা/হেক্টর, BCR ২.২৯।',
      en: 'Lentil alone 1.91 t/ha; with mustard it fell 17–34%, made up by the mustard. The best pair: LER 1.65, lentil-equivalent yield 2.29 t/ha, net return Tk 1,03,200/ha, BCR 2.29.',
    },
    fert: { basis: 'asWritten', perHa: { N: 50, P: 90, K: 40, S: 102 }, extra: { bn: 'গোবর ৫ টন/হেক্টর', en: 'Cow dung 5 t/ha' } },
    fertNote: { bn: 'পত্রে "৫০-৯০-৪০-১০২ কেজি NPKS/হেক্টর, ইউরিয়া, টিএসপি, এমওপি ও জিপসাম দিয়ে" লেখা — এটা পুষ্টি উপাদানের কেজি না সারের বস্তার কেজি, পরিষ্কার নয়। মাপ ঠিক করতে উপজেলা কৃষি অফিসে জিজ্ঞেস করুন।', en: 'The paper writes "50-90-40-102 kg NPKS/ha through urea, TSP, MoP and gypsum": it is not clear whether these are kilos of nutrient or of fertiliser. Ask the upazila agriculture office before you use it.' },
    place: { bn: 'বারি আঞ্চলিক কেন্দ্র, রহমতপুর, বরিশাল (AEZ-12), রবি ২০১৩–১৪ ও ২০১৪–১৫', en: 'BARI regional station, Rahmatpur, Barishal (AEZ-12), Rabi 2013–14 and 2014–15', lat: 22.8, lon: 90.3 },
    source: { title: 'Determining the best lentil and mustard intercrop combination to improve biomass yield and economic returns in southern region of Bangladesh', who: 'Rojina Akter et al., BARI', journal: 'International Journal of Environmental & Agriculture Research (IJOEAR), Aug 2018', year: 2018, url: 'https://ijoear.com/assets/articles_menuscripts/file/IJOEAR-AUG-2018-4.pdf' },
    steps: [
      { day: 0, bn: 'সব সার আর গোবর শেষ চাষে, একবারেই (মসুর ও সাথী প্লটে)।', en: 'All the fertiliser and the dung at the last ploughing, in one go (lentil and companion plots).' },
      { day: 0, bn: 'একই দিনে দুটোই বোনা (পরীক্ষায় ১৯ নভেম্বর): ৩ সারি মসুর, ১ সারি সরিষা পালা করে।', en: 'Sow both the same day (19 November in the trial): 3 rows of lentil, then 1 of mustard, in turn.' },
      { day: null, bn: 'দরকারমতো নিড়ানি, সেচ আর পোকা দমন।', en: 'Weeding, watering and pest control as needed.' },
      { day: 112, fromDates: true, bn: 'মসুর তোলা (পরীক্ষায় ১১ মার্চ; পত্রে "১২০ দিন" লেখা, তারিখ ধরে প্রায় ১১২ দিন)।', en: 'Lentil harvested (11 March in the trial; the paper says "120 days", the dates give about 112).' },
    ],
    cautions: [
      { bn: 'সেরা জোড়াটিকে সারাংশে "১ সারি মসুর + ৩ সারি সরিষা" বলা হয়েছে, কিন্তু পদ্ধতি অংশে একই নম্বরের জোড়া "প্রতি ৩ সারি মসুরের মাঝে ১ সারি সরিষা"। এখানে পদ্ধতি অংশ ধরা হয়েছে।', en: 'The summary calls the best pair "1 row lentil + 3 rows mustard", but the methods describe the same treatment as "1 row of mustard between every 3 rows of lentil". The methods are followed here.' },
      { bn: 'বরিশালের বেলে দোআঁশ, pH ৭.৫ মাটিতে পরীক্ষা।', en: 'Tested on sandy loam, pH 7.5, in Barishal.' },
    ],
  },
  {
    id: 'aman_lentil_relay', kind: 'relay', main: 'aman', partner: 'lentil', evidence: 'bd2', verdict: 'good', season: 'beforeRabi', appliesTo: ['lentil'],
    pattern: null,
    varieties: { bn: 'বারি মসুর-২, ৩, ৪ (সবচেয়ে বেশি ফলন বারি মসুর-৪)', en: 'BARI Masur-2, 3 and 4 (BARI Masur-4 yielded most)' },
    partnerDays: { from: -10, to: 107 }, mainDays: { from: -120, to: 0 }, anchor: 'amanHarvest',
    findings: {
      relayYield: 1.37, furrowYield: 1.6, bcrRelay: 4.67, unit: 't/ha',
      bn: 'আমন কাটার ১০ দিন আগে দাঁড়ানো ধানে মসুর ছিটিয়ে ফলন ১.৩৭ টন/হেক্টর; ধান কেটে নালায় বুনলে ১.৬০ (১৭% বেশি)। তবে চাষের খরচ বাঁচায় খরচের তুলনায় আয় রিলেতেই সবচেয়ে বেশি, BCR ৪.৬৭।',
      en: 'Broadcast into standing Aman 10 days before harvest, lentil gave 1.37 t/ha; sown in furrows after the harvest, 1.60 (17% more). But with no ploughing cost, relay sowing had the best benefit-cost ratio, 4.67.',
    },
    fert: { basis: 'nutrient', perHa: { N: 20, P: 18, K: 20 } },
    seedRate: { bn: 'বীজ ৪০ কেজি/হেক্টর (বারি মসুর-২), ৪৫ (বারি মসুর-৩), ৩৫ (বারি মসুর-৪)', en: 'Seed 40 kg/ha (BARI Masur-2), 45 (BARI Masur-3), 35 (BARI Masur-4)' },
    place: { bn: 'বারি আঞ্চলিক কেন্দ্র, ঈশ্বরদী, পাবনা, রবি ২০০৭–০৮ ও ২০০৮–০৯', en: 'BARI regional station, Ishurdi, Pabna, Rabi 2007–08 and 2008–09', lat: 24.13, lon: 89.08 },
    source: { title: 'Performance of lentil varieties under relay and minimum tillage conditions in T. Aman rice', who: 'M.R. Islam, M.K. Uddin, M.O. Ali, BARI', journal: 'Bangladesh Journal of Agricultural Research 40(2): 271–278', year: 2015, url: 'https://www.cabidigitallibrary.org/doi/pdf/10.5555/20153300029' },
    steps: [
      { day: -10, bn: 'আমন কাটার প্রায় ১০ দিন আগে, জমির বাড়তি পানি নেমে গেলে, দাঁড়ানো ধানে সার ছিটানো।', en: 'About 10 days before the Aman harvest, once the extra water has drained, broadcast the fertiliser into the standing rice.' },
      { day: -10, bn: 'ঠিক তারপরই মসুরের বীজ ছিটানো (পরীক্ষায় ৩১ অক্টোবর–১ নভেম্বর)।', en: 'Right after, broadcast the lentil seed (31 October–1 November in the trial).' },
      { day: 0, bn: 'আমন কাটা, গোড়া থেকে ৩০ সেমি নাড়া রেখে।', en: 'Cut the Aman, leaving 30 cm of straw.' },
      { day: null, bn: 'মসুর তোলা ১৫–২০ ফেব্রুয়ারি।', en: 'Lentil harvested 15–20 February.' },
    ],
    cautions: [
      { bn: 'ছিটানো বীজ মাটিতে ঢাকা থাকে না: পোকা আর পাখি কিছু খেয়ে ফেলে, তাই চারা কিছু কম হয়।', en: 'Broadcast seed lies uncovered: insects and birds take some, so the stand is a little thinner.' },
      { bn: 'যেখানে আমন দেরিতে কাটা হয় বা জমি ভেজা থাকে, সেখানেই রিলে সবচেয়ে কাজে লাগে। জমিতে পানি জমে থাকলে বীজ পচে যেতে পারে।', en: 'Relay helps most where the Aman is cut late or the land stays wet. Standing water can rot the seed.' },
      { bn: 'পত্রের ভূমিকায় বলা আছে, বাংলাদেশে খেসারি, ছোলা, মটর, সরিষাও রোপা আমনে রিলে করা হয়; এই পরীক্ষায় শুধু মসুর মাপা হয়েছে।', en: 'The paper notes that grass pea, chickpea, field pea and mustard are also relayed into T. Aman in Bangladesh; this trial measured lentil only.' },
    ],
  },
  {
    id: 'mungbean_sesame', kind: 'mixed', main: 'mungbean', partner: 'sesame', evidence: 'bd2', verdict: 'best',
    pattern: { main: 1, partner: 0, broadcast: true, note: { bn: 'মুগ সারিতে (সারি ৩০ সেমি, গাছ ৫ সেমি), তিল ছিটিয়ে, তিলের সাধারণ বীজের অর্ধেক', en: 'Mungbean in rows (30 cm, plants 5 cm), sesame broadcast at half its usual seed rate' } },
    varieties: { bn: 'বারি মুগ-৬, বারি তিল-৪', en: 'BARI Mung-6, BARI Til-4' },
    partnerDays: { from: 0, to: 98 }, mainDays: { from: 0, to: 64 },
    findings: {
      mainSole: 1.76, mainWith: 1.25, eqYield: 2.33, eqOf: 'mungbean', ler: 2.09, bcr: 1.88, unit: 't/ha',
      bn: 'দুই জায়গায় দুই মৌসুম মিলিয়ে: মুগ-সমতুল্য ফলন ২.৩৩ টন/হেক্টর, LER ২.০৯ (আলাদা জমিতে পেতে দ্বিগুণের বেশি জমি লাগত), BCR ১.৮৮। মুগ একা ১.৭৩–১.৭৬, তিলের সঙ্গে ১.২৪–১.২৫ টন/হেক্টর। তিলের বীজ এক-চতুর্থাংশ দিলে মুগ ১.৬৫–১.৬৯ থাকে, তবে তিল কম হয়।',
      en: 'Over two places and two seasons: mungbean-equivalent yield 2.33 t/ha, LER 2.09 (more than twice the land to grow the same apart), BCR 1.88. Mungbean alone 1.73–1.76, with sesame 1.24–1.25 t/ha. With a quarter of the sesame seed, mungbean held at 1.65–1.69 but sesame was less.',
    },
    fert: { basis: 'nutrient', perHa: { N: 23, P: 17, K: 17.5 } },
    place: { bn: 'কুয়াকাটা (পটুয়াখালী) ও আমতলী (বরগুনা), উপকূলের লবণাক্ত মাটি, রবি ২০২০–২১ ও ২০২১–২২', en: 'Kuakata (Patuakhali) and Amtali (Barguna), coastal saline soils, Rabi 2020–21 and 2021–22', lat: 21.86, lon: 90.13, coastal: true },
    source: { title: 'Intercropping of sesame with mungbean increased system productivity and farm profit in coastal region of Bangladesh', who: 'Md. Mainul Islam, Taslima Zahan et al., BARI On-Farm Research Division', journal: 'Journal of the Indian Society of Coastal Agricultural Research 42(1): 145–153', year: 2024, url: 'https://epubs.icar.org.in/index.php/JISCAR/article/download/147524/54859' },
    steps: [
      { day: 0, bn: 'শেষ চাষে সব সার (মুগের মাপে)।', en: 'All the fertiliser at the last ploughing (at the mungbean dose).' },
      { day: 0, bn: 'একই দিনে মুগ সারিতে বোনা আর তিল ছিটানো (পরীক্ষায় ২৯ জানুয়ারি–১ ফেব্রুয়ারি)।', en: 'The same day, mungbean sown in rows and sesame broadcast (29 January–1 February in the trial).' },
      { day: 60, fromDates: true, bn: 'মুগ তোলা শুরু (২–৬ এপ্রিল)।', en: 'Mungbean picking starts (2–6 April).' },
      { day: 93, fromDates: true, bn: 'তিল কাটা (৫–১০ মে)।', en: 'Sesame cut (5–10 May).' },
    ],
    cautions: [
      { bn: 'উপকূলের লবণাক্ত মাটিতে পরীক্ষা: লেখকদের মতে তিল লবণ সহ্য করে, কিন্তু জলাবদ্ধতা একদম সহ্য করে না। মে মাসের বৃষ্টির আগে তিল ওঠা জরুরি।', en: 'Tested on coastal saline soil: the authors say sesame tolerates salt but not waterlogging at all. It must be off before the May rains.' },
      { bn: 'এখানে মুগ আর তিল দুটোই জানুয়ারির শেষে বোনা; খরিফ-১-এর দেরিতে বোনা মুগে ফল অন্য রকম হতে পারে।', en: 'Both were sown in late January here; later Kharif-1 mungbean may behave differently.' },
    ],
  },
  {
    id: 'boro_dsr_leafy', kind: 'intercrop', main: 'boro', partner: 'gimaKalmi', evidence: 'bd1', verdict: 'conditional', needs: 'dsr',
    pattern: { main: 2, partner: 1, note: { bn: '২ সারি ধানের ফালি, ফালির মাঝে ৫০ সেমি ফাঁকে শাক', en: '2-row rice strips, leafy vegetable in the 50 cm gap between strips' } },
    varieties: { bn: 'ব্রি ধান২৮; গিমা কলমি, লালশাক, পাট শাক, পুঁইশাক পরীক্ষা করা হয়েছে', en: 'BRRI dhan28; gima kalmi, red amaranth, jute leaves and Indian spinach were tried' },
    partnerDays: { from: 0, to: 30 }, mainDays: { from: 0, to: 135 },
    findings: {
      mainSole: 3.8, mainWith: 1.7, unit: 't/ha', netSole: 49910, netBest: 220340, bcrBest: 3.3, bcrSole: 1.58, weedCut: 32,
      bn: 'ধানের ফলন কমেছে: একা ৩.৮ টন/হেক্টর, লালশাকের ২-সারি ফালিতে মাত্র ১.৭। কিন্তু শাকের দামে আয় বেড়েছে: গিমা কলমির ২-সারি ফালিতে নিট আয় ২,২০,৩৪০ টাকা/হেক্টর, BCR ৩.৩০ (একা ধান ৪৯,৯১০ টাকা, BCR ১.৫৮)। লালশাকে আগাছা ৩২% কম।',
      en: 'Rice yield fell: 3.8 t/ha alone, only 1.7 in 2-row strips with red amaranth. But the vegetables raised income: gima kalmi in 2-row strips netted Tk 2,20,340/ha, BCR 3.30 (rice alone Tk 49,910, BCR 1.58). Red amaranth cut weeds by 32%.',
    },
    fert: { basis: 'product', perHa: { urea: 300, tsp: 125, mop: 80, gypsum: 80 } },
    place: { bn: 'বাংলাদেশ কৃষি বিশ্ববিদ্যালয়, ময়মনসিংহ (AEZ-9), বোরো ২০১৭', en: 'Bangladesh Agricultural University, Mymensingh (AEZ-9), Boro 2017', lat: 24.72, lon: 90.43 },
    source: { title: 'Intercropping of dry direct seeded boro rice with leafy vegetable for better weed suppression and higher profitability', who: 'M.I. Rabeya, M.P. Anwar et al., Bangladesh Agricultural University', journal: 'Fundamental and Applied Agriculture 3(3): 545–558', year: 2018, url: 'https://www.f2ffoundation.org/faa/index.php/home/article/view/71' },
    steps: [
      { day: 0, bn: 'কাদা না করে শুকনো চাষ (পরীক্ষায় ৭ ফেব্রুয়ারি); শেষ চাষে টিএসপি, এমওপি, জিপসাম পুরোটা।', en: 'Dry ploughing, no puddling (7 February in the trial); all the TSP, MoP and gypsum at the last ploughing.' },
      { day: 0, bn: 'গজানো ধানের বীজ ২ সারির ফালিতে, গোছা থেকে গোছা ১৫ সেমি, প্রতি গোছায় ৪–৫টি বীজ। একই দিনে ফালির মাঝে শাক।', en: 'Sprouted rice seed in 2-row strips, hills 15 cm apart, 4–5 seeds a hill. The same day, the vegetable between the strips.' },
      { day: 0, bn: 'বোনার পরই হালকা সেচ।', en: 'A light watering right after sowing.' },
      { day: 15, bn: 'ইউরিয়ার তিন ভাগের এক ভাগ (১৫, ৩০, ৪৫ দিনে সমান তিন ভাগে)।', en: 'A third of the urea (in three equal parts at days 15, 30 and 45).' },
      { day: 30, bn: 'দ্বিতীয় ভাগ ইউরিয়া আর সেচ; লালশাক বা পাট শাক কাটা (৩০–৩৫ দিনের ফসল)।', en: 'Second part of the urea and a watering; red amaranth or jute leaves cut (30–35 day crops).' },
      { day: 35, bn: 'লালশাক ও পাট শাক দ্বিতীয়বার বোনা হয়েছিল।', en: 'Red amaranth and jute leaves were sown a second time.' },
      { day: 45, bn: 'শেষ ভাগ ইউরিয়া।', en: 'The last part of the urea.' },
      { day: 60, bn: 'আরেকবার সেচ; বৃষ্টি বা সেচের পর জমে থাকা পানি সঙ্গে সঙ্গে বের করে দেওয়া (শাক বাঁচাতে)।', en: 'Another watering; standing water drained at once after rain or watering (to save the vegetables).' },
    ],
    cautions: [
      { bn: 'শুধু শুকনো জমিতে সরাসরি বোনা বোরোর জন্য। কাদা করে রোপা বোরোতে এটা পরীক্ষা হয়নি, আর রোপা ধানের সরু সারিতে শাকের জায়গা থাকে না।', en: 'Only for dry direct-seeded Boro. It was not tested in puddled transplanted Boro, whose narrow rows leave no room.' },
      { bn: 'ধান কম পাবেন — শাকের বাজার কাছে না থাকলে লাভ হবে না।', en: 'You will get less rice; without a nearby market for the vegetables it will not pay.' },
    ],
  },
  {
    id: 'jute_leafy_mixed', kind: 'mixed', main: 'jute', partner: 'redAmaranth', evidence: 'abroad', verdict: 'unproven',
    pattern: { main: 1, partner: 0, broadcast: true, note: { bn: 'পাটের সঙ্গে লালশাক, ডাঁটা (সাদা নটে) আর গ্রীষ্মের মুলা মিশিয়ে', en: 'Jute mixed with red amaranth, white amaranth and summer radish' } },
    varieties: null, partnerDays: null, mainDays: null,
    findings: {
      bn: 'ভারতের পশ্চিমবঙ্গে সেচের জমিতে পাটের সঙ্গে লালশাক, সাদা নটে আর গ্রীষ্মের মুলা মিশিয়ে বোনায় হেক্টরে প্রায় ৪,০০০ রুপি বাড়তি নিট আয় হয়েছে বলে একটি পর্যালোচনায় উল্লেখ (Ghorai, 2007)। একই পর্যালোচনায়: পাটের সঙ্গে চিনাবাদাম বা মাষকলাই দিলে পাটের আঁশ বেড়েছে, সঙ্গে হেক্টরে ৩০০–৪০০ কেজি ডাল।',
      en: 'A review reports that in West Bengal, India, mixing red amaranth, white amaranth and summer radish into irrigated jute added about Rs 4,000/ha of net return (Ghorai, 2007). The same review: jute with groundnut or black gram raised the fibre yield and added 300–400 kg/ha of pulse.',
    },
    fert: null,
    place: { bn: 'কেন্দ্রীয় পাট গবেষণা ইনস্টিটিউট (CRIJAF), ব্যারাকপুর, ভারত — পর্যালোচনা', en: 'Central Research Institute for Jute and Allied Fibres, Barrackpore, India — a review', lat: 22.76, lon: 88.37 },
    source: { title: 'Crop diversification for profitability in jute and allied fibre crops', who: 'M.K. Sinha, S. Mitra, T. Ramasubramanian, B.S. Mahapatra, CRIJAF', journal: 'Indian Journal of Agronomy 54(2), 2009', year: 2009, url: 'https://pub.isa-india.in/index.php/ija/article/download/4784/4459' },
    steps: [],
    cautions: [
      { bn: 'বাংলাদেশে পাটের সঙ্গে শাকের কোনো মাঠ পরীক্ষা আমরা খুঁজে পাইনি। পাট আর শাকের ফলনের সংখ্যা পত্রের লেখায় পরিষ্কার পড়া যায়নি, তাই দেখানো হয়নি।', en: 'We found no Bangladesh field trial of leafy vegetables in jute. The jute and vegetable yields could not be read cleanly from the paper, so they are not shown.' },
      { bn: 'চেষ্টা করতে চাইলে বিজেআরআই বা উপজেলা কৃষি অফিসের সঙ্গে কথা বলে ছোট এক টুকরো জমিতে শুরু করুন।', en: 'If you want to try it, talk to BJRI or the upazila agriculture office and start on a small patch.' },
    ],
  },
];

// Crops in the planner with no companion trial found yet.
export const NONE_FOUND = {
  aus: { bn: 'আউশ ধানের সঙ্গে সাথী ফসলের কোনো যাচাই করা পরীক্ষা এখনো আমাদের তালিকায় নেই।', en: 'No checked companion trial for Aus rice is in our list yet.' },
};
