// Pure state, access-control scheduling, live-data sync, and Markdown export helpers
// for the /docs page (pitch, technical documentation, edits kept in this browser).
// Pure JS so it runs in Node tests and browser offline-first via localStorage.

import { TEAM } from '../data/team.js';

// Raise the number when the pitch text changes: a browser that saved the old wording would otherwise keep showing it.
export const DOCS_STORAGE_KEY = 'agros_live_docs_v2';

export const DEFAULT_SCHEDULE_WINDOW = {
  startAt: '2026-06-10T00:00',
  endAt: '2026-06-14T23:59',
};

export const PITCH_SECTION_IDS = [
  'problem',
  'solution',
  'why-now',
  'product-demo',
  'market',
  'business-model',
  'traction',
  'competition',
  'unique-advantage',
  'go-to-market',
  'team',
  'vision',
];

// Every line here must hold up when a judge asks "where is that from?": a figure names its source or the file that
// measured it, a plan says it is a plan, and nothing that runs only as a demo is called live. The business model is the
// one in docs/BUSINESS_MODEL.md and /business; change them together (liveDocs.test.js holds the wording rules).
export const DEFAULT_PITCH_SECTIONS = [
  {
    id: 'problem',
    title: { en: 'Problem', bn: 'সমস্যা' },
    body: {
      en: 'Rahim (a sample farmer) has two bigha in Godagari and one question each season: what do I sow, and when? The calendar he inherited no longer fits the weather. Bangladesh has about 1.69 crore farm households (16.88 million, BBS Agriculture Census 2019, final report). Advice for a whole district cannot tell him about his own two bigha.',
      bn: 'রহিমের (নমুনা কৃষক) গোদাগাড়ীতে দুই বিঘা জমি। প্রতি মৌসুমে তাঁর একটাই প্রশ্ন: কী বুনব, কবে বুনব? বাপ-দাদার পঞ্জিকা এখনকার আবহাওয়ার সাথে মেলে না। দেশে কৃষক পরিবার প্রায় ১ কোটি ৬৯ লাখ (বিবিএস কৃষিশুমারি ২০১৯, চূড়ান্ত প্রতিবেদন)। পুরো জেলার পরামর্শ দিয়ে তাঁর নিজের দুই বিঘার উত্তর মেলে না।',
    },
  },
  {
    id: 'solution',
    title: { en: 'Solution', bn: 'সমাধান' },
    body: {
      en: 'Agros answers that question for one field, in Bangla: the crop, the day to sow, the reason, and what to do this week about water, heat and flood. The numbers come from fixed formulas over 25 seasons of weather. AI only explains them, and an answer with a date or an amount that is not in the data is sent back before the farmer sees it.',
      bn: 'অ্যাগ্রোস ওই প্রশ্নের উত্তর দেয় একটি জমির জন্য, বাংলায়: কোন ফসল, কবে বোনা, কেন, আর এই সপ্তাহে সেচ, তাপ ও বন্যা নিয়ে কী করবেন। সংখ্যাগুলো আসে ২৫ মৌসুমের আবহাওয়ার ওপর বাঁধা সূত্র থেকে। AI শুধু বুঝিয়ে বলে; উত্তরে তথ্যের বাইরের কোনো তারিখ বা পরিমাণ থাকলে কৃষক দেখার আগেই তা ফেরত যায়।',
    },
  },
  {
    id: 'why-now',
    title: { en: 'Why Now', bn: 'কেন এখন' },
    body: {
      en: 'The data is now free and covers every field: NASA POWER weather, Sentinel-1 and Sentinel-2 images, GloFAS river forecasts. A phone browser can run the whole calculation, and a leaf photo model, without a server.',
      bn: 'তথ্য এখন বিনা খরচে, সব জমির জন্য পাওয়া যায়: NASA POWER আবহাওয়া, Sentinel-1 ও Sentinel-2 ছবি, GloFAS নদীর পূর্বাভাস। পুরো হিসাব, এমনকি পাতার ছবি পড়াও, এখন ফোনের ব্রাউজারেই চলে, সার্ভার লাগে না।',
    },
  },
  {
    id: 'product-demo',
    title: { en: 'Product Demo', bn: 'প্রোডাক্ট ডেমো' },
    body: {
      en: 'Three pages tell the story. #/farmer: today on one field. #/farmer/plan: the season decision and its reasons. #/officer/triage: which farms the officer should see first. Farmers, fields and requests shown are samples and marked so; weather, satellite, soil and price data are real.',
      bn: 'তিনটি পাতায় পুরো গল্প। #/farmer: একটি জমির আজকের কাজ। #/farmer/plan: মৌসুমের সিদ্ধান্ত ও কারণ। #/officer/triage: অফিসার আগে কোন জমি দেখবেন। দেখানো কৃষক, জমি ও আবেদন নমুনা, সেভাবেই চিহ্ন দেওয়া; আবহাওয়া, উপগ্রহ, মাটি ও দামের তথ্য আসল।',
    },
  },
  {
    id: 'market',
    title: { en: 'Market', bn: 'বাজার' },
    body: {
      en: 'The user is the farmer; the customer is the office that serves farmers. There are 495 upazilas. We give no market value in taka, because no office has paid yet and we have not measured what one would pay.',
      bn: 'ব্যবহার করবেন কৃষক; টাকা দেবে কৃষককে সেবা দেয় এমন অফিস। দেশে উপজেলা ৪৯৫টি। টাকার অঙ্কে বাজারের আকার বলছি না, কারণ এখনো কোনো অফিস টাকা দেয়নি, কত দেবে তা-ও মাপা হয়নি।',
    },
  },
  {
    id: 'business-model',
    title: { en: 'Business Model', bn: 'ব্যবসায়িক মডেল' },
    body: {
      en: 'Farmers pay nothing, ever. To be tested in a pilot: a licence for each upazila office, deployment contracts with climate and food programmes, and a consent-only risk service for lenders and insurers. What is measured today is the cost of an AI answer; see #/business.',
      bn: 'কৃষকের কাছ থেকে কখনো টাকা নেওয়া হবে না। পাইলটে যাচাই হবে: উপজেলা অফিসপ্রতি লাইসেন্স, জলবায়ু ও খাদ্য কর্মসূচির সাথে চুক্তি, আর কৃষকের সম্মতি নিয়ে ব্যাংক ও বিমার জন্য ঝুঁকির হিসাব। আজ যা মাপা আছে তা হলো একটি AI উত্তরের খরচ; দেখুন #/business।',
    },
  },
  {
    id: 'traction',
    title: { en: 'Field Record', bn: 'মাঠের রেকর্ড' },
    body: {
      en: 'Dhamrai only, and reported by our own team. 4 Nov 2026: five farmers and the upazila agriculture officer went through the app. 12 Nov: three farmers and a block officer used it, and the upazila officer checked crop rules one by one. 13 Dec: the office received our letter. No signed pilot and no paying customer yet.',
      bn: 'শুধু ধামরাই, আর এসব আমাদের দলের নিজের জানানো। ৪ নভেম্বর ২০২৬: পাঁচজন কৃষক ও উপজেলা কৃষি কর্মকর্তা অ্যাপটি দেখেন। ১২ নভেম্বর: তিনজন কৃষক ও একজন ব্লক কর্মকর্তা ব্যবহার করেন, আর উপজেলা কর্মকর্তা ফসলের নিয়ম একে একে যাচাই করেন। ১৩ ডিসেম্বর: অফিস আমাদের চিঠি গ্রহণ করে। সই করা পাইলট বা টাকা দেওয়া গ্রাহক এখনো নেই।',
    },
  },
  {
    id: 'competition',
    title: { en: 'What Exists Already', bn: 'এখন যা আছে' },
    body: {
      en: 'BAMIS gives weather advice, Krishoker Janala describes crop problems, and the Krishi Call Centre (16123) answers by phone. They are good, and Agros quotes and links to them. What we add is one decision for one field, with the source of each number beside it. We have not yet compared results side by side.',
      bn: 'BAMIS আবহাওয়ার পরামর্শ দেয়, কৃষকের জানালা ফসলের সমস্যা চেনায়, কৃষি কল সেন্টার (১৬১২৩) ফোনে উত্তর দেয়। এগুলো ভালো; অ্যাগ্রোস এদের কথাই সূত্রসহ দেখায়। আমরা যোগ করি একটি জমির জন্য একটি সিদ্ধান্ত, পাশে প্রতিটি সংখ্যার উৎস। পাশাপাশি রেখে ফল তুলনা এখনো করা হয়নি।',
    },
  },
  {
    id: 'unique-advantage',
    title: { en: 'What Is Different', bn: 'কোথায় আলাদা' },
    body: {
      en: 'The AI does not decide. The dates and amounts in each answer are checked against the data it was given; a wrong one is asked for again, and if it is still wrong it is taken out. Try to fool it below. No spray dose is ever given, and a message in the office’s name needs an officer’s approval. The season plan still opens without a network.',
      bn: 'AI সিদ্ধান্ত নেয় না। তার উত্তরের তারিখ ও পরিমাণ তাকে দেওয়া তথ্যের সাথে মেলানো হয়; ভুল হলে আবার চাওয়া হয়, তবু ভুল থাকলে বাদ যায়। নিচে নিজে ঠকিয়ে দেখুন। কীটনাশকের মাত্রা কখনো বলা হয় না, আর অফিসের নামে কোনো বার্তা অফিসারের অনুমোদন ছাড়া যায় না। নেট না থাকলেও মৌসুমের পরিকল্পনা খোলে।',
    },
  },
  {
    id: 'go-to-market',
    title: { en: 'How It Would Spread', bn: 'যেভাবে ছড়াবে' },
    body: {
      en: 'Through the officer, not an app store. One union for one Rabi season, then one upazila, then seven, then the country; each step starts only when the one before has passed its test. The first step waits for the Dhamrai office to sign.',
      bn: 'অ্যাপ স্টোর দিয়ে নয়, অফিসারের হাত ধরে। এক ইউনিয়নে এক রবি মৌসুম, তারপর এক উপজেলা, তারপর সাতটি, তারপর দেশ; আগের ধাপ পরীক্ষায় পাস না করলে পরেরটি শুরু হবে না। প্রথম ধাপ ধামরাই অফিসের সইয়ের অপেক্ষায়।',
    },
  },
  {
    id: 'team',
    title: { en: 'Team', bn: 'টিম' },
    body: {
      en: 'Team Doom, six people: software and AI, IoT, design, agriculture and field work, presentation, and one non-resident Bangladeshi member in London. Names and roles are below and on #/team.',
      bn: 'টিম ডুম, ছয়জন: সফটওয়্যার ও AI, আইওটি, ডিজাইন, কৃষি ও মাঠের কাজ, উপস্থাপনা, আর লন্ডনে থাকা একজন প্রবাসী বাংলাদেশি সদস্য। নাম ও দায়িত্ব নিচে এবং #/team পাতায়।',
    },
  },
  {
    id: 'vision',
    title: { en: 'Vision', bn: 'লক্ষ্য' },
    body: {
      en: 'Every farmer in Bangladesh can ask what to do on their own field this week and get an answer they can check.',
      bn: 'দেশের প্রতিটি কৃষক যেন জানতে পারেন এই সপ্তাহে নিজের জমিতে কী করবেন, আর উত্তরটা যেন নিজেই যাচাই করতে পারেন।',
    },
  },
];

