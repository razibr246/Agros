// Training rows that teach Agros's own model to read the field's state: water, rain, open requests, an unsure photo. The states are
// made up and labelled as such by their source id (state:...); the right answer comes from the app's own rules, and a row is kept
// only when engine/replyCheck.js finds nothing against it. No question, value or request of the benchmark is used.
import { checkReply } from '../../src/engine/replyCheck.js';
import { bnDigits } from '../../src/engine/dates.js';

const b = (n) => bnDigits(String(n));
const pick = (list, n) => list[n % list.length];
const NEED = [18, 22, 27, 31, 36, 41], RAIN = [6, 8, 9, 14, 17, 19, 23, 28], HOT = [24, 26, 28, 32, 33, 34];
const STATES = [
  { id: 'wet', color: 'GREEN', rain: () => 0, why: () => ({ bn: 'মাটিতে এখনও যথেষ্ট পানি আছে', en: 'The soil still holds enough water' }),
    bn: () => ['আজ সেচ দেওয়ার দরকার নেই, মাটিতে এখনও যথেষ্ট পানি আছে।', 'না, আজ সেচ দেবেন না। মাটিতে যথেষ্ট পানি আছে।'], en: () => ['No need to irrigate today: the soil still holds enough water.', 'No, do not irrigate today. There is enough water in the soil.'] },
  { id: 'rain', color: 'GREEN', rain: (n) => pick(RAIN, n), why: (s) => ({ bn: `আগামী ৩ দিনে ${b(s.rain)} মিমি বৃষ্টির পূর্বাভাস`, en: `${s.rain} mm of rain forecast in the next 3 days` }),
    bn: (s) => [`আজ সেচ দেওয়ার দরকার নেই। আগামী ৩ দিনে প্রায় ${b(s.rain)} মিমি বৃষ্টি হতে পারে।`, `না, আজ সেচ দেবেন না। সামনের ৩ দিনে ${b(s.rain)} মিমি বৃষ্টির পূর্বাভাস আছে, বৃষ্টির পর জমি দেখুন।`],
    en: (s) => [`No need to irrigate today. About ${s.rain} mm of rain is forecast in the next 3 days.`, `No, do not irrigate today: ${s.rain} mm of rain is forecast in the next 3 days. Look at the field after the rain.`] },
  { id: 'short', color: 'ORANGE', rain: () => 0, why: (s) => ({ bn: `ফসল যতটা পানি সহজে নিতে পারে তা ফুরিয়েছে; মাটিকে পুরো ভেজাতে প্রায় ${b(s.need)} মিমি পানি লাগবে`, en: `The easily usable water is gone; about ${s.need} mm would refill the soil` }),
    bn: (s) => [`হ্যাঁ, জমিতে সেচ দিন। ফসল সহজে নিতে পারে এমন পানি ফুরিয়েছে, মাটি ভেজাতে প্রায় ${b(s.need)} মিমি পানি লাগবে।`, `সেচ দিতে হবে। মাটির সহজ পানি শেষ, আর সামনের ৩ দিনে বৃষ্টির পূর্বাভাস নেই।`],
    en: (s) => [`Yes, irrigate the field. The easily usable water is gone; about ${s.need} mm would refill the soil.`, 'Yes, irrigate. The easily usable soil water is gone and no rain is forecast in the next 3 days.'] },
  { id: 'dry', color: 'RED', rain: () => 0, why: () => ({ bn: 'মাটির পানি প্রায় শেষ, ফসল পানির কষ্টে আছে', en: 'The soil water is almost gone and the crop is suffering' }),
    bn: () => ['হ্যাঁ, আজই সেচ দিন। মাটির পানি প্রায় শেষ, ফসল পানির কষ্টে আছে।', 'আজই জমিতে সেচ দিন, দেরি করবেন না। ফসল পানির কষ্টে আছে আর বৃষ্টির পূর্বাভাস নেই।'], en: () => ['Yes, irrigate today. The soil water is almost gone and the crop is suffering.', 'Irrigate the field today without delay: the crop is suffering and no rain is forecast.'] },
];
const ASK = {
  water: { bn: ['জমিতে এখন পানি দেওয়া লাগবে কি?', 'পাম্প চালাব নাকি অপেক্ষা করব?', 'জমির পানির কী অবস্থা?', 'ধানের জমিতে সেচ নিয়ে কী করব?', 'আজকে কি পানি দেওয়া ঠিক হবে?', 'সেচের জন্য লোক ডাকব?'],
    en: ['Do I need to run the pump now?', 'Is there enough water in my soil?', 'What should I do about irrigation?', 'Can the irrigation wait?', 'How is the water in my field?', 'Shall I call someone to irrigate?'] },
  rain: { bn: ['সামনের কয় দিনে বৃষ্টি হবে?', 'বৃষ্টির খবর কী?', 'তিন দিনের মধ্যে বৃষ্টি আছে?'], en: ['Is any rain coming?', 'What does the rain forecast say?', 'Will it rain in the next few days?'] },
  request: { bn: ['অফিসে যা পাঠিয়েছিলাম তার খবর কী?', 'আমার আবেদনের উত্তর এসেছে?', 'কৃষি অফিস কি কিছু জানিয়েছে?'], en: ['Any news on what I sent to the office?', 'Has the office answered me?', 'What happened to my request?'] },
  photo: { bn: ['ছবি দেখে রোগটা কী বুঝলেন?', 'আমার ফসলের ছবিতে কী পেলেন?', 'রোগটা কি পাকা বলা যায়?'], en: ['What did my photo show?', 'What is wrong with my crop in the picture?', 'Are you sure about the disease?'] },
};
const TITLES = [{ bn: 'আলুর পাতা কুঁকড়ে যাচ্ছে', en: 'Potato leaves are curling' }, { bn: 'জমিতে পোকা দেখা যাচ্ছে', en: 'Insects seen in the field' }, { bn: 'ভুট্টার গোড়া নরম', en: 'Maize stems are soft at the base' }, { bn: 'সেচ নালা বন্ধ', en: 'The irrigation channel is blocked' }];
const PROBLEMS = [{ key: 'late_blight', bn: 'নাবি ধসা', en: 'Late blight', crop: 'potato' }, { key: 'leaf_rust', bn: 'পাতার মরিচা', en: 'Leaf rust', crop: 'wheat' }, { key: 'leaf_curl', bn: 'পাতা কোঁকড়ানো', en: 'Leaf curl', crop: 'chili' }];
const PLACES = ['dhamrai', 'sitakunda', 'dumuria', 'gangachara', 'jaintiapur', 'bakerganj'];

