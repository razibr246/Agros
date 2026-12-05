// Cited knowledge: short passages copied word for word from published sources, so the Chakra Agent can quote and
// cite them (step 3 of docs/REDESIGN_PLAN.md). Hand-entered; never generated.
//
// Rules for this file:
// - `quote` and `quote_bn` are the source's own words, copied exactly (an ellipsis marks words left out). Never
//   paraphrase inside them, never fill a gap from memory. `summary_bn` is the app's own short Bangla gloss for search
//   and is never shown as a quote.
// - `page` is the page printed in the document. FAO-56 is cited by chapter, equation and table (its web edition has
//   no page numbers), so `page` is null there and `section` says where the words are.
// - `via` says how the words were read: 'html', 'pdf text', or 'scanned page read by eye' (the BRRI book has no text
//   layer, so a person must check those against the page images).
// - `reviewedBy` stays null until a person has opened the source and checked the passage. An agent drafted these.
// - A document that could not be opened is left out (SRDI and DAE pages, Dec 2026), not quoted from memory.
// - `topic` is the app's own short English label for the passage (search and chip titles), not the source's words.
// - No pesticide doses: a dose sentence in a source is left out, as the R3 rule in engine/replyCheck.js requires.

export const CHECKED = '2026-12-02';

const FAO56 = {
  org: 'FAO',
  title: 'Crop evapotranspiration: Guidelines for computing crop water requirements (FAO Irrigation and Drainage Paper 56)',
  authors: 'Allen RG, Pereira LS, Raes D, Smith M',
  year: 1998,
};
const CCAFS = {
  org: 'CCAFS / IRRI',
  title: 'Alternate wetting and drying in irrigated rice: Implementation guidance for policymakers and investors (CCAFS Practice Brief)',
  authors: 'Richards M, Sander BO',
  year: 2014,
  url: 'https://hdl.handle.net/10568/35402',
  via: 'pdf text',
};
const BRRI = {
  org: 'BRRI',
  title: '50 Years of Technological Advances in Rice (BRRI Publication No. 338)',
  authors: 'Kabir MS, Panaullah GM, Khanam M (Eds.)',
  year: 2022,
  url: 'https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-brri/2024/12/2777c0a7240f401991e641cafa309405.pdf',
  via: 'scanned page read by eye',
};

const RAY2015 = {
  org: 'Nature Communications',
  title: 'Climate variation explains a third of global crop yield variability',
  authors: 'Ray DK, Gerber JS, MacDonald GK, West PC',
  year: 2015,
  url: 'https://doi.org/10.1038/ncomms6989',
  via: 'html', // Europe PMC full text (PMC4354156), CC BY 4.0
};
const SHAMSUDDUHA2009 = {
  org: 'Hydrology and Earth System Sciences',
  title: 'Recent trends in groundwater levels in a highly seasonal hydrological system: the Ganges-Brahmaputra-Meghna Delta',
  authors: 'Shamsudduha M, Chandler RE, Taylor RG, Ahmed KM',
  year: 2009,
  url: 'https://doi.org/10.5194/hess-13-2373-2009',
  via: 'pdf text', // CC BY 3.0
};
const ISLAM2016 = {
  org: 'BMC Biology',
  title: 'Emergence of wheat blast in Bangladesh was caused by a South American lineage of Magnaporthe oryzae',
  authors: 'Islam MT, Croll D, Gladieux P, Soanes DM, et al.',
  year: 2016,
  url: 'https://doi.org/10.1186/s12915-016-0309-7',
  via: 'html', // Europe PMC full text (PMC5047043), CC BY 4.0
};