export const DEFAULT_TEAM_MEMBERS = TEAM.map((m) => ({
  id: m.id,
  name: m.name?.en ?? m.place?.en ?? 'Researcher & Developer',
  nameBn: m.name?.bn ?? m.place?.bn ?? 'গবেষক ও ডেভেলপার',
  role: (m.roles ?? []).map((r) => r.en).join(' · '),
  roleBn: (m.roles ?? []).map((r) => r.bn).join(' · '),
  email: '',
  photo: m.photo ?? '',
}));

export function createDefaultDocsConfig() {
  return {
    version: 1,
    teamName: 'Team Doom',
    access: {
      // 'on' | 'off' | 'scheduled'
      mode: 'on',
      startAt: DEFAULT_SCHEDULE_WINDOW.startAt,
      endAt: DEFAULT_SCHEDULE_WINDOW.endAt,
    },
    pitchSections: DEFAULT_PITCH_SECTIONS.map((s) => ({ ...s })),
    teamMembers: DEFAULT_TEAM_MEMBERS.map((m) => ({ ...m })),
    updatedAt: new Date().toISOString(),
  };
}

export function isDocsAccessible(access, now = new Date()) {
  if (!access || typeof access !== 'object') {
    return { allowed: true, reason: 'default-open' };
  }
  if (access.mode === 'off') {
    return { allowed: false, reason: 'disabled-by-admin' };
  }
  if (access.mode === 'on') {
    return { allowed: true, reason: 'enabled-by-admin' };
  }
  if (access.mode === 'scheduled') {
    const t = now instanceof Date ? now.getTime() : Date.parse(now);
    const start = Date.parse(access.startAt);
    const end = Date.parse(access.endAt);
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      return { allowed: false, reason: 'invalid-schedule' };
    }
    if (t < start) return { allowed: false, reason: 'before-window', startAt: access.startAt, endAt: access.endAt };
    if (t > end) return { allowed: false, reason: 'after-window', startAt: access.startAt, endAt: access.endAt };
    return { allowed: true, reason: 'within-window', startAt: access.startAt, endAt: access.endAt };
  }
  return { allowed: true, reason: 'fallback' };
}

