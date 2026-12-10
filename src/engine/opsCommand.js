// Pure Incident Command, Autonomy (L0-L3), Kill Switch, 8 Safety Guards, and Scenario Lab engine
// inspired by Cha-Bagan Ops AI, adapted for Agros Climate-Smart Farming & Marketplace Operations.

export const AUTONOMY_LEVELS = [
  { id: 'L0', label: { bn: 'L0 শুধু পর্যবেক্ষণ', en: 'L0 Observe' } },
  { id: 'L1', label: { bn: 'L1 পরামর্শ দিন', en: 'L1 Suggest' } },
  { id: 'L2', label: { bn: 'L2 অনুমোদনে কাজ', en: 'L2 Act with approval' } },
  { id: 'L3', label: { bn: 'L3 গার্ডরেইলে স্বয়ংক্রিয়', en: 'L3 Act within guardrails' } },
];

export const OPS_SCENARIOS = [
  {
    id: 'SCN-A',
    code: 'A',
    severity: 'SEV-1',
    upazila: { bn: 'বাকেরগঞ্জ', en: 'Bakerganj' },
    title: { bn: 'নদীর পানি ও জলোচ্ছ্বাস সতর্কতা', en: 'River Flood Surge Detected (GloFAS p95)' },
    observe: { bn: 'আগামী ৪৮ ঘণ্টায় পাণ্ডব নদীর প্রবাহ ৯৫তম পার্সেন্টাইল অতিক্রম করেছে।', en: 'GloFAS river discharge crossed 95th percentile for the next 48h.' },
    attribute: { bn: 'কারণ: মৌসুমি জোয়ার + উজানের ভারী বৃষ্টি (১৫২ মিমি)।', en: 'Root cause: Tidal surge + upstream heavy rainfall (152 mm).' },
    action: { bn: 'ক্ষতিগ্রস্ত ১৬টি নিচু জমিতে আগাম ফসল কাটা ও উঁচু স্থানে সংরক্ষণের সতর্কতা পাঠানো।', en: 'Draft early-harvest & raised-storage alert for 16 low-lying farms.' },
  },
  {
    id: 'SCN-B',
    code: 'B',
    severity: 'SEV-1',
    upazila: { bn: 'গোদাগাড়ী', en: 'Godagari' },
    title: { bn: 'এপ্রিল তাপপ্রবাহ (৩৯°সে+) পরাগায়ন ঝুঁকি', en: 'April Heatwave (39°C+) Pollination Risk' },
    observe: { bn: 'টানা ৪ দিন সর্বোচ্চ তাপমাত্রা ৩৮.৫°সে ছাড়িয়েছে; বোরো ও টমেটো ফুল ঝরার ঝুঁকি।', en: '4-day forecast Tmax > 38.5°C; Boro & tomato pollination heat stress.' },
    attribute: { bn: 'কারণ: বরেন্দ্র শুষ্ক বায়ুপ্রবাহ + নিম্ন আর্দ্রতা (২৮%)।', en: 'Root cause: Barind dry advection + low RH (28%).' },
    action: { bn: 'সন্ধ্যায় হালকা সেচ ও মালচিং পরামর্শ খসড়া করা।', en: 'Draft evening light-irrigation & mulching advisory.' },
  },
  {
    id: 'SCN-C',
    code: 'C',
    severity: 'SEV-2',
    upazila: { bn: 'গোদাগাড়ী', en: 'Godagari' },
    title: { bn: 'টমেটো অতিরিক্ত সরবরাহ ও দাম পতন ঝুঁকি', en: 'Winter Tomato Glut & Farm-Gate Price Drop' },
    observe: { bn: 'দেওপাড়া হাবে ৭২ ঘণ্টার মধ্যে ৬৫০+ কেজি পচনশীল টমেটো জমেছে।', en: '650+ kg perishable tomato queued at Deopara hub (<72h shelf life).' },
    attribute: { bn: 'কারণ: স্থানীয় বাজারে অতিরিক্ত সরবরাহ ও পরিবহন বিলম্ব।', en: 'Root cause: Local market oversupply + transport bottleneck.' },
    action: { bn: 'ঢাকা ও সিলেটের ক্রেতাদের জন্য ৩-৫ টন পুলড ট্রাক এক্সচেঞ্জ প্রস্তাব।', en: 'Trigger 3-5T pooled truck exchange match to Dhaka/Sylhet buyers.' },
  },
  {
    id: 'SCN-D',
    code: 'D',
    severity: 'SEV-1',
    upazila: { bn: 'গোদাগাড়ী', en: 'Godagari' },
    title: { bn: 'আর্লি ব্লাইট পোকা/ছত্রাক প্রাদুর্ভাব', en: 'Early Blight Outbreak Cluster (Deopara)' },
    observe: { bn: 'একই ইউনিয়নের ৪টি জমি থেকে পাতায় কালো দাগের ছবি ও রিপোর্ট এসেছে।', en: '4 farms in Deopara reported dark leaf spots with Crop Doctor photos.' },
    attribute: { bn: 'কারণ: সকালের ঘন কুয়াশা ও উচ্চ আর্দ্রতা।', en: 'Root cause: Dense morning fog + high leaf wetness.' },
    action: { bn: 'SAAO অনুমোদনের জন্য IPM পরামর্শ ও ৭-দিন PHI সতর্কতা তৈরি।', en: 'Prepare IPM advisory + 7-day PHI notice for SAAO approval.' },
  },
  {
    id: 'SCN-E',
    code: 'E',
    severity: 'SEV-2',
    upazila: { bn: 'ধামরাই', en: 'Dhamrai' },
    title: { bn: 'এসক্রো অর্ডার কনকারেন্সি ও রিট্রাই স্পাইক', en: 'Escrow Order Concurrency & Retry Spike' },
    observe: { bn: 'ভুট্টা লট LOT-DHM-MAZ-06-এ একই সাথে একাধিক ক্রেতার অর্ডার রিকোয়েস্ট।', en: 'Concurrent buyer checkout requests on LOT-DHM-MAZ-06.' },
    attribute: { bn: 'কারণ: ২জি মোবাইল নেটওয়ার্কে ডাবল-ট্যাপ রিট্রাই।', en: 'Root cause: 2G mobile network retry burst.' },
    action: { bn: 'Idempotency-Key ও 409 অপটিমিস্টিক লকিং দিয়ে ডুপ্লিকেট অর্ডার ব্লক।', en: 'Enforce Idempotency-Key & 409 optimistic lock; zero double-spend.' },
  },
];