export const PASSAGES = [
  // ── FAO-56 ────────────────────────────────────────────────────────────────
  {
    ...FAO56, id: 'fao56-raw', topic: 'Readily available water and the depletion fraction p', page: null, section: 'Chapter 8, equation 83', url: 'https://www.fao.org/4/x0490e/x0490e0e.htm', via: 'html',
    quote: 'The fraction of TAW that a crop can extract from the root zone without suffering water stress is the readily available soil water: RAW = p TAW (83) … The factor p normally varies from 0.30 for shallow rooted plants at high rates of ETc (> 8 mm d-1) to 0.70 for deep rooted plants at low rates of ETc (< 3 mm d-1). A value of 0.50 for p is commonly used for many crops.',
    quote_bn: null,
    summary_bn: 'সহজলভ্য মাটির পানি (RAW): ফসল পানির টান ছাড়া মূলাঞ্চল থেকে যতটা পানি নিতে পারে; p সাধারণত ০.৩০ থেকে ০.৭০, অনেক ফসলে ০.৫০।',
    crops: ['all'], hazards: ['drought', 'water'],
  },
  {
    ...FAO56, id: 'fao56-p-adjust', topic: 'Adjusting p for hot, dry days', page: null, section: 'Chapter 8, readily available water', url: 'https://www.fao.org/4/x0490e/x0490e0e.htm', via: 'html',
    quote: 'A numerical approximation for adjusting p for ETc rate is p = pTable 22 + 0.04 (5 - ETc) where the adjusted p is limited to 0.1 ≤ p ≤ 0.8 and ETc is in mm/day.',
    quote_bn: null,
    summary_bn: 'গরমে বেশি বাষ্পীভবন হলে p কমে: p = টেবিল ২২-এর p + ০.০৪ (৫ − ETc), সীমা ০.১ থেকে ০.৮।',
    crops: ['all'], hazards: ['heat', 'water'],
  },
  {
    ...FAO56, id: 'fao56-ks', topic: 'When the crop is not short of water', page: null, section: 'Chapter 8, water stress coefficient', url: 'https://www.fao.org/4/x0490e/x0490e0e.htm', via: 'html',
    quote: 'When the root zone depletion is smaller than RAW, Ks = 1.',
    quote_bn: null,
    summary_bn: 'মূলাঞ্চলের পানি ঘাটতি সহজলভ্য পানির (RAW) চেয়ে কম থাকলে ফসলে পানির টান নেই (Ks = ১)।',
    crops: ['all'], hazards: ['drought', 'water'],
  },
  {
    ...FAO56, id: 'fao56-table22', topic: 'Root depth and depletion fraction by crop', page: null, section: 'Chapter 8, Table 22 (maximum root depth Zr in m, depletion fraction p)', url: 'https://www.fao.org/4/x0490e/x0490e0e.htm', via: 'html',
    quote: 'Rice 0.5-1.0 0.20; Tomato 0.7-1.5 0.40; Wheat (Spring) 1.0-1.5 0.55; Potato 0.4-0.6 0.35; Lentil 0.6-0.8 0.50; Onions - dry 0.3-0.6 0.30',
    quote_bn: null,
    summary_bn: 'শিকড়ের গভীরতা ও পানি ঘাটতির ভাগ: ধান ০.৫-১.০ মি, ০.২০; টমেটো ০.৪০; গম ০.৫৫; আলু ০.৩৫; মসুর ০.৫০; পেঁয়াজ ০.৩০।',
    crops: ['rice', 'tomato', 'wheat', 'potato', 'lentil', 'onion'], hazards: ['drought', 'water'],
  },
  {
    ...FAO56, id: 'fao56-table12-rice', topic: 'Crop coefficient Kc of rice', page: null, section: 'Chapter 6, Table 12 (single crop coefficients Kc ini, Kc mid, Kc end)', url: 'https://www.fao.org/4/x0490e/x0490e0b.htm', via: 'html',
    quote: 'Rice 1.05 1.20 0.90-0.60',
    quote_bn: null,
    summary_bn: 'ধানের ফসল সহগ (Kc): শুরুতে ১.০৫, মাঝে ১.২০, শেষে ০.৯০ থেকে ০.৬০।',
    crops: ['rice'], hazards: ['water'],
  },

  // ── CCAFS / IRRI practice brief on AWD ────────────────────────────────────
  {
    ...CCAFS, id: 'ccafs2014-awd-water', topic: 'AWD water saving', page: 2, section: null,
    quote: 'By reducing the number of irrigation events required, AWD can reduce water use by up to 30%.',
    quote_bn: null,
    summary_bn: 'এডব্লিউডি (পর্যায়ক্রমে ভেজানো ও শুকানো) সেচের সংখ্যা কমিয়ে পানির ব্যবহার ৩০% পর্যন্ত কমাতে পারে।',
    crops: ['rice', 'boro'], hazards: ['water', 'drought'],
  },
  {
    ...CCAFS, id: 'ccafs2014-awd-methane', topic: 'AWD and methane', page: 2, section: null,
    quote: 'In the 2006 IPCC methodology, AWD is assumed to reduce methane (CH4) emissions by an average of 48% compared to continuous flooding.',
    quote_bn: null,
    summary_bn: 'আইপিসিসি ২০০৬ পদ্ধতিতে ধরা হয়, এডব্লিউডি সবসময় পানি জমিয়ে রাখার তুলনায় মিথেন গড়ে ৪৮% কমায়।',
    crops: ['rice', 'boro'], hazards: ['methane', 'climate'],
  },
  {
    ...CCAFS, id: 'ccafs2014-awd-where', topic: 'Where AWD works and where it does not', page: 2, section: null,
    quote: 'In general, lowland rice-growing areas where soils can be drained in 5-day intervals are suitable for AWD. High rainfall may impede AWD. If rainfall exceeds water lost to evapotranspiration and seepage, the field will be unable to dry during the rice-growing period. … AWD in rainfed rice is not recommended due to uncertain water availability when fields have to be re-flooded.',
    quote_bn: null,
    summary_bn: 'যেখানে ৫ দিনে জমি শুকানো যায় সেখানে এডব্লিউডি চলে; বেশি বৃষ্টিতে জমি শুকায় না; বৃষ্টিনির্ভর ধানে এডব্লিউডি সুপারিশ করা হয় না।',
    crops: ['rice', 'aman', 'boro'], hazards: ['rain', 'water'],
  },
  {
    ...CCAFS, id: 'ccafs2014-safe-awd', topic: 'Safe AWD, step by step', page: 5, section: null,
    quote: 'At about two weeks after transplanting, the field is left to dry out until the water level is at 15 cm below the soil surface. Then, the field is flooded again to a water depth of approximately 3–5 cm before draining again. This irrigation scheme is repeated except during flowering time, when the field is maintained at a flooded water depth of 3–5 cm. … A drainage level of 15 cm is called “safe AWD” because this level will not cause a yield decline',
    quote_bn: null,
    summary_bn: 'নিরাপদ এডব্লিউডি: রোপণের প্রায় দুই সপ্তাহ পর মাটির ১৫ সেমি নিচে পানি নামলে আবার ৩-৫ সেমি পানি দিন; ফুল আসার সময় পানি জমিয়ে রাখুন।',
    crops: ['rice', 'boro'], hazards: ['water', 'drought'],
  },
  {
    ...CCAFS, id: 'ccafs2014-tube', topic: 'The field water tube', page: 5, section: null,
    quote: 'Farmers monitor the water level in the field using a field water tube—a 30-cm length of 15-cm diameter plastic pipe or bamboo, with drilled holes, which is sunk into the rice field until 10 cm of it protrudes above soil level.',
    quote_bn: null,
    summary_bn: 'পানির পাইপ: ছিদ্র করা ৩০ সেমি লম্বা, ১৫ সেমি চওড়া প্লাস্টিক পাইপ বা বাঁশ জমিতে পুঁতে ১০ সেমি ওপরে রাখা হয়।',
    crops: ['rice', 'boro'], hazards: ['water'],
  },
  {
    ...CCAFS, id: 'ccafs2014-n2o', topic: 'AWD, nitrous oxide and incomplete drainage', page: 3, section: null,
    quote: 'According to empirical models, 15–20% of the benefit gained by decreasing CH4 emission is offset by the increase in N2O emissions. However, net GWP is still significantly lower under AWD than in continuously flooded fields … Incomplete drainage (not allowing the water table to drop to 15 cm below soil surface) can result in negligible reductions in GHG emissions.',
    quote_bn: null,
    summary_bn: 'এডব্লিউডিতে নাইট্রাস অক্সাইড কিছুটা বাড়ে, তবু মোট গ্রিনহাউস প্রভাব কম; পানি ১৫ সেমি না নামলে লাভ সামান্য।',
    crops: ['rice', 'boro'], hazards: ['methane', 'climate'],
  },
  {
    ...CCAFS, id: 'ccafs2014-rats', topic: 'Weeds and rats under AWD', page: 5, section: null,
    quote: 'Maintaining flooded conditions until around 2 weeks after transplanting discourages the growth of weeds while the rice plant becomes established. … Farmers in the Philippines noted an increase in rats under AWD due to decreased flooding time.',
    quote_bn: null,
    summary_bn: 'রোপণের পর প্রায় দুই সপ্তাহ পানি রাখলে আগাছা কম হয়; ফিলিপাইনে এডব্লিউডিতে ইঁদুর বেড়েছে বলে কৃষকেরা দেখেছেন।',
    crops: ['rice', 'boro'], hazards: ['weeds', 'pests'],
  },

  // ── BRRI, 50 Years of Technological Advances in Rice (2022) ───────────────
  {
    ...BRRI, id: 'brri2022-t27-awd', topic: 'BRRI AWD irrigation for Boro', page: 156, section: 'Technology 27: Irrigation of Boro rice by in the AWD method',
    quote: 'The alternate wetting and drying (AWD) method of irrigation can cut down the number of irrigation by 3-5 and save 20-30% irrigation water compared with the conventional practice. … For this purpose, a 25 cm long PVC pipe with a 10 cm diameter (15 cm of its length being perforated) is installed at a corner of the rice field near the bund, at the center of four hills … irrigation applied when the water level recedes to 15 cm below the ground surface. … However, during flowering of rice, continuous standing water to a depth of 2-5 cm should be maintained for two weeks. Less fuel cost is needed in this method. As a result, irrigation cost can be reduced by BDT 2,500-3,000/ha. This technology is appropriate for irrigated Boro areas.',
    quote_bn: 'বিকল্প পানি ব্যবস্থাপনা হিসাবে পর্যায়ক্রমে ভেজানো ও শুকানো (AWD) পদ্ধতিতে সেচ দিলে জমিতে সার্বক্ষণিক পানি জমিয়ে রাখা পদ্ধতির তুলনায় ৩-৫ টি সেচ কম লাগে এবং শতকরা প্রায় ২০-৩০ ভাগ সেচের পানি সাশ্রয় হয়। … তবে বোরো ধানে ফুল আসার সময় ২ সপ্তাহের জন্য অবশ্যই জমিতে ২-৫ সেমি পানি জমিয়ে রাখতে হবে। … এই পদ্ধতিতে সেচ প্রদানে জ্বালানী খরচ কম হওয়ার সুবাদে হেক্টরপ্রতি ২,৫০০-৩,০০০ টাকা সেচ খরচ সাশ্রয় হয়।',
    summary_bn: 'বোরো ধানে এডব্লিউডি সেচ: পাইপে পানি ১৫ সেমি নামলে সেচ, ফুলের সময় পানি রাখুন।',
    crops: ['rice', 'boro'], hazards: ['water', 'drought'],
  },
  {
    ...BRRI, id: 'brri2022-t22-arsenic', topic: 'Arsenic in rice and AWD', page: 137, section: 'Technology 22: Arsenic mitigation in rice cultivation through water management',
    quote: 'Ground water in 61 out of 64 districts of Bangladesh is contaminated with arsenic (As). … In the Boro season, rice may be irrigated by the alternate soil wetting and drying (AWD) method instead of flood irrigation, which would reduce the As load on soils, and ultimately, on crops. Compared with the flood irrigation method, the AWD method of irrigation reduces As accumulation in rice grain and straw by 78 and 39%, respectively. Rice farmers in the As-prone areas will be benefited by this technology, especially in the southwestern parts of Bangladesh.',
    quote_bn: null,
    summary_bn: 'আর্সেনিক: ৬৪ জেলার ৬১টিতে ভূগর্ভের পানিতে আর্সেনিক; বোরোতে এডব্লিউডি সেচে চালে আর্সেনিক কমে।',
    crops: ['rice', 'boro'], hazards: ['arsenic', 'water'],
  },
  {
    ...BRRI, id: 'brri2022-t23-ghg', topic: 'AWD to cut greenhouse gases', page: 138, section: 'Technology 23: AWD irrigation: An effective technology for reduction of greenhouse gas emissions',
    quote: 'Boro rice covers about 4.5 m ha of rice growing area in Bangladesh and is completely dependent on irrigation. The groundwater resource is being depleted due to excessive withdrawal of irrigation water for Boro rice cultivation. Appropriate water management practices such as, AWD irrigation, may be an effective strategy for mitigating GWP by reducing the emission of GHG and saving irrigation water for rice cultivation without any yield penalty. This technology is suitable for all AEZs of Bangladesh.',
    quote_bn: 'এডব্লিউডি একটি কার্যকরী সেচ পদ্ধতি যাতে বোরো চাষে ৪-৫টি সেচ কম দিয়েও প্রচলিত পদ্ধতির প্রায় সমপরিমাণ ফলন পাওয়া যায়।',
    summary_bn: 'এডব্লিউডি সেচে গ্রিনহাউস গ্যাস কমে, ভূগর্ভের পানি বাঁচে, ফলন কমে না।',
    crops: ['rice', 'boro'], hazards: ['methane', 'climate', 'water'],
  },
  {
    ...BRRI, id: 'brri2022-t10-flashflood', topic: 'Aman after a flash flood', page: 124, section: 'Technology 10: Agronomic management of submergence tolerant rice varieties in flash flood prone areas of Bangladesh',
    quote: 'Submergence due to flash floods is a major constraint on T. Aman rice production in many parts of the country. In Bangladesh, about 1.2 million ha of T. Aman rice are severely damaged by flash floods while 5 million ha are moderately affected. Growing submergence tolerant MVs developed by BRRI can be a good strategy in the flood affected areas … applying the full doses of TSP and gypsum and 2/3rd MoP basally at transplanting, and later on, 7-10 days after the recession of the flood waters, application of the remaining 1/3 MoP and first top-dressing of urea (1/3 urea) along with sanitation and weed control',
    quote_bn: null,
    summary_bn: 'আকস্মিক বন্যায় আমন: জলমগ্নতা-সহিষ্ণু জাত লাগান; বন্যার পানি নামার ৭-১০ দিন পরে বাকি এমওপি আর প্রথম ইউরিয়া দিন।',
    crops: ['rice', 'aman'], hazards: ['flood'],
  },
  {
    ...BRRI, id: 'brri2022-t7-submergence-k', topic: 'Potash split for submergence tolerant rice', page: 121, section: 'Technology 7: Fertilizer management for submergence tolerant rice',
    quote: 'the best results are obtained by splitting the total potash dose into three portions: 50% to be applied at final land preparation before transplanting, 25% after the recession of flood waters and the remaining 25% 5 days before panicle initiation for the submergence tolerant varieties BRRI dhan51 and BRRI dhan52 which can withstand about two weeks of submergence. Urea top-dressing and one split potash fertilizer application (25%) should be done within 10 days of flood water recession. Weeds should be cleaned at the same time.',
    quote_bn: null,
    summary_bn: 'ব্রি ধান৫১ ও ৫২-তে পটাশ তিন ভাগে; বন্যার পানি নামার ১০ দিনের মধ্যে ইউরিয়া ও পটাশ দিন, আগাছা পরিষ্কার করুন।',
    crops: ['rice', 'aman'], hazards: ['flood'],
  },
  {
    ...BRRI, id: 'brri2022-t9-drought', topic: 'Short-duration rice for drought-prone Rangpur', page: 123, section: 'Technology 9: Cultivation of short-duration varieties in drought-prone regions of Bangladesh',
    quote: 'Drought is one of the major abiotic stresses for rice in both the pre-monsoon and post-monsoon periods in Bangladesh. Considering this, BRRI developed drought tolerant, short-duration MVs of rice (BRRI dhan56, BRRI dhan57, BRRI dhan62). To increase crop intensification in drought affected ecosystems of the greater Rangpur region (Rangpur, Lalmonirhat and Nilphamari districts), short-duration BRRI dhan56/BRRI dhan57/BRRI dhan62 can be transplanted in the last week of July with young (20-25 d old) seedlings at the rate of 2 seedlings/hill, at a close spacing of 25cm x 15 cm',
    quote_bn: null,
    summary_bn: 'খরাপ্রবণ রংপুর অঞ্চলে স্বল্পমেয়াদি খরা-সহিষ্ণু ব্রি ধান৫৬, ৫৭, ৬২ জুলাইয়ের শেষ সপ্তাহে ২০-২৫ দিনের চারা দিয়ে রোপণ।',
    crops: ['rice', 'aman'], hazards: ['drought'],
  },
  {
    ...BRRI, id: 'brri2022-t19-saline-k', topic: 'Potash on coastal saline soils', page: 133, section: 'Technology 19: Potassium fertilizer management for coastal saline soils',
    quote: 'Out of 2.83 million ha of the coastal area of Bangladesh about 0.83 million ha of land are affected by different levels of salinity. … For the coastal saline soils, application of ash @ 5 t/ha along with soil test based chemical fertilizers at final land prepartion increases potassium availability and rice yield. If ash application is not possible, 40 kg/ha MoP should be top dressed as an additional potassium dose at the maximum tillering stage of rice. … The technology is suitable for the loamy soils of the coastal districts of Satkhira and Khulna.',
    quote_bn: 'বাংলাদেশের ২.৮৩ মিলিয়ন হেক্টর উপকূলীয় অঞ্চলের মধ্যে প্রায় ০.৮৩ মিলিয়ন হেক্টর জমিতে বিভিন্ন মাত্রার লবণাক্ততা বিদ্যমান। … ছাই প্রয়োগ করা সম্ভব না হলে হেক্টরপ্রতি অতিরিক্ত ৪০ কেজি এমওপি সার ধান গাছের সর্বোচ্চ কুশি পর্যায়ে উপরিপ্রয়োগ করতে হবে। প্রযুক্তিটি সাতক্ষীরা, খুলনাসহ বাংলাদেশের অন্যান্য লবণাক্ত এলাকার দো-আঁশ মাটির জন্য প্রযোজ্য।',
    summary_bn: 'উপকূলের লবণাক্ত মাটিতে পটাশ: হেক্টরে ৫ টন ছাই, না পারলে সর্বোচ্চ কুশির সময় বাড়তি ৪০ কেজি এমওপি।',
    crops: ['rice'], hazards: ['salinity'],
  },

  // ── Research papers (open access, CC BY; read from the publisher's PDF or the Europe PMC full text) ──────────
  {
    ...RAY2015, id: 'ray2015-third', topic: 'Climate variability and year-to-year crop yield variability worldwide', page: null, section: 'Abstract',
    quote: 'Globally, climate variability accounts for roughly a third (~32–39%) of the observed yield variability.',
    quote_bn: null,
    summary_bn: 'জলবায়ুর বছরভিত্তিক ওঠানামা বিশ্বে ফলন-ওঠানামার প্রায় এক-তৃতীয়াংশ (৩২–৩৯%) ব্যাখ্যা করে।',
    crops: ['rice', 'wheat', 'maize'], hazards: ['climate', 'heat', 'rain'],
  },
  {
    ...RAY2015, id: 'ray2015-bangladesh-rice', topic: 'Temperature variability and rice yield variability in Bangladesh', page: null, section: 'Discussion',
    quote: 'Temperature variability was the important factor for rice yield variability in Bangladesh due to high availability of water and intense irrigation controlling the influence of precipitation variability.',
    quote_bn: null,
    summary_bn: 'তাপমাত্রার বছরভিত্তিক ওঠানামা ফলন-ওঠানামা ব্যাখ্যা করে; সেচের কারণে বৃষ্টির ওঠানামার প্রভাব কম।',
    crops: ['rice'], hazards: ['heat', 'climate'],
  },
  {
    ...SHAMSUDDUHA2009, id: 'shamsudduha2009-groundwater', topic: 'Groundwater level trends 1985–2005 and dry-season irrigation', page: 2373, section: 'Abstract',
    quote: 'Seasonality dominates observed variance in groundwater levels but declining groundwater levels (>1 m/yr) are detected in urban and peri-urban areas around Dhaka as well as in north-central, northwestern, and southwestern parts of the country (0.1–0.5 m/yr) where intensive abstraction of groundwater is conducted for dry-season rice cultivation. Rising groundwater levels (0.5–2.5 cm/yr) are observed in the estuarine and southern coastal regions.',
    quote_bn: null,
    summary_bn: 'ভূগর্ভস্থ পানির স্তর: শুকনো মৌসুমে নলকূপে বেশি পানি তোলায় উত্তর-মধ্য, উত্তর-পশ্চিম ও দক্ষিণ-পশ্চিমে স্তর বছরে ০.১–০.৫ মিটার নামছে; উপকূলে বাড়ছে।',
    crops: ['rice', 'boro'], hazards: ['water', 'drought'],
  },
  {
    ...ISLAM2016, id: 'islam2016-wheat-blast-outbreak', topic: 'The 2016 wheat blast outbreak in Bangladesh', page: null, section: 'Abstract, Background',
    quote: 'In February 2016, a new fungal disease was spotted in wheat fields across eight districts in Bangladesh. The epidemic spread to an estimated 15,000 hectares, about 16 % of the cultivated wheat area in Bangladesh, with yield losses reaching up to 100 %.',
    quote_bn: null,
    summary_bn: '২০১৬ সালের ফেব্রুয়ারিতে বাংলাদেশের ৮ জেলায় গমে ব্লাস্ট রোগ দেখা দেয়; প্রায় ১৫,০০০ হেক্টরে ছড়ায়, কোথাও পুরো ফলন নষ্ট হয়।',
    crops: ['wheat'], hazards: ['disease'],
  },
  {
    ...ISLAM2016, id: 'islam2016-wheat-blast-origin', topic: 'Where the 2016 blast outbreak on Bangladeshi wheat came from (not rice)', page: null, section: 'Abstract, Results',
    quote: 'Reinoculation of seedlings with strains isolated from infected wheat grains showed wheat blast symptoms on leaves of wheat but not rice. Our phylogenomic and population genomic analyses revealed that the wheat blast outbreak in Bangladesh was most likely caused by a wheat-infecting South American lineage of the blast fungus Magnaporthe oryzae.',
    quote_bn: null,
    summary_bn: 'বাংলাদেশের গমের ব্লাস্ট সম্ভবত দক্ষিণ আমেরিকার গম-আক্রমণকারী ছত্রাক থেকে এসেছে; পরীক্ষায় এটি গমের পাতায় রোগ করেছে, ধানে নয়।',
    crops: ['wheat'], hazards: ['disease'],
  },
];

// The short label a chip shows: "BRRI 2022, p. 156" or "FAO 1998, Chapter 8, equation 83".
export const citeLabel = (p) => `${p.org} ${p.year}, ${p.page != null ? `p. ${p.page}` : (p.section ?? '').split(' (')[0]}`;
