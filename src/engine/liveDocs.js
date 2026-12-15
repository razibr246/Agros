// Pure state, access-control scheduling, live-data sync, and Markdown export helpers
// for the Live /docs Module (YC-Style Pitch Deck + Technical Documentation + Admin Controls).
// Pure JS so it runs in Node tests and browser offline-first via localStorage.

import { TEAM } from '../data/team.js';

export const DOCS_STORAGE_KEY = 'agros_live_docs_v1';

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

export const DEFAULT_PITCH_SECTIONS = [
  {
    id: 'problem',
    title: { en: 'Problem', bn: 'সমস্যা' },
    body: {
      en: 'Bangladeshi smallholders lose up to 25–35% of perishable harvest value to sudden heatwaves, river floods, irregular Aman rain onset, delayed extension triage (1 officer per 2,000–4,000+ farms), and distress spot sales to local middlemen.',
      bn: 'বাংলাদেশের ক্ষুদ্র কৃষকরা হঠাৎ তাপপ্রবাহ, নদী-বন্যা, অনিয়মিত আমন বৃষ্টি, কৃষি অফিসারের সীমিত জনবল এবং ফসল কাটার সাথে সাথে কম দামে ফড়িয়ার কাছে বিক্রির কারণে ২৫–৩৫% পর্যন্ত ফসলের মূল্য হারান।',
    },
  },
  {
    id: 'solution',
    title: { en: 'Solution', bn: 'সমাধান' },
    body: {
      en: 'Agros is an offline-first, bilingual (Bangla & English) Seed-to-Sale National Operating System uniting NASA/Open-Meteo climate telemetry, FAO-56 irrigation balance, Q10 cold-chain shelf-life physics, Upazila Surplus-to-Deficit Exchange, and direct QR-sealed buyer escrow.',
      bn: 'অ্যাগ্রোস একটি অফলাইন-ফার্স্ট ও দ্বিভাষিক (বাংলা ও ইংরেজি) সিড-টু-সেল ন্যাশনাল অপারেটিং সিস্টেম—যা নাসা/ওপেন-মেটিও আবহাওয়া, FAO-56 সেচ হিসাব, Q10 কোল্ড-চেইন শেলফ-লাইফ, উপজেলা উদ্বৃত্ত-ঘাটতি এক্সচেঞ্জ এবং সরাসরি QR-সিল্ড ক্রেতা এস্ক্রোকে একত্রিত করে।',
    },
  },
  {
    id: 'why-now',
    title: { en: 'Why Now', bn: 'কেন এখন' },
    body: {
      en: 'Smartphone penetration in rural Bangladesh, free global Earth-observation APIs (NASA POWER, Sentinel-2, GloFAS), on-device WebGPU/ONNX inference, and instant mobile financial escrow (bKash/Nagad) now make zero-middleman climate-smart farming viable at national scale.',
      bn: 'গ্রামীণ বাংলাদেশে স্মার্টফোন বিস্তার, উন্মুক্ত স্যাটেলাইট ডেটা (NASA POWER, Sentinel-2, GloFAS), অন-ডিভাইস WebGPU/ONNX এআই এবং মোবাইল এস্ক্রো (বিকাশ/নগদ) এখন মধ্যস্বত্বভোগীহীন জলবায়ু-স্মার্ট কৃষিকে জাতীয় পর্যায়ে সম্ভব করেছে।',
    },
  },
  {
    id: 'product-demo',
    title: { en: 'Product Demo', bn: 'প্রোডাক্ট ডেমো' },
    body: {
      en: 'Explore three live role suites: Farmer (#/farmer), Upazila Officer (#/officer/upazila & #/officer/exchange), and Customer/Buyer (#/buyer), plus the built-in 180-Second Judge Demo Runner and 3D Field Twin (#/farmer/field3d).',
      bn: 'তিনটি লাইভ রোল সুইট দেখুন: কৃষক (#/farmer), উপজেলা অফিসার (#/officer/upazila ও #/officer/exchange), এবং ক্রেতা (#/buyer) — সাথে ১৮০-সেকেন্ডের জাজ ডেমো রানার ও ৩ডি ফিল্ড টুইন।',
    },
  },
  {
    id: 'market',
    title: { en: 'Market Opportunity', bn: 'বাজারের সম্ভাবনা' },
    body: {
      en: 'Bangladesh has 16.5M+ farm households across 8 divisions, 64 districts, and 495 upazilas. Reducing post-harvest spoilage by even 10% across perishables and staples unlocks billions of BDT in retained farmer income.',
      bn: 'বাংলাদেশে ৮টি বিভাগ, ৬৪টি জেলা এবং ৪৯৫টি উপজেলায় ১.৬৫ কোটির বেশি কৃষক পরিবার রয়েছে। পচনশীল ও প্রধান ফসলে মাত্র ১০% অপচয় কমাতে পারলেও হাজার কোটি টাকার কৃষক আয় রক্ষা করা সম্ভব।',
    },
  },
  {
    id: 'business-model',
    title: { en: 'Business Model', bn: 'ব্যবসায়িক মডেল' },
    body: {
      en: '1) 2% verified B2B/diaspora escrow transaction fee on direct harvest lots; 2) 2.5% dispatch commission on pooled cold-storage & harvester bookings; 3) Institutional SaaS & climate-resilience underwriting APIs for agri-banks and extension ministries.',
      bn: '১) সরাসরি ফসল বিক্রয় ও এস্ক্রোতে ২% ট্রানজেকশন ফি; ২) পুলড ট্রাক, হিমাগার ও হারভেস্টার বুকিংয়ে ২.৫% কমিশন; ৩) কৃষি ব্যাংক ও সরকারি সংস্থার জন্য প্রাতিষ্ঠানিক SaaS ও ক্লাইমেট-রিস্ক API।',
    },
  },
  {
    id: 'traction',
    title: { en: 'Traction & Field Proof', bn: 'অগ্রগতি ও মাঠ পর্যায়ের প্রমাণ' },
    body: {
      en: 'Presented to Dhamrai Upazila Agriculture Office (received 13 Dec 2026), field-tested with local farmers across Dhaka/Rajshahi/Sylhet/Khulna profiles, and backed by 1,380+ automated Node tests across 63 suites.',
      bn: 'ধামরাই উপজেলা কৃষি অফিসে উপস্থাপিত (১৩ ডিসেম্বর ২০২৬ গৃহীত), স্থানীয় কৃষকদের সাথে পরীক্ষিত এবং ৬৩টি স্যুইটে ১,৩৮০+ স্বয়ংক্রিয় টেস্ট দ্বারা যাচাইকৃত।',
    },
  },
  {
    id: 'competition',
    title: { en: 'Competition', bn: 'প্রতিযোগিতা' },
    body: {
      en: 'Existing agri-apps focus on isolated advisory or isolated marketplace listings. Agros is the only platform coupling Earth-observation + FAO-56 physics + Q10 cold-chain circuit breakers + Upazila Officer exchange + deterministic AI guardrails.',
      bn: 'প্রচলিত কৃষি অ্যাপগুলো শুধু পরামর্শ বা শুধু মার্কেটপ্লেসে সীমাবদ্ধ। অ্যাগ্রোসই একমাত্র প্ল্যাটফর্ম যা স্যাটেলাইট ডেটা, FAO-56, Q10 কোল্ড-চেইন, উপজেলা অফিসার এক্সচেঞ্জ এবং গার্ডরেলযুক্ত এআইকে একসাথে যুক্ত করেছে।',
    },
  },
  {
    id: 'unique-advantage',
    title: { en: 'Unique Advantage', bn: 'অনন্য সুবিধা' },
    body: {
      en: 'Offline-first PWA + on-device ONNX/WebLLM inference, deterministic replyCheck (zero ungrounded pesticide doses), dual-transport MCP servers (agros-mcp & agros-field-ops-mcp), and hybrid Contextual + Neon pgvector RAG.',
      bn: 'অফলাইন-ফার্স্ট PWA ও অন-ডিভাইস ONNX/WebLLM, ডিটারমিনিস্টিক replyCheck (ভুল কীটনাশক ডোজ প্রতিরোধ), ডুয়াল-ট্রান্সপোর্ট MCP সার্ভার এবং কনটেক্সচুয়াল + pgvector RAG।',
    },
  },
  {
    id: 'go-to-market',
    title: { en: 'Go-To-Market', bn: 'গো-টু-মার্কেট' },
    body: {
      en: 'B2G2C rollout via Upazila Agriculture Officers (SAAO/UAO triage + Weekly Briefs) onboarding farmer cooperatives, paired with urban retail/wholesale buyer hubs in Dhaka, Chattogram, and Sylhet.',
      bn: 'উপজেলা কৃষি অফিসারদের (SAAO/UAO ট্রায়াজ ও সাপ্তাহিক ব্রিফ) মাধ্যমে কৃষক সমবায় যুক্ত করা এবং ঢাকা, চট্টগ্রাম ও সিলেটের পাইকারি/খুচরা ক্রেতা হাবগুলোর সাথে সরাসরি সংযোগ।',
    },
  },
  {
    id: 'team',
    title: { en: 'Team', bn: 'টিম' },
    body: {
      en: 'Built by a multidisciplinary Bangladesh engineering, IoT, UX, and agronomy field team working directly with smallholder farmers and upazila extension officers.',
      bn: 'বাংলাদেশের সফটওয়্যার ইঞ্জিনিয়ারিং, আইওটি, ইউএক্স এবং কৃষি মাঠ পর্যায়ের গবেষকদের সমন্বয়ে গঠিত দল—যারা সরাসরি কৃষক ও কৃষি অফিসের সাথে কাজ করছে।',
    },
  },
  {
    id: 'vision',
    title: { en: 'Vision', bn: 'ভিশন' },
    body: {
      en: 'Make every smallholder farm in Bangladesh climate-resilient, financially underwritable, and directly connected to fair national and export markets from seed to sale.',
      bn: 'বাংলাদেশের প্রতিটি ক্ষুদ্র খামারকে জলবায়ু-সহনশীল, আর্থিকভাবে সুরক্ষিত এবং বীজ থেকে বিক্রয় পর্যন্ত ন্যায্য জাতীয় ও রপ্তানি বাজারের সাথে সরাসরি যুক্ত করা।',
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
    teamName: 'Agros Core Builders',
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
    '## Live System Metrics',
    `- Active Upazila: ${liveMetrics.upazila ?? 'Godagari'}`,
    `- Harvest Lots: ${liveMetrics.lotsCount ?? 0}`,
    `- Active Orders: ${liveMetrics.ordersCount ?? 0}`,
    `- Exchange Transfers: ${liveMetrics.transfersCount ?? 0}`,
    `- Community Posts: ${liveMetrics.postsCount ?? 0}`,
    '',
    '## YC-Style Pitch Deck',
  ];
  for (const sec of config.pitchSections || []) {
    lines.push(`### ${sec.title?.en ?? sec.id}`);
    lines.push(sec.body?.en ?? '');
    lines.push('');
  }
  lines.push(`## Team (${config.teamName ?? 'Agros Core Builders'})`);
  for (const m of config.teamMembers || []) {
    lines.push(`- **${m.name}** — ${m.role}${m.email ? ` (${m.email})` : ''}`);
  }
  return lines.join('\n');
}
