// Bangladesh land law that the land application points to: short passages copied word for word from the official
// Laws of Bangladesh site (bdlaws.minlaw.gov.bd, Legislative and Parliamentary Affairs Division). Hand-checked rules as
// in passages.js: `quote` is the law's own words (an ellipsis marks words left out; line breaks between clauses are
// joined with a space), `summary` is the app's own plain gloss and is never shown as a quote, `reviewedBy` stays null
// until a person checks the passage against the site. Fetched 4 Dec 2026 from the section pages listed in `url` (text
// extracted from the pages' HTML by a script, not retyped). The English titles of the 2023 acts are the app's
// translation of their Bangla titles. The app gives no legal advice: a passage is shown next to a check so the farmer
// and the officer can read the rule themselves.

export const CHECKED = '2026-12-04';

const ACTS = {
  LCPA: { org: 'Government of Bangladesh', title: {"bn": "ভূমি অপরাধ প্রতিরোধ ও প্রতিকার আইন, ২০২৩ (২০২৩ সনের ৩৬ নং আইন)", "en": "Land Crime Prevention and Remedy Act, 2023 (Act No. 36 of 2023)"}, year: 2023, via: 'html' },
  LDT: { org: 'Government of Bangladesh', title: {"bn": "ভূমি উন্নয়ন কর আইন, ২০২৩", "en": "Land Development Tax Act, 2023"}, year: 2023, via: 'html' },
  LRA: { org: 'Government of Bangladesh', title: {"bn": "ভূমি সংস্কার আইন, ২০২৩", "en": "Land Reform Act, 2023"}, year: 2023, via: 'html' },
  SAT: { org: 'Government of Bangladesh', title: {"bn": "The State Acquisition and Tenancy Act, 1950 (East Bengal Act No. XXVIII of 1951)", "en": "The State Acquisition and Tenancy Act, 1950 (East Bengal Act No. XXVIII of 1951)"}, year: 1951, via: 'html' },
};

