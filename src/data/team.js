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
    roles: [
      { bn: 'প্রোডাক্ট / ইউএক্স ডিজাইনার', en: 'Product / UX designer' },
    ],
    photo: 'team/lamia.webp',
  },
  {
    id: 'anika',
    // Bangla spelling of the name to be checked by the team.
    name: { bn: 'আনিকা আনজুম অতশী', en: 'Anika Anzum Autoshie' },
    roles: [
      { bn: 'উপস্থাপক', en: 'Presenter' },
      { bn: 'ভিডিও এডিটর', en: 'Video editor' },
    ],
    photo: 'team/anika.webp',
  },
  {
    id: 'toufiq',
    name: { bn: 'মীর তৌফিক আহমেদ', en: 'Mir Toufiq Ahmed' },
    roles: [
      { bn: 'কৃষি ডোমেইন এক্সপার্ট', en: 'Agriculture domain expert' },
      { bn: 'মাঠ গবেষণা ও কৃষক সমন্বয়', en: 'Field research & farmer outreach' },
    ],
    photo: 'team/toufiq.webp',
  },
  {
    id: 'nrb',
    name: { bn: 'মো. মুদ্দাসের ফায়াজ মিনহাজ', en: 'Md Muddaser Fayaz Minhaj' },
    place: { bn: 'প্রবাসী বাংলাদেশি · লন্ডন', en: 'Non-resident Bangladeshi · London' },
    roles: [
      { bn: 'গবেষক ও ডেভেলপার', en: 'Researcher & developer' },
      { bn: 'স্কেলেবিলিটি ও গ্লোবাল আর্কিটেকচার', en: 'Scalability & global architecture' },
    ],
    note: {
      bn: 'মূল ধারণা গবেষণা, উন্নয়ন ও স্কেলেবল আর্কিটেকচারে গভীর অবদান; লন্ডন থেকে বড় অ্যাপ্লিকেশন পরিচালনা ও আন্তর্জাতিক বিস্তারে যুক্ত।',
      en: 'Deeply contributed to core research, development & scalable architecture; maintains large-scale apps in London and guides global adaptability.',
    },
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
    stamp: { src: 'team/dhamrai-stamp.webp', caption: { bn: 'অফিসের গ্রহণ-সিল ও স্বাক্ষর · ১৩.১২.২০২৬', en: 'Office received stamp & signature · 13.12.2026' } },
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
    photos: [
      { src: 'team/hashi.webp', caption: { bn: 'উসওয়াতুন হাসানা হাশি — ফোনে অ্যাগ্রোস পর্যালোচনা করছেন', en: 'Uswatun Hasana Hashi reviewing Agros on a phone' } },
      { src: 'team/muhasin.webp', caption: { bn: 'মো. মুহসিন আলী — ফোনে অ্যাগ্রোস পর্যালোচনা করছেন', en: 'Md Muhasin Ali reviewing Agros on a phone' } },
      { src: 'team/towkir.webp', caption: { bn: 'জনাব মো. তৌকির আহমেদ — ফোনে অ্যাগ্রোস পর্যালোচনা করছেন', en: 'Mr. Md. Towkir Ahmed reviewing Agros on a phone' } },
      { src: 'team/rahim.webp', caption: { bn: 'অধ্যাপক ড. এম এ রহিম — ফোনে অ্যাগ্রোস পর্যালোচনা করছেন', en: 'Professor Dr. M A Rahim reviewing Agros on a phone' } },
    ],
    people: [
      {
        id: 'hashi',
        name: { bn: 'উসওয়াতুন হাসানা হাশি', en: 'Uswatun Hasana Hashi' },
        roles: [
          { bn: 'কৃষিতত্ত্ববিদ · সহকারী অধ্যাপক', en: 'Agronomist · Assistant Professor' },
          { bn: 'কৃষি বিজ্ঞান বিভাগ, স্বাস্থ্য ও জীবন বিজ্ঞান অনুষদ', en: 'Department of Agricultural Science, Faculty of Health and Life Sciences' },
        ],
      },
      {
        id: 'muhasin',
        name: { bn: 'মো. মুহসিন আলী', en: 'Md Muhasin Ali' },
        roles: [
          { bn: 'কৃষিতত্ত্ববিদ · শিক্ষক', en: 'Agronomist · Faculty' },
          { bn: 'কৃষি বিজ্ঞান বিভাগ, স্বাস্থ্য ও জীবন বিজ্ঞান অনুষদ', en: 'Department of Agricultural Science, Faculty of Health and Life Sciences' },
        ],
      },
      {
        id: 'towkir',
        name: { bn: 'জনাব মো. তৌকির আহমেদ', en: 'Mr. Md. Towkir Ahmed' },
        roles: [
          { bn: 'কৃষিতত্ত্ববিদ · শিক্ষক', en: 'Agronomist · Faculty' },
          { bn: 'কৃষি বিজ্ঞান বিভাগ, স্বাস্থ্য ও জীবন বিজ্ঞান অনুষদ', en: 'Department of Agricultural Science, Faculty of Health and Life Sciences' },
        ],
      },
      {
        id: 'rahim',
        name: { bn: 'অধ্যাপক ড. এম এ রহিম', en: 'Professor Dr. M A Rahim' },
        roles: [
          { bn: 'অধ্যাপক · কৃষিতত্ত্ববিদ', en: 'Professor · Agronomist' },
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
      { src: 'team/farmer-1.webp', caption: { bn: 'কৃষক, হাতে অ্যাগ্রোস', en: 'A farmer holding Agros' } },
      { src: 'team/farmer-2.webp', caption: { bn: 'কৃষকের সঙ্গে দলের মীর তৌফিক আহমেদ', en: 'A farmer with Mir Toufiq Ahmed of the team' } },
      { src: 'team/farmer-3.webp', caption: { bn: 'দুই কৃষক, হাতে অ্যাগ্রোস', en: 'Two farmers holding Agros in the field' } },
      { src: 'team/farmer-4.webp', caption: { bn: 'কৃষকের সঙ্গে দলনেতা রাজিব মিয়া', en: 'A farmer with team leader Razib Miah' } },
      { src: 'team/farmer-5.webp', caption: { bn: 'জমিতে কৃষক, হাতে অ্যাগ্রোস', en: 'A farmer testing Agros in the field' } },
      { src: 'team/farmer-6.webp', caption: { bn: 'তিন কৃষক, হাতে অ্যাগ্রোস', en: 'Three farmers reviewing Agros together' } },
      { src: 'team/farmer-7.webp', caption: { bn: 'কৃষকদের সঙ্গে দলনেতা রাজিব মিয়া', en: 'Farmers with team leader Razib Miah' } },
    ],
    people: [],
    open: 3,
  },
  {
    id: 'supply',
    title: { bn: 'হিমাগার, অটো ও ট্রাক চালক-মালিক', en: 'Cold storage, auto & truck owners' },
    blurb: {
      bn: 'ধামরাইয়ে এক হিমাগার মালিকের পাশাপাশি স্থানীয় অটো ও পরিবহন চালকদের কাছেও ফোনে অ্যাগ্রোস দেখানো হয়েছে। মাঠ থেকে উপজেলা বাজারে ফসল, বীজ ও মালামাল পরিবহনের মাধ্যমে কৃষকের কাজ সহজ হয় এবং চালকদের বাড়তি আয়ের সুযোগ তৈরি হয়। আরও হিমাগার, অটো ও ট্রাক মালিকদের জন্য জায়গা রাখা আছে।',
      en: 'Alongside a cold storage owner in Dhamrai, we showed Agros on a phone to local auto and transport drivers. Carrying crops, seeds, and farm supplies between fields and upazila markets helps farmers move goods on time and gives drivers extra income. Places are kept for more cold storage, auto, and truck owners.',
    },
    photos: [
      {
        src: 'team/coldstore-dhamrai.webp',
        caption: {
          bn: 'ধামরাইয়ের এক হিমাগার মালিকের সঙ্গে দলের লামিয়া আক্তার শরিফা, হাতে অ্যাগ্রোস',
          en: 'A cold storage owner in Dhamrai with Lamia Akter Sharifa of the team, holding Agros',
        },
      },
      {
        src: 'team/driver-auto-1.webp',
        caption: {
          bn: 'উপজেলা বাজারে ফসল ও বীজ পরিবহনের জন্য স্থানীয় অটো চালকের সঙ্গে দলের প্রকল্প প্রধান মো. রাকিবুল ইসলাম (রাকিব) — বাড়তি আয়ের সুযোগ',
          en: 'Local auto driver with project lead Md. Rakibul Islam (Rakib), holding Agros — extra income carrying crops and seeds to the upazila market',
        },
      },
      {
        src: 'team/driver-auto-2.webp',
        caption: {
          bn: 'আরেকজন অটো ও পরিবহন চালকের সঙ্গে দলের প্রকল্প প্রধান মো. রাকিবুল ইসলাম (রাকিব), হাতে অ্যাগ্রোস — ফসল ও মালামাল আনা-নেওয়ার সেবা',
          en: 'Another local auto and transport driver with project lead Md. Rakibul Islam (Rakib) showing Agros for crop and seed delivery',
        },
      },
    ],
    people: [],
    open: 2,
  },
];
