// The papers a cold store (himagar) and a truck driver give before the upazila office lets them work on Agros.
// Hand-entered, each with where the requirement comes from and the date it was checked (CHECKED). Re-check them before
// relying on them; never add a paper from memory.
//
// `basis` says why the paper is asked for:
//   law   a Bangladesh law or the authority that issues it requires the business or vehicle to hold it (source given)
//   rule  Agros asks for it so the office can tell who it is dealing with; no law is claimed
// The office looks at the paper and the number; a "verified" mark means the office checked what it was shown. It never
// means DAM, BRTA or the NID wing confirmed it: the app has no link to their records.

export const CHECKED = '2026-12-14';

export const SOURCES = {
  ama2018: {
    title: { bn: 'কৃষি বিপণন আইন, ২০১৮ (আইন নং ৪৪), ধারা ৬(১): গুদাম বা হিমাগার চালাতে কৃষি বিপণন অধিদপ্তরের লাইসেন্স', en: 'Agricultural Marketing Act 2018 (Act 44), s.6(1): a licence from the Department of Agricultural Marketing to run a warehouse or cold store' },
    url: 'https://leap.unep.org/en/countries/bd/national-legislation/agricultural-marketing-act-2018-act-no-44-2018',
  },
  damFees: {
    title: { bn: 'কৃষি বিপণন লাইসেন্স বছরে নবায়ন; হিমাগারের ফি ১,৫০০ টাকা, নবায়ন ৮০০ টাকা (২০২১ সালের প্রতিবেদন)', en: 'Agro-business licences are renewed every year; cold store fee Tk 1,500, renewal Tk 800 (2021 report)' },
    url: 'https://businesspostbd.com/front/2021-11-28/no-licence-no-agro-business-38088',
  },
  tradeLicence: {
    title: { bn: 'সিটি কর্পোরেশন/পৌরসভা/ইউনিয়ন পরিষদের ট্রেড লাইসেন্স, এক বছরের জন্য', en: 'Trade licence from the city corporation, municipality or union parishad, valid one year' },
    url: 'https://www.dhl.com/discover/en-bd/logistics-advice/import-export-advice/trade-licence-and-more-government-permits-bangladesh-export',
  },
  brtaPortal: {
    title: { bn: 'বিআরটিএ সার্ভিস পোর্টাল: ফিটনেস, ট্যাক্স টোকেন, রুট পারমিট ও লাইসেন্সের ফি', en: 'BRTA Service Portal: fitness, tax token, route permit and licence fees' },
    url: 'https://bsp.brta.gov.bd/',
  },
  rta2018Papers: {
    title: { bn: 'সড়ক পরিবহন আইন ২০১৮: ফিটনেস, ট্যাক্স টোকেন, রুট পারমিট ও লাইসেন্সের মেয়াদ পেরোলে জরিমানা', en: 'Road Transport Act 2018: fines for lapsed fitness certificates, tax tokens, route permits and licences' },
    url: 'https://www.thedailystar.net/backpage/news/updating-transport-papers-govt-caves-waives-delay-fine-1856902',
  },
  seeds2018: {
    title: { bn: 'বীজ আইন, ২০১৮, ধারা ৮(১): নিবন্ধন সনদ ছাড়া কেউ বীজ ডিলার হিসেবে ব্যবসা করতে পারবে না', en: 'Seeds Act 2018, s.8(1): nobody may do business as a seed dealer without a registration certificate' },
    url: 'http://bdlaws.minlaw.gov.bd/act-1227/section-46349.html',
  },
  fertiliser2006: {
    title: { bn: 'সার (ব্যবস্থাপনা) আইন, ২০০৬, ধারা ৮(১): নিবন্ধন ছাড়া সার মজুদ, বিতরণ, পরিবহন বা বিক্রি নয়', en: 'Fertiliser (Management) Act 2006, s.8(1): no storing, distributing, transporting or selling fertiliser without registration' },
    url: 'https://bdlaws.minlaw.gov.bd/act-934/section-26880.html',
  },
  pesticides2018: {
    title: { bn: 'বালাইনাশক আইন, ২০১৮, ধারা ৯–১১: বালাইনাশকের লাইসেন্স ও তার ২ বছরের মেয়াদ', en: 'Pesticides Act 2018, ss.9–11: licences for pesticides, valid for 2 years' },
    url: 'https://bdlaws.minlaw.gov.bd/act-details-1243.html',
  },
};

// Licences a shop on Krishi Dokan gives, by what it sells (ids as SELL_KINDS in engine/accounts.js). The three Acts
// were opened and read on SELLER_CHECKED. The Pesticides Act speaks of the holder of a brand's registration, so for a
// small retailer the licence is asked for as Agros's rule, with no claim that the Act names retailers.
export const SELLER_CHECKED = '2026-12-23';
export const SELLER_LICENCES = {
  trade: { basis: 'law', source: 'tradeLicence' },
  seed: { basis: 'law', source: 'seeds2018' },
  fertiliser: { basis: 'law', source: 'fertiliser2006' },
  protect: { basis: 'rule', source: 'pesticides2018' },
};

const NUM = /^[\p{L}\p{M}\p{N} ./-]{4,40}$/u;

