// The kinds of crop medicine the app may name: active ingredients only, each read from the government guide's own page for
// that problem by scripts/build/crop_problems.mjs. Never a brand, a dose or a mixing rate here: strengths differ from bottle to
// bottle, so the amount is the label's and the agriculture officer's. `on`: how the guide spells it.
// BRANDS: a brand counts as its ingredient only where the guide itself says so on some page (the pairs below were read there).
export const ACTIVES = {
  carbendazim: { bn: 'কার্বেন্ডাজিম', en: 'carbendazim', kind: 'fungicide', on: /কা(র)?্?বেন্?ড[াে]?জিম/ },
  mancozeb: { bn: 'ম্যানকোজেব', en: 'mancozeb', kind: 'fungicide', on: /ম(্যা|ে)(ন|ন্)কোজেব/ },
  metalaxyl: { bn: 'মেটালেক্সিল', en: 'metalaxyl', kind: 'fungicide', on: /মেটাল[াে]?(ক্সি|ক্স)ল/ },
  propineb: { bn: 'প্রপিনেব', en: 'propineb', kind: 'fungicide', on: /প্রপিনেব/ },
  propiconazole: { bn: 'প্রোপিকোনাজল', en: 'propiconazole', kind: 'fungicide', on: /প্র(ো)?পিকোনাজল/ },
  hexaconazole: { bn: 'হেক্সাকোনাজল', en: 'hexaconazole', kind: 'fungicide', on: /হেক্সাকোনাজল/ },
  tebuconazole: { bn: 'টেবুকোনাজল', en: 'tebuconazole', kind: 'fungicide', on: /টেবুকোনাজল/ },
  tetraconazole: { bn: 'টেট্রাকোনাজল', en: 'tetraconazole', kind: 'fungicide', on: /টেট্রাকোনাজল/ },
  tricyclazole: { bn: 'ট্রাইসাইক্লাজল', en: 'tricyclazole', kind: 'fungicide', on: /ট্রাইসাইক্লাজল/ },
  iprodione: { bn: 'ইপ্রোডিয়ন', en: 'iprodione', kind: 'fungicide', on: /ইপ্রোডিয়ন/ },
  copper: { bn: 'কপারযুক্ত ছত্রাকনাশক (কপার অক্সিক্লোরাইড বা বোর্দো মিশ্রণ)', en: 'a copper fungicide (copper oxychloride or Bordeaux mixture)', kind: 'fungicide', on: /কপার (অক্সি|হাইড্র)|বোর্দো/ },
  sulphur: { bn: 'সালফার (গন্ধক)', en: 'sulphur', kind: 'fungicide', on: /সালফার (গ্রুপ|জাতীয়|ছত্রাক)|গন্ধক/ },
  cypermethrin: { bn: 'সাইপারমেথ্রিন', en: 'cypermethrin', kind: 'insecticide', on: /সাইপ(া|ার)মেথ্রিন/ },
  lambda_cyhalothrin: { bn: 'ল্যাম্ডা সাইহ্যালোথ্রিন', en: 'lambda-cyhalothrin', kind: 'insecticide', on: /সাইহ(্যা|ে)লোথ্রিন/ },
  deltamethrin: { bn: 'ডেল্টামেথ্রিন', en: 'deltamethrin', kind: 'insecticide', on: /ডেল্টামেথ্রিন/ },
  emamectin: { bn: 'এমামেকটিন বেনজোয়েট', en: 'emamectin benzoate', kind: 'insecticide', on: /এমামেকটিন/ },
  imidacloprid: { bn: 'ইমিডাক্লোপ্রিড', en: 'imidacloprid', kind: 'insecticide', on: /ইমিডাক্লোর?ো?প্রিড/ },
  malathion: { bn: 'ম্যালাথিয়ন', en: 'malathion', kind: 'insecticide', on: /(ম্যা?|মে)লাথিয়ন/ },
  cartap: { bn: 'কারটাপ', en: 'cartap', kind: 'insecticide', on: /কারটাপ গ্রুপ/ },
};
// brands the guide explains with "… গ্রুপের … যেমন"
export const BRANDS = [
  { is: 'carbendazim', on: /ব্যাভিস্টিন|নোইন|এমকোজিম|গোল্ডাজিম/ }, { is: 'mancozeb', on: /ডাইথেন|ইন্ডোফিল/ }, { is: 'propiconazole', on: /টিল্ট/ },
  { is: 'copper', on: /কুপ্রাভিট|সানভিট/ }, { is: 'sulphur', on: /থিওভিট|কুমুলাস/ }, { is: 'metalaxyl', on: /রিডোমিল|মেটারিল/ }, { is: 'hexaconazole', on: /কনটাফ/ }, { is: 'tebuconazole', on: /ফলিকুর/ },
  { is: 'cypermethrin', on: /রিপকর্ড|সিমবুশ|রেলোথ্রিন/ }, { is: 'imidacloprid', on: /এডমেয়ার|এডমায়ার|অ্যাডমায়ার|ইমিটাফ|টিডো/ }, { is: 'malathion', on: /ফাইফানন/ }, { is: 'lambda_cyhalothrin', on: /ক্যারাটে|রিভা /}, { is: 'deltamethrin', on: /ডেসিস/ },
];
// Named by the guide but never shown. Carbofuran: banned in Bangladesh in 2023; chlorpyrifos: listed for elimination by the
// Stockholm Convention in May 2025 (decision SC-12/9). The rest are more poisonous to people than the ones above; the guide is
// older than these decisions, so what is still registered is for the officer to say.
export const NEVER = ['carbofuran', 'chlorpyrifos', 'endosulfan', 'zinc phosphide', 'carbosulfan', 'cadusafos', 'diazinon', 'dimethoate', 'fenitrothion', 'phenthoate', 'carbaryl', 'oxydemeton-methyl', 'fipronil'];
export const CHECKED_MEDICINES = '2026-12-25';

/** What every medicine line says beside the names. The amount is never the app's. */
export const MEDICINE_RULES = [
  { bn: 'কেনার আগে কৃষি অফিসার বা ১৬১২৩-এ রোগটা মিলিয়ে নিন; ভুল রোগে ওষুধে টাকা নষ্ট হয়, ক্ষতিও হয়।', en: 'Before buying, check the problem with your agriculture officer or 16123: the wrong medicine wastes money and does harm.' },
  { bn: 'পরিমাণ বোতল বা প্যাকেটের লেবেল আর অফিসারের কথা মতো দিন, আন্দাজে নয়।', en: 'Use the amount on the label and what the officer says, never a guess.' },
  { bn: 'মুখোশ, দস্তানা ও লম্বা জামা পরুন; বাতাসের উল্টো দিকে বা দুপুরের রোদে ছিটাবেন না।', en: 'Wear a mask, gloves and long sleeves; do not spray against the wind or in midday sun.' },
  { bn: 'লেবেলে লেখা দিন পার হওয়ার আগে ফসল তুলবেন না, খাবেন না, বেচবেন না।', en: 'Do not harvest, eat or sell before the waiting days on the label are over.' },
];
