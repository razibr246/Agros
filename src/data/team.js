// The people behind Agros and the people who have seen it in the field (public page /team, "Team & field proof").
// Everything here comes from the team's own proof file (14 Dec 2026): photos with their captions, the meeting-request
// letter to the Dhamrai Upazila Agriculture Office and the office's received stamp. Never add a person, title or
// endorsement that is not in such a record, and never put a phone number, email or signature on the page: the letter
// carries them, so it is described here, not shown. A slot with `open: true` is an empty place kept for people who
// have not joined yet; it must never be filled with an invented name.
//
// Photos live in public/team/ (made from the proof file, compressed to WebP).

export const TEAM = [
  {
    id: 'lead',
    name: { bn: 'রাজিব মিয়া', en: 'Razib Miah' },
    nameNote: { bn: 'ছবির পাতায় নাম লেখা নেই; চিঠির স্বাক্ষর থেকে', en: 'The photo page carries no name; taken from the letter’s signatories' },
    roles: [
      { bn: 'দলনেতা', en: 'Team leader' },
      { bn: 'ডেভেলপার', en: 'Developer' },
      { bn: 'এআই/এমএল ইঞ্জিনিয়ার', en: 'AI/ML engineer' },
    ],
    photo: 'team/lead.webp',
    lead: true,
  },
  {
    id: 'rakibul',
    name: { bn: 'মো. রাকিবুল ইসলাম', en: 'Md. Rakibul Islam' },
    roles: [
      { bn: 'গবেষক ও আইওটি', en: 'Researcher & IoT' },
      { bn: 'প্রকল্প প্রধান', en: 'Project lead' },
    ],
    photo: 'team/rakibul.webp',
  },
  {
    id: 'lamia',
    name: { bn: 'লামিয়া আক্তার শরিফা', en: 'Lamia Akter Sharifa' },
    roles: [{ bn: 'প্রোডাক্ট / ইউএক্স ডিজাইনার', en: 'Product / UX designer' }],
    photo: 'team/lamia.webp',
  },
  {
    id: 'toufiq',
    name: { bn: 'মীর তৌফিক আহমেদ', en: 'Mir Toufiq Ahmed' },
    roles: [{ bn: 'বিষয় বিশেষজ্ঞ', en: 'Domain expert' }],
    note: { bn: 'মাঠে কৃষকদের সঙ্গে কাজটি চালু করেছেন', en: 'Took the work to the ground, with the farmers' },
    photo: 'team/toufiq.webp',
  },
  {
    id: 'nrb',
    name: null, // not given in the proof file
    place: { bn: 'প্রবাসী বাংলাদেশি · লন্ডন', en: 'Non-resident Bangladeshi · London' },
    roles: [{ bn: 'গবেষক ও ডেভেলপার', en: 'Researcher & developer' }],
    photo: 'team/nrb-london.webp',
  },
];

// The letter, described without its contact details.
export const LETTER = {
  date: '2026-12-13',
  to: { bn: 'উপজেলা কৃষি অফিসার, উপজেলা কৃষি অফিস, ধামরাই', en: 'Upazila Agriculture Officer, Upazila Agriculture Office, Dhamrai' },
  subject: { bn: 'অ্যাগ্রোস প্রকল্প উপস্থাপন ও পর্যালোচনার জন্য সাক্ষাতের অনুরোধ', en: 'Request for a meeting to present and review the Agros project' },
  signedBy: ['rakibul', 'lead', 'lamia'],
  recommended: '2026-12-12',
  received: '2026-12-13',
  promise: {
    bn: 'চিঠিতে কথা দেওয়া হয়েছিল: কারও নাম, পদবি বা অন্য তথ্য প্রকাশের আগে অনুমতি নেওয়া হবে।',
    en: 'The letter promised: we will seek permission before publishing anyone’s name, designation or other details.',
  },
};

// How the team worked, in the team's own words (14 Dec 2026). The team's account, not a measured study: the logged
// test sessions live in docs/USER_TESTING.md.
export const JOURNEY = [
  { id: 'listen', title: { bn: 'আগে শোনা', en: 'Listen first' }, text: { bn: 'কিছু বানানোর আগে কৃষকদের কাছে গিয়ে জেনেছি তাঁদের কী দরকার, কী সমস্যা।', en: 'Before building anything, we asked farmers what they need and what goes wrong.' } },
  { id: 'chain', title: { bn: 'পুরো শৃঙ্খল', en: 'The whole chain' }, text: { bn: 'তারপর কৃষি অফিস, হিমাগারসহ সংশ্লিষ্ট সবার কাছে গিয়ে তাঁদের প্রয়োজন আর সমস্যা শুনেছি।', en: 'Then the agriculture office, cold storage and the others along the chain: their needs and problems.' } },
  { id: 'build', title: { bn: 'ভেবে বানানো', en: 'Think, then build' }, text: { bn: 'যা শুনেছি তা নিয়ে ভেবে অ্যাগ্রোস বানিয়েছি।', en: 'We thought it through and built Agros from what we heard.' } },
  { id: 'return', title: { bn: 'ফিরে দেখানো', en: 'Back to them' }, text: { bn: 'অ্যাপ আর ওয়েব, দুই সংস্করণই নিয়ে আবার তাঁদের কাছে গিয়ে দেখিয়েছি।', en: 'We went back and showed them both versions, the app and the web.' } },
  { id: 'use', title: { bn: 'হাতে-কলমে ব্যবহার', en: 'Hands-on use' }, text: { bn: 'কৃষক আর বন্ধুরা দুই-তিন দিন নিজেরা ব্যবহার করে দেখেছেন অ্যাপটি কেমন।', en: 'Farmers and friends used it themselves for two or three days to see how it works.' } },
];