// One entry per paper. `number`: a format the number must match (checked as far as it is known; the office checks the
// paper itself). `expires`: the paper has an end date that must be given and must not have passed. `photo`: a picture
// of the paper (or the person) is asked for; only its SHA-256 leaves the phone.
export const DOCS = {
  coldstore: [
    { id: 'damLicence', basis: 'law', source: 'ama2018', also: 'damFees', expires: true, photo: true, number: NUM,
      bn: 'কৃষি বিপণন অধিদপ্তরের (DAM) হিমাগার লাইসেন্স', en: 'DAM cold storage licence',
      help: { bn: 'লাইসেন্স নম্বর ও মেয়াদ শেষের তারিখ; প্রতি বছর নবায়ন হয়।', en: 'Licence number and expiry date; renewed every year.' } },
    { id: 'tradeLicence', basis: 'law', source: 'tradeLicence', expires: true, photo: true, number: NUM,
      bn: 'ট্রেড লাইসেন্স', en: 'Trade licence',
      help: { bn: 'যে পৌরসভা বা ইউনিয়ন পরিষদের এলাকায় হিমাগার।', en: 'From the municipality or union parishad where the store stands.' } },
    { id: 'ownerNid', basis: 'rule', expires: false, photo: true, nid: true,
      bn: 'মালিকের জাতীয় পরিচয়পত্র', en: 'Owner’s national ID',
      help: { bn: '১০, ১৩ বা ১৭ অঙ্ক। অফিস কার্ড দেখে; এনআইডি সার্ভারের সঙ্গে মেলানো হয় না।', en: '10, 13 or 17 digits. The office looks at the card; it is not matched with the NID server.' } },
    { id: 'storePhoto', basis: 'rule', expires: false, photo: true,
      bn: 'হিমাগারের ছবি (সামনে থেকে, নামফলকসহ)', en: 'Photo of the store (front, with the name board)',
      help: { bn: 'অফিস চাইলে সরেজমিনে দেখতে যায়।', en: 'The office may visit to see it.' } },
  ],
  driver: [
    { id: 'nid', basis: 'rule', expires: false, photo: true, nid: true,
      bn: 'জাতীয় পরিচয়পত্র', en: 'National ID',
      help: { bn: '১০, ১৩ বা ১৭ অঙ্ক। অফিস কার্ড দেখে; এনআইডি সার্ভারের সঙ্গে মেলানো হয় না।', en: '10, 13 or 17 digits. The office looks at the card; it is not matched with the NID server.' } },
    { id: 'drivingLicence', basis: 'law', source: 'rta2018Papers', also: 'brtaPortal', expires: true, photo: true, number: NUM,
      bn: 'বিআরটিএ ড্রাইভিং লাইসেন্স (পেশাদার, ভারী/মাঝারি যান)', en: 'BRTA driving licence (professional, heavy/medium vehicle)',
      help: { bn: 'স্মার্ট কার্ডের কিউআর কোড বিআরটিএর সঙ্গে মেলানো যায়; অফিস তা নিজে দেখে।', en: 'The smart card’s QR code can be checked with BRTA; the office does that itself.' } },
    { id: 'vehicleReg', basis: 'law', source: 'brtaPortal', expires: false, photo: true, number: /^[\p{L}\p{M}\p{N} .-]{5,30}$/u,
      bn: 'গাড়ির নিবন্ধন সনদ (ব্লু বুক)', en: 'Vehicle registration certificate',
      help: { bn: 'যেমন: ঢাকা মেট্রো-ট ১১-২২৩৩', en: 'e.g. Dhaka Metro-Ta 11-2233' } },
    { id: 'fitness', basis: 'law', source: 'rta2018Papers', also: 'brtaPortal', expires: true, photo: true, number: NUM,
      bn: 'ফিটনেস সনদ', en: 'Fitness certificate', help: { bn: 'মেয়াদ পেরোলে ট্রিপ নেওয়া যাবে না।', en: 'No trips once it has lapsed.' } },
    { id: 'taxToken', basis: 'law', source: 'rta2018Papers', also: 'brtaPortal', expires: true, photo: true, number: NUM,
      bn: 'ট্যাক্স টোকেন', en: 'Tax token', help: { bn: 'বছরে একবার নবায়ন।', en: 'Renewed every year.' } },
    { id: 'routePermit', basis: 'law', source: 'rta2018Papers', also: 'brtaPortal', expires: true, photo: true, number: NUM,
      bn: 'রুট পারমিট', en: 'Route permit', help: { bn: 'বাণিজ্যিক যানের জন্য।', en: 'For commercial vehicles.' } },
    { id: 'insurance', basis: 'rule', expires: true, photo: true, number: NUM,
      bn: 'গাড়ির বিমা', en: 'Vehicle insurance', help: { bn: 'Agros চায়, যাতে মালের ক্ষতি হলে দাবি করা যায়; আইনের বাধ্যবাধকতা এখানে দাবি করা হচ্ছে না।', en: 'Agros asks for it so a claim can be made if goods are damaged; no legal requirement is claimed here.' } },
    { id: 'selfie', basis: 'rule', expires: false, photo: true,
      bn: 'চালকের ছবি (সেলফি)', en: 'Driver’s photo (selfie)', help: { bn: 'যিনি গাড়ি চালাবেন তাঁর ছবি; কৃষক ও ক্রেতা ট্রিপের সময় দেখবেন।', en: 'The person who will drive; the farmer or buyer sees it on the trip.' } },
  ],
};