export function evaluateEightGuards({
  autonomy = 'L2',
  killSwitch = false,
  humanCooldownMin = 0,
  inJurisdiction = true,
  redLineSafe = true,
  groundedData = true,
  idempotent = true,
  auditIntact = true,
} = {}) {
  const guards = [
    { id: 'G1_KILL_SWITCH', label: 'Kill switch off', pass: !killSwitch },
    { id: 'G2_AUTONOMY', label: `Autonomy ${autonomy} permits`, pass: autonomy === 'L2' || autonomy === 'L3' },
    { id: 'G3_HUMAN_COOLDOWN', label: 'No recent human override', pass: humanCooldownMin <= 0 },
    { id: 'G4_JURISDICTION', label: 'Upazila scope verified', pass: Boolean(inJurisdiction) },
    { id: 'G5_RED_LINE', label: 'Red-Line safety pass', pass: Boolean(redLineSafe) },
    { id: 'G6_PROVENANCE', label: 'Grounded SAT/MODEL/RULE', pass: Boolean(groundedData) },
    { id: 'G7_IDEMPOTENCY', label: 'Single effect per action', pass: Boolean(idempotent) },
    { id: 'G8_AUDIT_CHAIN', label: 'SHA-256 audit intact', pass: Boolean(auditIntact) },
  ];
  const blockedBy = guards.filter((g) => !g.pass).map((g) => g.id);
  return {
    allowed: blockedBy.length === 0,
    passedCount: guards.length - blockedBy.length,
    totalCount: guards.length,
    blockedBy,
    guards,
  };
}

export function injectOpsScenario(scenarioId, opts = {}) {
  const scn = OPS_SCENARIOS.find((s) => s.id === scenarioId) || OPS_SCENARIOS[0];
  const guardResult = evaluateEightGuards(opts);
  const status = opts.killSwitch
    ? 'halted'
    : guardResult.allowed && opts.autonomy === 'L3'
      ? 'mitigated'
      : 'needs_human';
  return {
    id: `INC-${Date.now().toString().slice(-4)}`,
    scenarioId: scn.id,
    severity: scn.severity,
    upazila: scn.upazila,
    title: scn.title,
    observe: scn.observe,
    attribute: scn.attribute,
    action: scn.action,
    status,
    guardResult,
    createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
  };
}