// Groups after the team. `people` are named only from a record; `open` slots wait for people still to come.
export const CIRCLES = [
  {
    id: 'officers',
    title: { bn: 'কৃষি কর্মকর্তা', en: 'Agriculture officers' },
    blurb: {
      bn: 'ধামরাই উপজেলা কৃষি অফিসে অ্যাগ্রোস দেখানো হয়েছে; অফিস চিঠিটি গ্রহণ করেছে।',
      en: 'Agros was shown at the Dhamrai Upazila Agriculture Office, which received the team’s letter.',
    },
    photo: { src: 'team/dhamrai-office.webp', caption: { bn: 'ধামরাই উপজেলা কৃষি অফিসে, ল্যাপটপে অ্যাগ্রোস', en: 'At the Dhamrai Upazila Agriculture Office, with Agros on the laptop' } },
    people: [
      {
        id: 'mhasan',
        name: { bn: 'মাহমুদুল হাসান', en: 'Mahmudul Hasan' },
        roles: [{ bn: 'কৃষি সম্প্রসারণ অফিসার, ধামরাই, ঢাকা', en: 'Agriculture Extension Officer, Dhamrai, Dhaka' }],
        source: { bn: 'অফিসের গ্রহণ-সিল, ১৩.১২.২০২৬', en: 'Office received stamp, 13.12.2026' },
      },
    ],
    open: 2,
  },
  {
    id: 'faculty',
    title: { bn: 'কৃষিতত্ত্ব শিক্ষক', en: 'Agronomy faculty' },
    blurb: {
      bn: 'অ্যাপটি ফোনে দেখে পর্যালোচনা করেছেন; আরও শিক্ষক যুক্ত হবেন।',
      en: 'Reviewed the app on a phone; more faculty will join.',
    },
    photo: { src: 'team/hashi.webp', aspect: '3/4', caption: { bn: 'ফোনে অ্যাগ্রোস দেখাচ্ছেন দলের সদস্য', en: 'A team member showing Agros on a phone' } },
    people: [
      {
        id: 'hashi',
        name: { bn: 'উসওয়াতুন হাসানা হাশি', en: 'Uswatun Hasana Hashi' },
        roles: [
          { bn: 'কৃষিতত্ত্ববিদ · সহকারী অধ্যাপক', en: 'Agronomist · Assistant Professor' },
          { bn: 'কৃষি বিজ্ঞান বিভাগ, স্বাস্থ্য ও জীবন বিজ্ঞান অনুষদ', en: 'Department of Agricultural Science, Faculty of Health and Life Sciences' },
        ],
      },
    ],
    open: 2,
  },
  {
    id: 'farmers',
    title: { bn: 'কৃষক', en: 'Farmers' },
    blurb: {
      bn: 'কাজ শুরুর আগে আমরা প্রথম কৃষকদের কাছে গিয়েছি। বানানোর পর অ্যাপ আর ওয়েব সংস্করণ নিয়ে আবার গিয়েছি; তাঁরা দুই-তিন দিন ব্যবহার করে দেখেছেন। নাম আসবে কেবল তাঁদের অনুমতি নিয়ে।',
      en: 'We went to farmers first, before building anything. Once it was built we went back with the app and the web version, and they used it for two or three days. Names will appear only with their permission.',
    },
    photos: [
      { src: 'team/farmer-1.webp', caption: { bn: 'কৃষক, হাতে অ্যাগ্রোস (নাম অনুমতি সাপেক্ষে)', en: 'A farmer holding Agros (name awaits permission)' } },
      { src: 'team/farmer-2.webp', caption: { bn: 'কৃষকের সঙ্গে দলের মীর তৌফিক আহমেদ', en: 'A farmer with Mir Toufiq Ahmed of the team' } },
    ],
    people: [],
    open: 3,
  },
  {
    id: 'supply',
    title: { bn: 'হিমাগার ও ট্রাক মালিক', en: 'Cold storage & truck owners' },
    blurb: { bn: 'হিমাগার মালিক আর ট্রাক/গাড়ির মালিকদের জন্য জায়গা রাখা আছে।', en: 'Places kept for cold storage owners and truck or car owners.' },
    people: [],
    open: 3,
  },
];
