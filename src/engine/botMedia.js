// Photos and voice in Agros Bot (docs/TELEGRAM_BOT.md): which crop a photo is of, what may be said about it, and what
// is read aloud. Pure. The photo is looked at by api/doctor.js; here its report becomes a short Bangla message that
// names a problem only as a possibility, never gives a spray or a dose, and always sends the farmer to a person.
import { daeControl } from './cropDoctor.js';
import { diseaseCard, KIND_NAMES } from './diseaseCard.js';
import { CROP_PROBLEMS } from '../data/crop_problems.js';
import { CROP_CLASS_NAMES, MODEL_FOR } from './cropModels.js';
import { CLASSES } from './doctorModel.js';
import { NEW_CROP_LIST, isNewCrop } from './newCropNames.js';
import { solutionFor } from './cropSolution.js';
import { cropSeen } from './secondLook.js';
import { TNAU_STEPS } from '../data/knowledge/tnau_steps.js';
import { signsOf } from '../data/knowledge/disease_signs.js';
import { hasDose } from './botAnswer.js';
import { detectRedLines, doseOrSpray } from './replyCheck.js';

export const DAILY_PHOTOS = 6; // per farmer
export const PHOTO_WAIT = 30 * 60e3; // an unanswered question about a photo is forgotten after this
export const MAX_VOICE_S = 60;
export const YES = 'হ্যাঁ, ছবি দেখুন';
export const NO = 'না, থাক';
/** A typed answer to "shall I look?": people write পাঠাও or ok as often as they tap the button. true, false or null. */
export function yesNo(text) {
  const t = String(text ?? '').normalize('NFC').toLowerCase().replace(/[।.,!?]/g, ' ').trim();
  if (t === YES || t.length > 30) return t === YES || null;
  if (/^(না|নাহ|no|nah|na)(\s|$)|থাক|লাগবে না|দরকার নাই|দরকার নেই|পাঠাবেন না|পাঠিও না/.test(t)) return false;
  return /^(হ্যাঁ|হ্যা|হাঁ|হা|হুম|জি|জ্বি|জী|ওকে|আচ্ছা|ঠিক আছে|দেখ|পাঠা|দাও|দেন|দিন|করো|করেন|করুন|yes|yeah|yep|ok|okay|ha|haa|hae|hmm|ji|pathao|pathan|dekho|dekhen|dekhun|dao|koro)/.test(t) ? true : null;
}