export function loadDocsConfig() {
  try {
    const raw = localStorage.getItem(DOCS_STORAGE_KEY);
    if (!raw) return createDefaultDocsConfig();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createDefaultDocsConfig();
    const def = createDefaultDocsConfig();
    return {
      ...def,
      ...parsed,
      access: { ...def.access, ...(parsed.access || {}) },
      pitchSections: Array.isArray(parsed.pitchSections) && parsed.pitchSections.length
        ? parsed.pitchSections
        : def.pitchSections,
      teamMembers: Array.isArray(parsed.teamMembers) && parsed.teamMembers.length
        ? parsed.teamMembers
        : def.teamMembers,
    };
  } catch {
    return createDefaultDocsConfig();
  }
}

export function saveDocsConfig(config) {
  const next = {
    ...config,
    version: (config?.version ?? 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

export function reorderSections(sections, index, direction) {
  const list = [...sections];
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) {
    return list;
  }
  const [item] = list.splice(index, 1);
  list.splice(target, 0, item);
  return list;
}

export function exportDocsMarkdown(config, liveMetrics = {}) {
  const lines = [
    `# Agros — Live Technical Documentation & Pitch Deck (v${config.version ?? 1})`,
    `Updated: ${config.updatedAt ?? new Date().toISOString()}`,
    '',
    '## Counts in this demo (sample records in this browser)',
    `- Active Upazila: ${liveMetrics.upazila ?? 'Godagari'}`,
    `- Harvest Lots: ${liveMetrics.lotsCount ?? 0}`,
    `- Active Orders: ${liveMetrics.ordersCount ?? 0}`,
    `- Exchange Transfers: ${liveMetrics.transfersCount ?? 0}`,
    `- Community Posts: ${liveMetrics.postsCount ?? 0}`,
    '',
    '## Pitch',
  ];
  for (const sec of config.pitchSections || []) {
    lines.push(`### ${sec.title?.en ?? sec.id}`);
    lines.push(sec.body?.en ?? '');
    lines.push('');
  }
  lines.push(`## Team (${config.teamName ?? 'Team Doom'})`);
  for (const m of config.teamMembers || []) {
    lines.push(`- **${m.name}** — ${m.role}${m.email ? ` (${m.email})` : ''}`);
  }
  return lines.join('\n');
}
