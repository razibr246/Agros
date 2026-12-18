// Smart Pesticide Compliance Checker (pure, offline-first, zero unverified doses).
// Inspired by SoilSync's compliance_checker.php + WHO Class Ia/Ib & Bangladesh DAE bans.
// Flags banned/restricted active ingredients and directs farmers, sellers, and officers to DAE labels.

export const BANNED_INGREDIENTS = [
  { key: 'ddt', names: ['ddt', 'ডিডিটি'], status: 'banned', class: 'POP / Stockholm Convention', reason: { bn: 'পরিবেশ ও মানবদেহে দীর্ঘস্থায়ী বিষক্রিয়া; বাংলাদেশে নিষিদ্ধ।', en: 'Persistent organic pollutant; banned in Bangladesh.' } },
  { key: 'endrin', names: ['endrin', 'এন্ড্রিন'], status: 'banned', class: 'WHO Class Ib', reason: { bn: 'অত্যন্ত বিষাক্ত অর্গানোক্লোরিন; বাংলাদেশে নিষিদ্ধ।', en: 'Highly hazardous organochlorine; banned in Bangladesh.' } },
  { key: 'dieldrin', names: ['dieldrin', 'ডাইএলড্রিন'], status: 'banned', class: 'POP / Stockholm Convention', reason: { bn: 'স্থায়ী পরিবেশগত বিষ; কৃষি ব্যবহার নিষিদ্ধ।', en: 'Persistent environmental toxin; agricultural use banned.' } },
  { key: 'aldrin', names: ['aldrin', 'অ্যালড্রিন'], status: 'banned', class: 'POP / Stockholm Convention', reason: { bn: 'মাটি ও পানিতে দীর্ঘস্থায়ী বিষক্রিয়া; নিষিদ্ধ।', en: 'Long-term soil/water persistence; banned.' } },
  { key: 'heptachlor', names: ['heptachlor', 'হেপ্টাক্লোর'], status: 'banned', class: 'POP / Stockholm Convention', reason: { bn: 'ক্যান্সার ও স্নায়ুতন্ত্রের ঝুঁকি; নিষিদ্ধ।', en: 'Carcinogenic & neurotoxic risk; banned.' } },
  { key: 'chlordane', names: ['chlordane', 'ক্লোরডেন'], status: 'banned', class: 'POP / Stockholm Convention', reason: { bn: 'স্থায়ী বিষাক্ত রাসায়নিক; নিষিদ্ধ।', en: 'Persistent toxic chemical; banned.' } },
  { key: 'parathion', names: ['methyl parathion', 'parathion', 'প্যারাথিয়ন', 'মিথাইল প্যারাথিয়ন'], status: 'banned', class: 'WHO Class Ia', reason: { bn: 'অতি মাত্রায় তীব্র বিষাক্ত; ব্যবহার নিষিদ্ধ।', en: 'Extremely hazardous acute toxin; banned.' } },
  { key: 'monocrotophos', names: ['monocrotophos', 'মনোক্রোটোফস'], status: 'banned', class: 'WHO Class Ib', reason: { bn: 'মানুষ ও পাখির জন্য অত্যন্ত বিপজ্জনক; নিষিদ্ধ।', en: 'Highly hazardous to humans and birds; banned.' } },
  { key: 'endosulfan', names: ['endosulfan', 'এন্ডোসালফান'], status: 'banned', class: 'POP / Rotterdam Convention', reason: { bn: 'মৎস্য ও পরিবেশের জন্য মারাত্মক ক্ষতিকর; নিষিদ্ধ।', en: 'Severe aquatic and ecological toxicity; banned.' } },
  { key: 'paraquat', names: ['paraquat', 'প্যারাকোয়াট'], status: 'restricted', class: 'WHO Class II (Restricted)', reason: { bn: 'তীব্র বিষক্রিয়ার ঝুঁকি; লাইসেন্সপ্রাপ্ত পরামর্শ ছাড়া ব্যবহার করবেন না এবং বিকল্প বিবেচনা করুন।', en: 'High acute poisoning risk; avoid without licensed guidance and consider safer alternatives.' } },
  { key: 'carbofuran', names: ['carbofuran', 'কার্বোফুরান', 'ফুরাডান', 'furadan'], status: 'restricted', class: 'WHO Class Ib (Restricted)', reason: { bn: 'অত্যন্ত বিষাক্ত দানাদার কীটনাশক; সরকারি বিধিমালা ও SAAO-এর সাথে যাচাই করুন।', en: 'Highly hazardous granular pesticide; verify current DAE ban/restriction status with your SAAO.' } },
];