export const LAND_LAW = [
  {
    ...ACTS.LCPA, id: "lcpa-s4", section: "ধারা ৪", url: "http://bdlaws.minlaw.gov.bd/act-1454/section-52768.html", lang: 'bn', topic: "Land fraud: false claims and false information",
    quote: "৪। (১) ভূমি হস্তান্তর, জরিপ, রেকর্ড হালনাগাদকরণ বা ব্যবস্থাপনা বিষয়ে নিম্নবর্ণিত কোনো কার্য ভূমি প্রতারণা সংক্রান্ত অপরাধ বলিয়া গণ্য হইবে, যথা:- (ক) অন্যের মালিকানাধীন ভূমি স্বীয় মালিকানাধীন ভূমি হিসাবে প্রচার করা; … (চ) কর্তৃপক্ষের নিকট মিথ্যা বা অসত্য তথ্য প্রদান করা; এবং … (২) কোনো ব্যক্তি উপ-ধারা (১) এ বর্ণিত কোনো অপরাধ সংঘটন করিলে তজ্জন্য তিনি অনধিক ৭(সাত) বৎসর কারাদণ্ড ও অর্থদণ্ডে দণ্ডনীয় হইবেন।",
    summary: {"bn": "অন্যের জমি নিজের বলে প্রচার করা বা কর্তৃপক্ষকে মিথ্যা তথ্য দেওয়া ভূমি প্রতারণা; সাজা সর্বোচ্চ ৭ বছর কারাদণ্ড ও অর্থদণ্ড।", "en": "Claiming another person's land as one's own, or giving false information to an authority, is land fraud: up to 7 years in prison and a fine."},
    uses: ["V6_OVERLAP", "V7_DUPLICATE_CLAIM", "consent"], reviewedBy: null,
  },
  {
    ...ACTS.LCPA, id: "lcpa-s7", section: "ধারা ৭(২)", url: "http://bdlaws.minlaw.gov.bd/act-1454/section-52771.html", lang: 'bn', topic: "No eviction without an order",
    quote: "(২) আইনানুগভাবে দখলের অধিকারপ্রাপ্ত কোনো ব্যক্তিকে উপযুক্ত আদালত বা কর্তৃপক্ষের আদেশ ব্যতীত তাহার দখলীয় ভূমি হইতে উচ্ছেদ বা দখলচ্যুত করা যাইবে না এবং তাহাকে উক্ত ভূমির দখল বা উহাতে প্রবেশে বাধা প্রদান করা যাইবে না।",
    summary: {"bn": "আদালত বা কর্তৃপক্ষের আদেশ ছাড়া বৈধ দখলদারকে উচ্ছেদ করা বা জমিতে ঢুকতে বাধা দেওয়া যাবে না।", "en": "A person lawfully in possession cannot be evicted, or kept off the land, without an order of a court or authority."},
    uses: ["refer"], reviewedBy: null,
  },
  {
    ...ACTS.LCPA, id: "lcpa-s10", section: "ধারা ১০", url: "http://bdlaws.minlaw.gov.bd/act-1454/section-52774.html", lang: 'bn', topic: "Damaging a boundary or boundary mark",
    quote: "১০। যদি কোনো ব্যক্তি অন্য কোনো ব্যক্তির আইনানুগভাবে দখলকৃত ভূমির সীমানা বা সীমানা চিহ্নের ক্ষতিসাধন করেন অথবা এইরূপ কোনো কার্য করেন যাহাতে উক্ত ভূমি অথবা উহাতে অবস্থিত স্থাপনা, বৃক্ষ, ফসলের কোনো ক্ষতি সাধিত হয়, তাহা হইলে অনুরূপ কার্য হইবে একটি অপরাধ, এবং তজ্জন্য তিনি অনধিক ২ (দুই) বৎসর কারাদণ্ড ও অর্থদণ্ডে দণ্ডনীয় হইবেন।",
    summary: {"bn": "অন্যের বৈধ দখলের জমির সীমানা বা সীমানা চিহ্নের ক্ষতি করা অপরাধ; সাজা সর্বোচ্চ ২ বছর কারাদণ্ড ও অর্থদণ্ড।", "en": "Damaging the boundary or boundary marks of land another person lawfully holds is an offence: up to 2 years in prison and a fine."},
    uses: ["V11_NEIGHBOURS"], reviewedBy: null,
  },
  {
    ...ACTS.LCPA, id: "lcpa-s23", section: "ধারা ২৩(১)", url: "http://bdlaws.minlaw.gov.bd/act-1454/section-52787.html", lang: 'bn', topic: "An integrated land database",
    quote: "২৩। (১) সরকার, সরকারি স্বার্থযুক্ত, দেওয়ানি মোকদ্দমাভুক্ত, ফৌজদারি মামলা ও সরকারি বা বেসরকারি ব্যাংক বা আর্থিক প্রতিষ্ঠানের ঋণ বা দায়বদ্ধ জমির তথ্য এবং ভূমি হস্তান্তর, নিবন্ধন, জরিপ, রেজিস্ট্রেশন ও রেকর্ড হালনাগাদকরণ সংক্রান্ত তথ্য প্রাপ্তি ও যাচাইয়ের উদ্দেশ্যে আন্তঃব্যবহারযোগ্য সমন্বিত ডাটাবেজ প্রস্তুত করিবে।",
    summary: {"bn": "সরকার জমির হস্তান্তর, নিবন্ধন, জরিপ ও রেকর্ডের তথ্য যাচাইয়ের জন্য আন্তঃব্যবহারযোগ্য সমন্বিত ডাটাবেজ তৈরি করবে।", "en": "The government is to build an interoperable integrated database to obtain and check land transfer, registration, survey and record information."},
    uses: ["V9_CADASTRAL"], reviewedBy: null,
  },
  {
    ...ACTS.LDT, id: "ldt-s3", section: "ধারা ৩(২)", url: "http://bdlaws.minlaw.gov.bd/act-1449/section-52578.html", lang: 'bn', topic: "Land development tax waived up to 25 bigha",
    quote: "(২) কৃষিকার্যের উপর নির্ভরশীল ব্যক্তি বা পরিবারভিত্তিক কৃষি ভূমির মোট পরিমাণ ৮.২৫ (আট দশমিক দুই পাঁচ) একর বা ২৫ (পঁচিশ) বিঘা পর্যন্ত হইলে উহার ভূমি উন্নয়ন কর মওকুফ থাকিবে এবং ইক্ষু, লবণ চাষের ভূমি ও কৃষকের পুকুর (বাণিজ্যিক মৎস্যচাষ ব্যতীত) উক্ত মওকুফের অন্তর্ভুক্ত হইবে:",
    summary: {"bn": "কৃষির ওপর নির্ভরশীল ব্যক্তি বা পরিবারের মোট কৃষি জমি ৮.২৫ একর বা ২৫ বিঘা পর্যন্ত হলে ভূমি উন্নয়ন কর মওকুফ; বেশি হলে পুরো জমির কর দিতে হয়।", "en": "For a person or family living on farming, land development tax is waived if their farm land totals up to 8.25 acres or 25 bigha; above that, tax is due on all of it."},
    uses: ["tax"], reviewedBy: null,
  },
  {
    ...ACTS.LDT, id: "ldt-s8", section: "ধারা ৮(১), ৮(৩)", url: "http://bdlaws.minlaw.gov.bd/act-1449/section-52583.html", lang: 'bn', topic: "Land tax is paid and kept electronically",
    quote: "৮। (১) সরকার, ইলেকট্রনিক পদ্ধতিতে ভূমি উন্নয়ন কর আদায় করিবে এবং উক্ত আদায়কৃত অর্থ বাংলাদেশ ব্যাংক কর্তৃক, সময় সময়, নির্ধারিত পদ্ধতিতে সরকারের নির্দিষ্ট কোডে জমার ব্যবস্থা করিবে। … (৩) ইলেকট্রনিক পদ্ধতিতে আদায়কৃত ভূমি উন্নয়ন করের দাখিলার কপি ইলেকট্রনিক পদ্ধতিতে সংরক্ষিত থাকিবে এবং ইলেকট্রনিক পদ্ধতিতে উক্ত দাখিলা যাচাই করিবার মাধ্যমও উক্ত দাখিলাতে সংযুক্ত থাকিবে।",
    summary: {"bn": "সরকার ইলেকট্রনিক পদ্ধতিতে ভূমি উন্নয়ন কর আদায় করবে; দাখিলার কপি ইলেকট্রনিকভাবে রাখা হবে ও যাচাই করা যাবে।", "en": "The government collects land development tax electronically; the receipt (dakhila) is kept electronically with a way to check it."},
    uses: ["V10_DOCUMENTS", "tax"], reviewedBy: null,
  },
  {
    ...ACTS.LDT, id: "ldt-s10", section: "ধারা ১০(১)", url: "http://bdlaws.minlaw.gov.bd/act-1449/section-52585.html", lang: 'bn', topic: "One holding per owner per mouza",
    quote: "১০। (১) কোনো ভূমি মালিকের একই মৌজায় একাধিক খতিয়ানে ভূমি থাকিলে, উহা একটি জমাবন্দিতে একত্রিত করিয়া ভূমি উন্নয়ন কর নির্ধারণ ও আদায় করিতে হইবে।",
    summary: {"bn": "একই মৌজায় একজনের একাধিক খতিয়ানে জমি থাকলে তা এক জমাবন্দিতে একত্র করে কর নির্ধারণ হবে।", "en": "If one owner has land under several khatians in the same mouza, it is combined into one holding (jamabandi) for the tax."},
    uses: ["fields"], reviewedBy: null,
  },
  {
    ...ACTS.LRA, id: "lra-s4", section: "ধারা ৪(১), ৪(৩)", url: "http://bdlaws.minlaw.gov.bd/act-1455/section-52795.html", lang: 'bn', topic: "Ceiling of 60 standard bigha of farm land",
    quote: "৪। (১) ৬০ (ষাট) প্রমিত বিঘার অধিক কৃষি ভূমির মালিক বা তাহার পরিবার হস্তান্তর, উত্তরাধিকার, দান বা অন্য কোনো উপায়ে নূতন কোনো কৃষি ভূমি অর্জন করিতে পারিবেন না। … (৩) ৬০ (ষাট) প্রমিত বিঘার কম কৃষি ভূমির মালিক বা তাহার পরিবার যে কোনো উপায়ে নূতন কৃষি ভূমি অর্জন করিতে পারিবেন, তবে উক্তরূপে অর্জিত নূতন ভূমি তাহার মালিকানায় থাকা কৃষি ভূমিসহ একত্রে ৬০ (ষাট) প্রমিত বিঘার অধিক হইবে না।",
    summary: {"bn": "৬০ প্রমিত বিঘার বেশি কৃষি জমির মালিক বা পরিবার নতুন কৃষি জমি কিনতে পারবে না; কম থাকলে কিনতে পারবে, তবে মোট ৬০ বিঘার বেশি নয়।", "en": "An owner or family with more than 60 standard bigha of farm land may not acquire more; below that they may, up to 60 bigha in all."},
    uses: ["ceiling"], reviewedBy: null,
  },
  {
    ...ACTS.LRA, id: "lra-s18", section: "ধারা ১৮", url: "http://bdlaws.minlaw.gov.bd/act-1455/section-52808.html", lang: 'bn', topic: "A digital land system in every land office",
    quote: "১৮। ভূমি সংস্কার বোর্ড দেশের সকল ভূমি অফিসে সকল তথ্যের ডিজিটাল তথ্য ভাণ্ডারসহ আধুনিক ডিজিটাল ভূমি ব্যবস্থা চালু করিবার ব্যবস্থা গ্রহণ করিবে।",
    summary: {"bn": "ভূমি সংস্কার বোর্ড দেশের সব ভূমি অফিসে ডিজিটাল তথ্য ভাণ্ডারসহ আধুনিক ডিজিটাল ভূমি ব্যবস্থা চালু করবে।", "en": "The Land Reform Board is to bring a modern digital land system, with a digital database, to every land office."},
    uses: ["V9_CADASTRAL"], reviewedBy: null,
  },
  {
    ...ACTS.SAT, id: "sat-89", section: "Section 89(1)", url: "http://bdlaws.minlaw.gov.bd/act-241/section-7068.html", lang: 'en', topic: "A transfer needs a registered deed",
    quote: "89. (1) Every such transfer shall be made by registered instrument, …",
    summary: {"bn": "জমি হস্তান্তর নিবন্ধিত দলিলে করতে হয়।", "en": "A transfer of a holding must be made by registered deed."},
    uses: ["refer"], reviewedBy: null,
  },
  {
    ...ACTS.SAT, id: "sat-143", section: "Section 143", url: "http://bdlaws.minlaw.gov.bd/act-241/section-7248.html", lang: 'en', topic: "Mutation keeps the record-of-rights up to date",
    quote: "143. The Collector shall maintain up-to-date, in the prescribed manner, the record-of-rights prepared or revised under Part IV or under this Part by correcting clerical mistakes and by incorporating therein the changes on account of- (a) the mutation of names as a result of transfer or inheritance; (b) the subdivision, amalgamation or consolidation of holdings; (c) the new settlement of lands or of holdings purchased by the Government; and (d) the abatement of rent on account of abandonment or diluvion or acquisition of land.",
    summary: {"bn": "কালেক্টর খতিয়ান হালনাগাদ রাখবেন: হস্তান্তর বা উত্তরাধিকারে নামজারি, জমি ভাগ বা একত্র হওয়া ইত্যাদি।", "en": "The Collector keeps the record-of-rights up to date, including mutation of names after a transfer or inheritance and the division or merging of holdings."},
    uses: ["refer", "V9_CADASTRAL"], reviewedBy: null,
  },
  {
    ...ACTS.SAT, id: "sat-144a", section: "Section 144A", url: "http://bdlaws.minlaw.gov.bd/act-241/section-7263.html", lang: 'en', topic: "The record-of-rights is presumed correct",
    quote: "144A. Every entry in a record-of-rights prepared or revised under section 144 shall be evidence of the matter referred to in such entry, and shall be presumed to be correct until it is proved by evidence to be incorrect.",
    summary: {"bn": "হালনাগাদ খতিয়ানের প্রতিটি লেখা প্রমাণ হিসেবে গণ্য এবং ভুল প্রমাণ না হওয়া পর্যন্ত সঠিক ধরা হয়।", "en": "Every entry in a revised record-of-rights is evidence and is presumed correct until proved wrong."},
    uses: ["V9_CADASTRAL", "refer"], reviewedBy: null,
  },
];

export const lawById = (id) => LAND_LAW.find((p) => p.id === id) ?? null;
/** Passages that bear on a check id or a topic tag ('tax', 'ceiling', 'refer', 'fields', 'consent'). */
export const lawFor = (use) => LAND_LAW.filter((p) => p.uses.includes(use));