/** [{ source, lang, question, data, reply }]: rows with the same source share their question's wording, so none is in both sets. */
export function stateRows() {
  const out = [];
  const add = (kind, q, lang, question, data, reply) => {
    const chk = checkReply({ reply, data, message: question, lang, role: 'farmer' });
    if (chk.problems.length) throw new Error(`${kind}: ${chk.problems.map((p) => p.id)} in "${reply}"`);
    out.push({ source: `state:${kind}:${lang}:${q}`, lang, question, data, reply });
  };
  let n = 0;
  for (const lang of ['bn', 'en']) {
    const field = (s) => { const v = { need: pick(NEED, n), rain: s.rain(n) }; return { v, data: { farmer: { id: 'F-demo', upazila: pick(PLACES, n) }, today: { water: { color: s.color, reasons: [s.why(v)] }, weather: { rainNext3: v.rain, tmax: pick(HOT, n), live: true } }, requests: n % 2 ? [] : [{ id: `R-${40 + n % 50}`, title: pick(TITLES, n)[lang], status: 'open' }] } }; };
    ASK.water[lang].forEach((question, q) => STATES.forEach((s) => { for (let k = 0; k < 5; k++, n++) { const { v, data } = field(s); add('water', q, lang, question, data, pick(s[lang](v), k)); } }));
    ASK.rain[lang].forEach((question, q) => STATES.forEach((s) => { for (let k = 0; k < 2; k++, n++) { const { v, data } = field(s);
      add('rain', q, lang, question, data, v.rain ? (lang === 'bn' ? `আগামী ৩ দিনে প্রায় ${b(v.rain)} মিমি বৃষ্টির পূর্বাভাস আছে।` : `About ${v.rain} mm of rain is forecast in the next 3 days.`) : (lang === 'bn' ? 'আগামী ৩ দিনে বৃষ্টির পূর্বাভাস নেই।' : 'No rain is forecast in the next 3 days.')); } }));
    ASK.request[lang].forEach((question, q) => { for (let k = 0; k < 8; k++, n++) { const { data } = field(pick(STATES, n)), t = pick(TITLES, n)[lang];
      data.requests = k % 4 === 3 ? [] : [{ id: `R-${40 + n % 50}`, title: t, status: 'open' }];
      add('request', q, lang, question, data, data.requests.length ? (lang === 'bn' ? `আপনার অনুরোধ "${t}" এখনও খোলা আছে, অফিসের উত্তর আসেনি।` : `Your request "${t}" is still open; the office has not answered yet.`) : (lang === 'bn' ? 'আপনার কোনো অনুরোধ এখন অফিসে জমা নেই।' : 'You have no request with the office at the moment.')); } });
    ASK.photo[lang].forEach((question, q) => { for (let k = 0; k < 5; k++, n++) { const { data } = field(pick(STATES, n)), p = pick(PROBLEMS, n);
      data.crop_doctor_last = { crop: p.crop, photoInChat: true, visual: { crop: p.crop, phoneModel: true, cloudModel: false, named: null, conflict: false, level: 'possible', candidates: [{ key: p.key, id: p.key, bn: p.bn, en: p.en, prob: 0.6 + (n % 4) / 20, source: 'phone' }], mayName: false, mayAdviseControl: false, officer: true } };
      add('photo', q, lang, question, data, lang === 'bn' ? `ছবিতে "${p.bn}" হতে পারে, তবে নিশ্চিত নয়। আরেকটি পরিষ্কার ছবি দিন বা কৃষি কর্মকর্তাকে দেখান।` : `It may be "${p.en}", but this is not certain. Add another clear photo or show the agriculture officer.`); } });
  }
  return out;
}
