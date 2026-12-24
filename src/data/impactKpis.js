// The numbers Agros will be judged by, fixed before the pilot so they cannot be chosen afterwards. `state`:
//   measured  a script or a file in the repo produces it today
//   pilot     needs a season with real farmers; nothing is claimed until then
// `stop` is the result that would make the team change the product or the price. No KPI carries a made-up value.
export const IMPACT_KPIS = [
  { id: 'understood', state: 'pilot', name: { bn: 'কৃষক কি পরামর্শ বুঝেছেন', en: 'The farmer understood the advice' }, how: { bn: '/testkit-এর তিনটি প্রশ্ন: কী করতে বলা হলো, কেন, আগে কী দেখবেন', en: 'Three questions in /testkit: what was advised, why, what to check first' }, stop: { bn: '৩টির মধ্যে ২টিও না পারলে লেখা বদলাবে', en: 'Under 2 of 3 right: rewrite the advice' } },
  { id: 'acted', state: 'pilot', name: { bn: 'পরামর্শ মেনে কাজ হয়েছে কি না', en: 'Advice acted on' }, how: { bn: '"কাজটা করেছি" চাপ (/farmer/impact), কৃষকের নিজের জানানো', en: '"I did this" taps in /farmer/impact, farmer-reported' }, stop: { bn: 'আবহাওয়ার সতর্কতায় কেউ সাড়া না দিলে মাধ্যম বদলাবে', en: 'No response to weather warnings: change the channel' } },
  { id: 'officer_time', state: 'pilot', name: { bn: 'সপ্তাহে অফিসারের কত সময় বাঁচে', en: 'Officer minutes saved a week' }, how: { bn: 'একই ইউনিয়নে আগে ও পরে তালিকা তৈরির সময়', en: 'Time to list the farms at risk in one union, before and after' }, stop: { bn: 'সময় না বাঁচলে অফিসের কাছে টাকা চাওয়া হবে না', en: 'No time saved: no fee is asked of the office' } },
  { id: 'water', state: 'pilot', name: { bn: 'বোরোতে সেচ কত কমে', en: 'Waterings saved on Boro' }, how: { bn: 'পাম্পের ঘণ্টা, AWD জমি ও পাশের সাধারণ জমি', en: 'Pump hours on AWD plots beside ordinary plots' }, stop: { bn: 'ফলন কমলে পরামর্শ বন্ধ', en: 'Any yield loss: stop the advice' } },
  { id: 'answers', state: 'measured', name: { bn: 'AI উত্তর যাচাইয়ে টেকে কি না', en: 'AI answers that pass the number check' }, how: { bn: 'npm run evidence -- --live', en: 'npm run evidence -- --live' }, stop: { bn: 'ভুল সংখ্যা থাকলে উত্তর যায় না', en: 'A wrong figure is never sent' } },
  { id: 'cost', state: 'measured', name: { bn: 'প্রতি উত্তরের খরচ', en: 'Cost of one answer' }, how: { bn: 'সেবাদাতার জানানো টোকেন × প্রকাশিত দাম', en: 'Tokens the provider reported × its published price' }, stop: { bn: 'মৌসুমে খরচ ফি-র বেশি হলে মডেল বদলাবে', en: 'Season cost above the fee: change the model' } },
];

// What travels to another country as it is, and what must be done again there. Plain facts about this code base.
export const PORTABILITY = [
  { id: 'data', ready: true, name: { bn: 'আবহাওয়া, উপগ্রহ, নদী, মাটি', en: 'Weather, satellite, river, soil' }, note: { bn: 'NASA POWER, Sentinel, GloFAS, SoilGrids সারা পৃথিবীর জন্য', en: 'NASA POWER, Sentinel, GloFAS and SoilGrids cover the world' } },
  { id: 'engine', ready: true, name: { bn: 'হিসাবের ইঞ্জিন', en: 'The calculation engine' }, note: { bn: 'FAO-56 পানি, ICBM মাটির কার্বন, IPCC মিথেন: আন্তর্জাতিক পদ্ধতি', en: 'FAO-56 water, ICBM soil carbon, IPCC methane: international methods' } },
  { id: 'safety', ready: true, name: { bn: 'নিরাপত্তা যাচাই', en: 'The safety checks' }, note: { bn: 'সংখ্যা মেলানো, অফিসারের অনুমোদন, W3C সই: দেশ বদলালেও একই', en: 'Number check, officer approval, W3C signatures: the same anywhere' } },
  { id: 'language', ready: false, name: { bn: 'ভাষা', en: 'Language' }, note: { bn: 'সব লেখা দুই কলামে আছে; নতুন ভাষা মানে নতুন কলাম আর একজন স্থানীয় পাঠক', en: 'All text sits in two columns; a new language is a third column and a local reader' } },
  { id: 'rules', ready: false, name: { bn: 'ফসলের নিয়ম', en: 'Crop rules' }, note: { bn: 'BRRI, BARI, DAE-র নিয়ম শুধু বাংলাদেশের; স্থানীয় কৃষিবিদকে যাচাই করতে হবে', en: 'BRRI, BARI and DAE rules are Bangladesh’s; a local agronomist must check them' } },
  { id: 'support', ready: false, name: { bn: 'সরকারি সহায়তা, বাজারদর', en: 'Government support, prices' }, note: { bn: 'প্রতি দেশে নতুন উৎস খুঁজতে হবে', en: 'New official sources are needed in each country' } },
];

// Adoption in gates: the next step starts only when the one before has passed.
export const ROLLOUT = [
  { id: 'union', name: { bn: '১ ইউনিয়ন, ১ রবি মৌসুম', en: '1 union, 1 Rabi season' }, gate: { bn: 'ধামরাই অফিসের সই করা সম্মতিপত্র (এখনো খসড়া)', en: 'A letter signed by the Dhamrai office (still a draft)' } },
  { id: 'upazila', name: { bn: '১ উপজেলা', en: '1 upazila' }, gate: { bn: 'অফিসারের সময় বাঁচা মাপা হয়েছে; ফি নিয়ে কথা শুরু', en: 'Officer time saved is measured; only then a fee is discussed' } },
  { id: 'divisions', name: { bn: '৭ উপজেলা, ৭ বিভাগ', en: '7 upazilas, 7 divisions' }, gate: { bn: 'আবহাওয়া ও মাটির তথ্য আগেই তৈরি; সার্ভারের অ্যাকাউন্ট চালু', en: 'Weather and soil data are already built; server accounts switched on' } },
  { id: 'nation', name: { bn: '৪৯৫ উপজেলা', en: '495 upazilas' }, gate: { bn: 'DAE বা কোনো কর্মসূচির চুক্তি', en: 'A DAE or programme contract' } },
];