const CROPS = [
  ['tomato', 'টমেটো', /টমেটো|tomato/i], ['potato', 'আলু', /আলু|potato/i], ['eggplant', 'বেগুন', /বেগুন|eggplant|brinjal/i], ['chili', 'মরিচ', /মরিচ|chil/i],
  ['mustard', 'সরিষা', /সরিষা|সরিসা|সর্ষে|mustard/i], ['wheat', 'গম', /গম|wheat/i], ['lentil', 'মসুর', /মসুর|lentil/i], ['maize', 'ভুট্টা', /ভুট্টা|maize|corn/i],
  ['jute', 'পাট', /পাট|jute/i], ['mango', 'আম', /(^|\s)আম(ের)?(?=[\s,।]|$)|mango/i], ['banana', 'কলা', /(^|\s)কলা|banana/i], ['mungbean', 'মুগ', /মুগ|mung/i], ['sesame', 'তিল', /তিল|sesame/i],
];
/** Rice is named by its season: the farmer says ধান, the month says which. */
export const riceOf = (month) => (month >= 11 || month <= 5 ? 'boro' : month <= 7 ? 'aus' : 'aman');
export function photoCrop(text, month) {
  const t = String(text ?? '').normalize('NFC');
  if (/আমন|aman/i.test(t)) return 'aman';
  if (/আউশ|aus\b/i.test(t)) return 'aus';
  if (/বোরো|boro/i.test(t)) return 'boro';
  if (/ধান|rice|paddy/i.test(t)) return riceOf(month);
  const main = CROPS.find(([, , re]) => re.test(t))?.[0];
  if (main) return main;
  // the other crops by whole word: চা is not in চারা, and হলুদ is usually the colour of a leaf, so turmeric needs its own phrase
  const q = t.toLowerCase().replace(/[।,.?!:;()"'-]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^হলুদ$|হলুদের|হলুদ (গাছ|ক্ষেত|খেত|চাষ)|turmeric/.test(q)) return 'turmeric';
  return MORE.find(({ id, words }) => id !== 'turmeric' && words.some((w) => new RegExp(`(^| )${w}${ENDING}( |$)`, 'u').test(q)))?.id ?? null;
}
const ENDING = '(র|ের|এর|ে|েও|তে|য়|য়ের|টা|টি|গাছ|গাছের|গাছে|পাতা|পাতার)?'.normalize('NFC');
const ALIAS = { bean: ['শিম', 'বরবটি', 'সিম'], onion: ['পেয়াজ'], sugarcane: ['ইক্ষু', 'কুশার'], cauliflower: ['ফুলকপি', 'বাঁধাকপি', 'কপি'], lemon: ['লেবু', 'কমলা', 'মাল্টা'], okra: ['ভেন্ডি', 'ঢেড়স'], spinach: ['পালং'], malabar: ['পুঁই', 'পুই'], groundnut: ['বাদাম'], ashgourd: ['জালি'], betel: ['পান'] };
const MORE = NEW_CROP_LIST.map((c) => ({ id: c.id, bn: c.name.bn.split(' ও ')[0], words: [c.name.bn, c.name.en.toLowerCase(), ...(ALIAS[c.id] ?? [])].map((w) => w.normalize('NFC')) }));
/** A crop's Bangla name for a farmer. */
export const cropName = (crop) => (['boro', 'aman', 'aus', 'rice'].includes(crop) ? 'ধান' : CROPS.find(([id]) => id === crop)?.[1] ?? MORE.find((c) => c.id === crop)?.bn ?? crop);
const rowsOf = (names) => Array.from({ length: Math.ceil(names.length / 3) }, (_, i) => names.slice(i * 3, i * 3 + 3).map((text) => ({ text })));
export const OTHER_CROPS = 'অন্য ফসল';
export const CROP_KEYS_ROWS = rowsOf(['ধান', ...CROPS.map(([, bn]) => bn), OTHER_CROPS]);
export const MORE_CROP_ROWS = rowsOf(MORE.filter((c) => !CROPS.some(([id]) => id === c.id)).map((c) => c.bn));

const TOMATO_KEYS = { Tomato___Bacterial_spot: 'bacterial_spot', Tomato___Leaf_Mold: 'leaf_mold', Tomato___Septoria_leaf_spot: 'septoria_leaf_spot', Tomato___Target_Spot: 'target_spot',
  'Tomato___Spider_mites Two-spotted_spider_mite': 'spider_mites', Tomato___Tomato_mosaic_virus: 'mosaic_virus', Tomato___healthy: 'healthy' };
/** The bot's key for a class of our photo model. */
export function keyOf(crop, id) {
  const key = crop === 'tomato' ? CLASSES[id]?.key ?? TOMATO_KEYS[id] : CROP_CLASS_NAMES[MODEL_FOR[crop] ?? crop]?.[id]?.key;
  if (key) return key;
  return id === 'bacterial_leaf_blight' && (CROP_PROBLEMS[crop] ?? []).some((p) => p.key === 'bacterial_blight') ? 'bacterial_blight' : id;
}
// fruit troubles outside every leaf model's list. Cause and steps put into Bangla from the two pages opened on 23 Dec 2026:
// University of Maryland Extension (url) and UC IPM (ipm.ucanr.edu/PMG/GARDEN/VEGES/ENVIRON/blossomendrot.html), which says it is
// "not caused by a pathogen; there are no pesticide solutions".
const END_ROT = { key: 'blossom_end_rot', kind: 'disorder', bn: 'ফলের নিচ পচা (ব্লসম এন্ড রট)', en: 'Blossom end rot (fruit bottom dark, sunken, leathery)',
  look: { bn: 'ফলের নিচের দিক কালচে, দেবে যাওয়া, চামড়ার মতো শক্ত; বোঁটার দিক ভালো থাকে', en: '' },
  cause: 'জীবাণু নয়। ফলে ক্যালসিয়ামের ঘাটতি; সেচ কম-বেশি হলে, মাটি বেশি অম্লীয় হলে বা ইউরিয়া বেশি দিলে বাড়ে',
  steps: 'নিয়মিত সমান সেচ দিন, জমি একেবারে শুকাতে বা ডুবে থাকতে দেবেন না; গোড়ায় খড় বিছিয়ে রস ধরে রাখুন; বাড়তি ইউরিয়া দেবেন না; আক্রান্ত ফল তুলে ফেলুন। এতে কীটনাশক কাজ করে না',
  url: 'https://extension.umd.edu/resource/blossom-end-rot-vegetables' };
const EXTRA = { tomato: [END_ROT], chili: [END_ROT], eggplant: [END_ROT] };
/** The problems of a crop: the app's own list, then what its photo model also knows. */
export function problemsOf(crop) {
  const list = [...(CROP_PROBLEMS[crop] ?? []), ...(EXTRA[crop] ?? [])], has = new Set(list.map((p) => p.key));
  const classes = crop === 'tomato' ? Object.entries(CLASSES) : Object.entries(CROP_CLASS_NAMES[MODEL_FOR[crop] ?? crop] ?? {});
  // our model's other classes too, so both AIs choose from one list and a disease outside the short list is not forced into it
  for (const [id, n] of classes) {
    const key = keyOf(crop, id);
    if (/healthy|other|not_/.test(id) || has.has(key)) continue;
    has.add(key); list.push({ key, bn: n.bn, en: n.en });
  }
  return list.slice(0, 20); // api/doctor.js reads at most 20
}


export const doctorRequest = ({ image, crop, context = {} }) => ({ image, crop, lang: 'bn', context, known: problemsOf(crop).map((p) => ({ key: p.key, en: p.en })) });

// Crops where the crop doctor and the second look may name a problem without our own model (it did not answer): with the
// others they were right 3 times in 6 (eggplant), so there all three must agree.
const mayName = (crop) => Boolean(CROP_PROBLEMS[crop]) || crop === 'maize';
const MAYBE_FROM = 0.3; // below this a guess is not worth a farmer's worry
const plain = (t) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s && !hasDose(s) && !doseOrSpray(s) && !/স্প্রে|নাশক|ওষুধ|ঔষধ|বিষ/.test(s) && !detectRedLines({ reply: s, checkPpePhi: false }).blocked ? s.slice(0, 300) : ''; };
const CALL = 'নিশ্চিত হতে আক্রান্ত গাছ নিয়ে উপজেলা কৃষি অফিসে যান, বা কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩। তার আগে কোনো ওষুধ দেবেন না।';
// cutting, uprooting, burying, burning or draining is said only from a checked page, never from an AI's idea alone
const DRASTIC = /তুলে|তুলুন|কেটে|কাটুন|ছেঁটে|ছাঁটাই|উপড়|পুড়|পুঁতে|ধ্বংস|নিষ্কাশ|পানি বের|সরিয়ে/;
const names2 = (list) => { const w = list.filter(Boolean); return w.length > 1 ? `${w.slice(0, -1).join(', ')} ও ${w.at(-1)}` : w[0] ?? ''; };
/** What each agent saw, in the app's own names. A problem is named here only when the answer above already names it
 *  (`shown`: its keys), so an agent's stray guess never becomes one more disease to worry about. */
const byLine = (crop, own, report, review) => (shown) => {
  const said = (key, sure) => (key === 'healthy' ? (sure ? 'রোগের লক্ষণ পায়নি' : 'স্পষ্ট লক্ষণ পায়নি, নিশ্চিত নয়') : shown.includes(key) ? `“${problemsOf(crop).find((p) => p.key === key)?.bn ?? key}”${sure ? '' : ', নিশ্চিত নয়'}` : 'নিশ্চিত হতে পারেনি');
  const f = report?.findings?.[0];
  const rows = [
    own && ['Agros-এর নিজের মডেল', own.otherPlant ? 'গাছটি মেলাতে পারেনি' : said(own.key, own.sure)],
    ['ফসল ডাক্তার', !report ? 'এখনো দেখতে পারেনি' : report.stage1?.passed === false ? 'গাছটি মেলাতে পারেনি' : said((f?.likelihood ?? 0) >= MAYBE_FROM ? f.key : null, (f?.likelihood ?? 0) >= 0.5)],
    ['চক্র এজেন্ট', !review ? 'এখনো দেখতে পারেনি' : said(review.pick, review.clear)],
  ].filter(Boolean);
  return `🤖 কে কী দেখল (AI):\n${rows.map(([who, what]) => `• ${who}: ${what}`).join('\n')}\nএটি রোগ নির্ণয় নয়, প্রথম ধারণা।`;
};

// our problem keys -> the disease card's class, where the names differ
const CARD = { leaf_rust: 'brown_rust', bacterial_blight: 'bacterial_leaf_blight' };
// the problem's own name already says what causes it
const NAMED_CAUSE = [[/ইঁদুর/, 'ইঁদুর'], [/ভাইরাস/, KIND_NAMES.virus.bn], [/ব্যাকটেরিয়া/, KIND_NAMES.bacterium.bn], [/ছত্রাক/, KIND_NAMES.fungus.bn], [/কৃমি/, 'কৃমি'], [/পরগাছা/, 'পরগাছা'], [/^মাকড়/, 'মাকড়']];
// farming steps without a chemical, put into Bangla from the TNAU page of that disease (its URL is in tnau_diseases.json)
const STEPS_BN = { tomato: {
  early_blight: 'রোগী গাছের পড়ে থাকা অংশ জমি থেকে সরিয়ে নষ্ট করুন; পরের বার এই জমিতে অন্য ফসল করুন',
  late_blight: 'জমিতে পানি জমতে দেবেন না; পরের বার এই জমিতে অন্য ফসল করুন',
  leaf_curl: 'চারা ঢাকা বীজতলায় তুলুন, রোগমুক্ত বীজ নিন, জমির চারপাশে ভুট্টা বা জোয়ারের বেড়া দিন, আগাছা সরান',
} };
/** A problem outside our lists that the crop doctor names itself: only its Bangla name is used, as a suspect. */
const offList = (f) => (f.key === 'other' && f.likelihood >= 0.5 && plain(f.name_bn) ? { name: plain(f.name_bn).slice(0, 60), look: '', kind: null, url: null, steps: null } : null);
const causeOf = (c) => (c.kind ? `${c.kind}${c.agent ? ` (${c.agent})` : ''}` : c.agent ? `একটি জীবাণু (${c.agent})` : 'আমাদের যাচাই করা উৎসে নেই, অফিসারকে জিজ্ঞেস করুন');
const TNAU_FROM = 'তামিলনাড়ু কৃষি বিশ্ববিদ্যালয়, ভারত (TNAU)';
/** Name, signs, cause and what to do, each from a kept source: the cause's kind (TNAU page), the weather it likes and
 *  the control page (DAE BAMIS). DAE's control text is mostly sprays with doses, so it is linked, not repeated. */
export function problemCard(crop, key) {
  const p = problemsOf(crop).find((x) => x.key === key);
  if (!p) return null;
  if (p.cause) return { name: p.bn, look: p.look.bn, kind: p.cause, agent: null, weather: null, url: null, page: p.url, steps: p.steps };
  const card = diseaseCard(crop, CARD[key] ?? key), dae = daeControl(crop, key);
  const named = NAMED_CAUSE.find(([re]) => re.test(p.bn))?.[1];
  const id = CARD[key] ?? key, sol = solutionFor(crop, id), signs = signsOf(MODEL_FOR[crop] ?? crop, id)?.signs;
  const kind = named ? { bn: named } : p.kind === 'pest' || card?.kind === 'pest' ? KIND_NAMES.pest : card?.kindName ?? KIND_NAMES[sol?.kind];
  // the government guide's or BARI's spray-free steps first (engine/cropSolution.js), then the TNAU page's
  const now = sol?.now.length ? sol.now : null, steps = sol && (now ?? sol.next).length ? `${now ? '' : 'পরের ফসলের জন্য: '}${(now ?? sol.next).slice(0, 3).map((s) => s.bn).join(' ')}`.replace(/।$/, '') : null;
  const tnau = TNAU_STEPS[MODEL_FOR[crop] ?? crop]?.[id];
  return { name: p.bn, look: p.look?.bn || signs?.bn || '', kind: kind?.bn ?? null, agent: card?.agent ?? null, weather: dae?.weather ?? null, url: dae?.url ?? null,
    steps: steps ?? STEPS_BN[crop]?.[key] ?? (tnau?.now.map((s) => s.bn).join(' ').replace(/।$/, '') || null), from: steps ? `${sol.source.name.bn}, “${sol.source.page}”` : !STEPS_BN[crop]?.[key] && tnau?.now.length ? TNAU_FROM : null, video: sol?.video?.url ?? null,
    list: now?.slice(0, 4).map((s) => s.bn) ?? null, next: now ? sol.next.slice(0, 3).map((s) => s.bn) : [] };
}

/** { text, name }: the message, and the possible problem's name for the office (null when unsure).
 *  `own` is what our own photo model saw (scripts/bot/own_model.mjs), `report` the cloud doctor's; either may be null.
 *  `review` is the third agent's blind vote (api/_secondlook.js), which also says which crop it sees. `cropSure`: the farmer
 *  confirmed the crop, so it is not doubted again. One name needs the
 *  crop doctor and one more agent, and nobody leaning to something else: on the photos used to choose this rule, all three
 *  agreeing was right 55 times in 57, the doctor against our unsure model 10 in 12. Our own model surely seeing a healthy
 *  plant is said first (1 of about 220 sick photos), with what the others saw (scripts/eval/bot_held_eval.mjs --tune). */
export function photoAnswer(report, crop, own = null, review = null, { cropSure = false } = {}) {
  const BY = byLine(crop, own, report, review);
  if (cropSure && own?.otherPlant) own = null;
  // another crop is said only when the second look sees one and our crop check or the crop doctor agrees
  const doubt = !cropSure && review?.crop_ok === false ? cropSeen(review.crop_seen) : null;
  if (doubt && (own?.otherPlant || report?.stage1?.passed === false || report?.is_crop_photo === false)) {
    return doubt.known
      ? { name: null, otherCrop: doubt.id, text: `📷 ছবির গাছটি ${cropName(crop)} নয়, ${doubt.bn} মনে হচ্ছে। তাই এখনই কোনো রোগের নাম বলছি না।\n\nকোনটি ঠিক, নিচে চাপুন। আমি আবার দেখে বলব।` }
      : { name: null, text: `📷 ছবিতে ${doubt.id === 'not_plant' ? 'কোনো গাছ বা ফসল দেখা যাচ্ছে না' : `${cropName(crop)} গাছ দেখা যাচ্ছে না`}। আক্রান্ত পাতা, ফল বা কাণ্ডের কাছ থেকে ছবি তুলে আবার পাঠান।` };
  }
  const cropNote = doubt?.known ? `⚠️ চক্র এজেন্টের চোখে গাছটি ${doubt.bn}-এর মতো। ফসলের নাম ঠিক দিয়েছেন কি না দেখে নিন।` : '';
  if (own?.otherPlant && !report) return { name: null, text: `📷 ছবির গাছটি আপনার বলা ফসলের সঙ্গে মিলছে না, তাই কোনো রোগের নাম বলছি না। ঠিক ফসলের নাম লিখে ছবিটি আবার পাঠান।\n\n${CALL}` };
  const mine = own?.sure && !own.otherPlant && !own.healthy ? own.key : null;
  const alone = !report; // the cloud doctor did not answer: our model's sure finding is shown, never as a certain name
  if (alone && (mine || own?.healthy)) {
    report = { abstained: true, findings: [{ key: own.healthy ? 'healthy' : mine, likelihood: own.prob }] };
  }
  // the crop doctor did not recognise the plant, but another agent did and clearly saw a problem: suspects, never one name
  const clearSick = review?.clear && !['healthy', 'other', null].includes(review.pick) ? review.pick : null;
  const noDoctor = !alone && report.stage1?.passed === false && !own?.otherPlant && Boolean(mine || clearSick);
  if (noDoctor) {
    report = { abstained: true, findings: [...new Set([clearSick, mine])].filter(Boolean).map((key) => ({ key, likelihood: MAYBE_FROM })) };
  }
  const steps = (report?.actions_now ?? []).map(plain).filter((x) => x && !DRASTIC.test(x)).slice(0, 3).map((s) => `• ${s}`).join('\n');
  if (!report || report.is_crop_photo === false || report.image_quality === 'unusable') {
    return { name: null, text: `📷 ছবিটি থেকে কিছু বোঝা গেল না।\n\n${plain(report?.retake_tip) || 'দিনের আলোয়, আক্রান্ত পাতার কাছ থেকে, স্থির হাতে আবার ছবি তুলুন।'}` };
  }
  if (report.stage1?.passed === false && !cropSure) return { name: null, text: `📷 ছবির গাছটি আপনার বলা ফসলের সঙ্গে মিলছে না, তাই কোনো রোগের নাম বলছি না। ঠিক ফসলের নাম লিখে ছবিটি আবার পাঠান।\n\n${CALL}` };
  const first = report.findings?.[0];
  const vote = review?.clear && review.pick !== 'other' && !doubt ? review.pick : null;
  // our model knows leaves: on a fruit problem it was never taught, its guess is not a vote against
  const taught = !EXTRA[crop]?.some((p) => p.key === first?.key);
  const against = [taught && mine, vote].some((k) => k && k !== first?.key);
  const votes = alone || noDoctor || against || (first?.likelihood ?? 0) < MAYBE_FROM ? 0 : 1 + Boolean(mine && taught) + Boolean(vote);
  const leans = taught && own?.key && !own.otherPlant && own.key !== first?.key; // our model's first guess, sure or not
  const top = votes > 1 && first.key !== 'healthy' && problemsOf(crop).some((p) => p.key === first.key) && !leans && !doubt && !isNewCrop(crop) && (mayName(crop) || (vote && own?.key && !own.otherPlant)) ? first : null;
  const c = top ? problemCard(crop, top.key) : null;
  const seen = c ? plain(top.evidence) : '';
  const todo = steps && !c?.steps && `✅ এখন যা করতে পারেন (ফসল ডাক্তার AI-এর ধারণা, সরকারি সূত্রে নেই):\n${steps}`; // the checked steps are enough when there are any
  // a checked page with one step only: the crop doctor's own gentle care goes after it, named as an AI's idea
  const care = (c?.list?.length ?? 9) < 2 ? (report.actions_now ?? []).map(plain).filter((x) => x && !DRASTIC.test(x)).slice(0, 2) : [];
  const twin = c && (report.findings ?? []).filter((f) => f.key !== top.key).map((f) => problemCard(crop, f.key)).find(Boolean); // the only wrong name in the test was a lookalike
  if (!c) {
    const seenBy = (report.findings ?? []).filter((f) => (f.likelihood ?? 0) >= MAYBE_FROM);
    // our model's own finding goes first, then what the cloud doctor saw
    const seen2 = vote && vote !== 'healthy' ? [{ key: vote }, ...seenBy.filter((f) => f.key !== vote && f.key !== 'healthy')] : seenBy;
    // one agent clearly seeing a problem is enough not to call the plant healthy
    const two = vote && vote === first?.key && vote !== 'healthy'; // the doctor and the second look agree: that one goes first
    const list = two ? [first, ...(mine && taught ? [{ key: mine }] : []), ...seenBy.filter((f) => f.key !== vote && f.key !== mine && f.key !== 'healthy')] : mine && taught ? [{ key: mine }, ...seen2.filter((f) => f.key !== mine && f.key !== 'healthy')] : seen2;
    const split = first?.key === 'healthy' && list[0]?.key !== 'healthy' && !alone;
    if (list[0]?.key === 'healthy') return { name: null, healthy: true, text: ['📷 ছবির অংশে স্পষ্ট কোনো রোগ বা পোকার লক্ষণ দেখা যাচ্ছে না।', 'এতে পুরো জমি ভালো আছে, তা বোঝায় না। পাতার নিচের দিক আর আরও কয়েকটি গাছ দেখুন। দাগ বা পোকা পেলে কাছ থেকে তার ছবি পাঠান।', BY([])].join('\n\n') };
    // not sure enough for one name: at most two suspects, each with the signs to compare on the plant
    const kept = list.map((f) => [f.key, problemCard(crop, f.key) ?? offList(f)]).filter(([, m]) => m).slice(0, 2), maybe = kept.map(([, m]) => m);
    const calm = own?.healthy && own.sure && !own.otherPlant && maybe.length > 0; // our model surely sees a healthy plant, another agent does not
    const names = maybe.map((m) => `• ${m.name}${m.look ? `: ${m.look}` : ''}\n  কারণ: ${causeOf(m)}${m.steps ? `\n  সমাধান, ওষুধ ছাড়া: ${m.steps}${m.from ? ` (সূত্র: ${m.from})` : ''}` : ''}${m.url ? `\n  সমাধানের সরকারি পাতা (রোগ নিশ্চিত হলে): ${m.url}` : ''}`).join('\n');
    return {
      name: null, maybe: maybe.map((m) => m.name), ...(calm ? { healthy: true } : {}),
      text: [calm ? `📷 Agros-এর নিজের মডেল গাছটিকে সুস্থ মনে করছে। তবে অন্য এজেন্ট “${maybe[0].name}”-এর কিছুটা মিল দেখেছে, তাই একবার মিলিয়ে নিন:\n${names}` : maybe.length ? `📷 ছবির সঙ্গে সবচেয়ে বেশি মিলছে “${maybe[0].name}”।${maybe[1] ? ` “${maybe[1].name}”-ও হতে পারে।` : ''} ছবি দেখে পুরো নিশ্চিত হওয়া গেল না, তাই গাছের সঙ্গে মিলিয়ে দেখুন:\n${names}${split ? '\n\nফসল ডাক্তার স্পষ্ট লক্ষণ পায়নি, তাই নিশ্চিত নয়।' : ''}` : '📷 সমস্যাটি কী, ছবি দেখে নিশ্চিত হওয়া গেল না। তাই আন্দাজে কোনো রোগের নাম বলছি না।', cropNote, !maybe.some((m) => m.steps) && todo, CALL, BY(kept.map(([k]) => k).filter((k) => k !== 'other'))].filter(Boolean).join('\n\n'),
    };
  }
  const text = [
    `📷 এটি “${c.name}” হতে পারে।${votes > 1 ? `\n✔️ ${names2([mine && taught && 'Agros-এর নিজের মডেল', 'ফসল ডাক্তার', vote && 'চক্র এজেন্ট'])} আলাদাভাবে দেখে একই কথা বলেছে।` : ''}${seen ? `\nছবিতে যা দেখা যাচ্ছে: ${seen}` : ''}`,
    c.look && `🔎 মিলিয়ে দেখুন, এর লক্ষণ: ${c.look}`,
    cropNote,
    twin && `⚠️ দেখতে কাছাকাছি আরেকটি রোগ: “${twin.name}”${twin.look ? ` (${twin.look})` : ''}। এটাও মিলিয়ে নিন।`,
    `🦠 কারণ: ${causeOf(c)}।${c.weather ? `\nযে আবহাওয়ায় বাড়ে (কৃষি সম্প্রসারণ অধিদপ্তর): ${c.weather}` : ''}`,
    c.steps && `🌱 সমাধান, ওষুধ ছাড়া:${c.list ? `\n${c.list.map((x) => `• ${x}`).join('\n')}` : ` ${c.steps}`}${c.next?.length ? `\n\n🔁 পরের ফসলে যেন না হয়:\n${c.next.map((x) => `• ${x}`).join('\n')}` : ''}${c.from || c.page ? `\nসূত্র: ${c.from ?? c.page}` : ''}${c.video ? `\n🎬 ভিডিও: ${c.video}` : ''}`,
    care.length > 0 && `✅ সঙ্গে এগুলোও করতে পারেন (ফসল ডাক্তার AI-এর ধারণা, সরকারি সূত্রে নেই):\n${care.map((x) => `• ${x}`).join('\n')}`,
    todo,
    c.url && `💊 দমনের সরকারি পরামর্শ, ওষুধ ও মাত্রাসহ: ${c.url}\nঅফিসার রোগ নিশ্চিত করলে তবেই ওষুধ দেবেন।`,
    CALL, BY([top.key, ...(twin ? [(report.findings ?? []).find((f) => f.key !== top.key && problemCard(crop, f.key)).key] : [])]),
  ].filter(Boolean).join('\n\n');
  return { name: c.name, text };
}

/** What is read aloud: the answer without signs and the AI footnote, which is spoken in short. */
export const speakable = (text) => `${String(text ?? '').split('🤖')[0].replace(/[\p{Extended_Pictographic}\uFE0F•“”*_#]/gu, '').replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 700)} এটি অ্যাগ্রোসের এআই-এর উত্তর, ভুল হতে পারে।`;