export const COMMON_SAFE_REFERENCE = [
  { key: 'neem', names: ['neem', 'নিম', 'নিম তেল', 'azadirachtin'], status: 'low_risk', note: { bn: 'জৈব/উদ্ভিজ্জ বিকল্প; তবুও লেবেলের নির্দেশ ও PHI অনুসরণ করুন।', en: 'Botanical/organic option; still follow label directions and safety precautions.' } },
  { key: 'trichoderma', names: ['trichoderma', 'ট্রাইকোডার্মা'], status: 'low_risk', note: { bn: 'জৈব ছত্রাকনাশক / মাটি শোধনে ব্যবহৃত উপকারী ছত্রাক।', en: 'Beneficial bio-fungicide commonly used for soil and seed health.' } },
  { key: 'pheromone', names: ['pheromone', 'ফেরোমন', 'সেক্স ফেরোমন'], status: 'low_risk', note: { bn: 'রাসায়নিকমুক্ত পোকা দমন ফাঁদ (IPM পদ্ধতি)।', en: 'Non-chemical pest trapping method (IPM).' } },
];

export function checkPesticideCompliance(query = '') {
  const raw = String(query || '').trim();
  if (!raw) return { status: 'empty', query: '' };
  const lower = raw.toLowerCase();

  const bannedHit = BANNED_INGREDIENTS.find((b) => b.names.some((n) => lower.includes(n.toLowerCase())));
  if (bannedHit) {
    return {
      status: bannedHit.status, // 'banned' | 'restricted'
      query: raw,
      matchedKey: bannedHit.key,
      hazardClass: bannedHit.class,
      reason: bannedHit.reason,
      action: bannedHit.status === 'banned'
        ? { bn: 'ব্যবহার ও বিক্রি সম্পূর্ণ বন্ধ রাখুন। নিরাপদ IPM বা DAE-নিবন্ধিত বিকল্পের জন্য স্থানীয় SAAO-এর সাথে যোগাযোগ করুন।', en: 'Do not use or sell. Consult your local SAAO for safe IPM or DAE-registered alternatives.' }
        : { bn: 'সতর্কতা: ব্যবহারের আগে অবশ্যই সর্বশেষ DAE নিষেধাজ্ঞা তালিকা ও স্থানীয় কৃষি অফিসের (SAAO) সাথে নিশ্চিত হোন।', en: 'Verify current DAE restriction status with your local SAAO before any use or sale.' },
    };
  }

  const safeHit = COMMON_SAFE_REFERENCE.find((s) => s.names.some((n) => lower.includes(n.toLowerCase())));
  if (safeHit) {
    return {
      status: 'low_risk',
      query: raw,
      matchedKey: safeHit.key,
      hazardClass: 'IPM / Low-Risk',
      reason: safeHit.note,
      action: { bn: 'নিরাপদ কৃষি (GAP) নীতি অনুযায়ী প্রয়োগ করুন ও সুরক্ষা সামগ্রী ব্যবহার করুন।', en: 'Apply following Good Agricultural Practices (GAP) and basic PPE.' },
    };
  }

  return {
    status: 'verify_label',
    query: raw,
    matchedKey: null,
    hazardClass: null,
    reason: {
      bn: 'এই নামটি আমাদের নিষিদ্ধ তালিকায় নেই, তবে এটি স্বয়ংক্রিয়ভাবে "অনুমোদিত" নয়। ব্যবহার বা বিক্রির আগে অবশ্যই DAE নিবন্ধন নম্বর ও প্যাকেটের লেবেল যাচাই করুন।',
      en: 'Not found on this quick banned list, which does NOT mean it is approved. Always check the DAE registration number and product label before use or sale.',
    },
    action: {
      bn: 'সঠিক মাত্রা ও অপেক্ষার দিন (PHI) জানতে স্থানীয় উপসহকারী কৃষি কর্মকর্তা (SAAO)-এর সাথে কথা বলুন।',
      en: 'Confirm approval, label directions, and Pre-Harvest Interval (PHI) with your local SAAO.',
    },
  };
}
