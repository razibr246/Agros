// Agros Bot on Telegram: a daily farm report, warnings when a new risk appears, and replies to the farmer.
//
//   node --env-file=.env.local scripts/bot/telegram_bot.mjs            run (long polling; one copy at a time)
//   node --env-file=.env.local scripts/bot/telegram_bot.mjs --print RAZIB   print one farmer's report, send nothing
//
// TELEGRAM_BOT_TOKEN comes from .env.local. Farmers' phone numbers and chat ids live only in .agros-bot/ (git-ignored):
//   farmers.json  [{ farmerId, parcelId, phone, name, office?, phoneOnly? }]   who may subscribe; office: true also gets office notices;
//                 phoneOnly: 'YYYY-MM-DD', the day a farmer with no Telegram agreed that their field is watched and the office told
//   state.json    subscriptions, what was sent and when, problems the farmers wrote
// A farmer subscribes by sharing their own Telegram contact; the number must be in farmers.json. "বন্ধ" stops it.
// Reports and warnings are fixed words from src/engine/farmReport.js. A question goes to the Chakra agent (api/agent.js,
// run here with the keys in .env.local) and its answer is sent only if src/engine/botAnswer.js lets it. Guide: docs/TELEGRAM_BOT.md
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { farmReport, hazardsFor, readMessage, phoneKey, isQuiet } from '../../src/engine/farmReport.js';
import { eventText, problemText, runFaults, watchStep, digest } from '../../src/engine/officeNotice.js';
import { isQuestion, isTrouble, agentRequest, answerText, DAILY_QUESTIONS } from '../../src/engine/botAnswer.js';
import { troublesOf, step, overdue, newestOpen, answerCase, caseText, officeText, caseWord, SEEN_KINDS } from '../../src/engine/watchman.js';
import { correctiveSearch, mayRead } from '../../src/engine/chakraLLM.js';
import { yesNo, problemsOf, photoCrop, photoAnswer, doctorRequest, speakable, cropName, CROP_KEYS_ROWS, MORE_CROP_ROWS, OTHER_CROPS, DAILY_PHOTOS, PHOTO_WAIT, MAX_VOICE_S, YES, NO } from '../../src/engine/botMedia.js';
import askAgent from '../../api/agent.js';
import askDoctor from '../../api/doctor.js';
import hearVoice from '../../api/transcribe.js';
import speak from '../../api/tts.js';
import { fetchLiveWeather } from '../../src/engine/water.js';
import { fetchForecast } from '../../src/engine/forecast.js';
import { fetchRiverForecast } from '../../src/engine/riverFlood.js';
import { readPasses } from '../../src/engine/sentinel.js';
import { UPAZILAS } from '../../src/data/upazilas.js';
import { todayDhaka, parseISO, addDays, iso } from '../../src/engine/dates.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const json = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const HOUR = 36e5;
export const FIRST_AFTER = 2 * HOUR; // the first report comes this long after the farmer subscribes
export const REPORT_HOUR = 8; // then every day at 08:00 in Dhaka
const CHECK_EVERY = 3 * HOUR;
const RETRY_AFTER = HOUR / 6;
const N8N_SILENT = HOUR / 6; // with no call from n8n for this long, the bot sends by its own timer
const PORT = 5690;

export const dhakaHour = (now) => new Date(now + 6 * HOUR).getUTCHours();
/** The next 08:00 in Dhaka that is at least 12 hours away, so a first report in the evening is not followed at once. */
export function nextDaily(now, gap = 12 * HOUR) {
  const midnight = Math.floor((now + 6 * HOUR) / (24 * HOUR)) * 24 * HOUR - 6 * HOUR;
  let t = midnight + REPORT_HOUR * HOUR;
  while (t <= now + gap - 1) t += 24 * HOUR;
  return t;
}

/** What is due now: a farmer's daily report, or a look for new risks between reports (never in the quiet hours). */
export function dueJobs(state, now, office = null) {
  const inbox = office && state.subs[office]?.on && (state.outbox ?? []).some((n) => n.urgent || !isQuiet(dhakaHour(now)));
  return [...(inbox ? [{ farmerId: office, kind: 'office' }] : []), ...Object.entries(state.subs).filter(([, s]) => s.on).flatMap(([farmerId, s]) => {
    if (now >= s.next) return [{ farmerId, kind: 'report' }];
    if (s.lastReport && now - Math.max(s.checked ?? 0, s.lastReport) >= CHECK_EVERY && !isQuiet(dhakaHour(now))) return [{ farmerId, kind: 'warnings' }];
    return [];
  })];
}

/** Keeps a notice for the office chat until it is sent; the newest 50 are kept while nobody from the office has joined. */
export function toOffice(state, text, { urgent = false, now = Date.now(), photo = null } = {}) {
  if (text) state.outbox = [...(state.outbox ?? []), { at: now, text, urgent, ...(photo ? { photo } : {}) }].slice(-50);
}

// Sign-up codes (api/_otp.js): the site's link opens this chat with "/start otp_<l|s><id>". l: the app on this computer;
// s: the live site. The person shares their own contact, and the server gives a code only for the number they typed there.
const OTP_START = /^\/start otp_([ls])([\w-]{22})$/;
const OTP_WAIT = 5 * 60e3;
const SITE = 'https://agroscongress.vercel.app';
export async function otpFor({ where, id, phone }, { env = process.env, fetchFn = fetch } = {}) {
  const base = where === 'l' ? env.AGROS_LOCAL_URL || 'http://localhost:5173' : env.SITE_URL || SITE;
  const r = await fetchFn(`${base.replace(/\/+$/, '')}/api/accounts`, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-agros-n8n-secret': env.AGROS_N8N_BOT_SECRET ?? '' }, body: JSON.stringify({ op: 'otp_telegram', id, phone }), signal: AbortSignal.timeout(15e3) });
  if (!r.ok) throw new Error(`otp: ${r.status}`);
  const j = await r.json();
  if (j.ok && /^\d{6}$/.test(j.code)) return TXT.otpCode(j.code);
  return j.why === 'phone' ? TXT.otpPhone : TXT.otpOld;
}

const TXT = {
  otpAsk: 'আপনি অ্যাগ্রোসে মোবাইল নম্বর নিশ্চিত করতে এসেছেন।\n\nনিচের বোতাম চেপে নিজের নম্বর দিন। মিললে এখানেই ৬ অঙ্কের কোড পাবেন।\n\nআপনি নিজে অ্যাগ্রোসে নম্বর না লিখে থাকলে কিছু করবেন না।',
  otpCode: (c) => `আপনার অ্যাগ্রোস কোড: ${c}\n\n৫ মিনিট চলবে। অ্যাগ্রোসের পাতায় ফিরে কোডটি লিখুন। কোডটি কাউকে বলবেন না, অ্যাগ্রোসের কেউ এটি চাইবে না।`,
  otpPhone: 'এই টেলিগ্রামের নম্বর আর অ্যাগ্রোসে লেখা নম্বর এক নয়, তাই কোড দেওয়া গেল না। অ্যাগ্রোসে এই টেলিগ্রামের নম্বরটি লিখুন, বা অফিসে গিয়ে নিশ্চিত করুন।',
  otpOld: 'এই লিংকের সময় শেষ। অ্যাগ্রোসের পাতায় ফিরে আবার “টেলিগ্রামে কোড নিন” চাপুন।',
  otpFail: 'এখন কোড আনা গেল না। একটু পরে অ্যাগ্রোসের পাতা থেকে আবার চেষ্টা করুন।',
  ask: 'আসসালামু আলাইকুম। আমি অ্যাগ্রোস বট। প্রতিদিন আপনার জমির রিপোর্ট আর ঝুঁকির সতর্কতা পাঠাই।\n\nশুরু করতে নিচের বোতাম চেপে আপনার নম্বর দিন। এর মানে আপনি এই মেসেজ পেতে রাজি। জমিতে সমস্যার চিহ্ন দেখলে আপনাকে জানাব, আর অ্যাগ্রোসের অফিসকেও জানাব, যাতে তারা সাহায্য করতে পারে। যেকোনো সময় "বন্ধ" লিখলে সব থেমে যাবে।\n\nপ্রশ্ন লিখে বা কণ্ঠে করতে পারেন, ফসলের ছবিও পাঠাতে পারেন। উত্তর দেয় Agros-এর চক্র এজেন্ট (AI)। প্রশ্ন বা কণ্ঠ তখন বাইরের AI সেবাতেও যায়, আপনার নাম বা নম্বর যায় না।',
  button: '📱 আমার নম্বর দিন',
  own: 'অন্যের নয়, বোতাম চেপে নিজের নম্বর দিন।',
  unknown: 'এই নম্বরটি অ্যাগ্রোসের কৃষক তালিকায় নেই। যিনি আপনাকে এই বট দিয়েছেন, তাঁকে নম্বরটি যোগ করতে বলুন।',
  on: (n) => `✅ ${n}, আপনি যুক্ত হয়েছেন।\n\nপ্রথম রিপোর্ট আসবে ২ ঘণ্টা পরে, তারপর প্রতিদিন সকাল ৮টায়। নতুন ঝুঁকি দেখা দিলে তার আগেই জানাব।\n\nএখনই দেখতে লিখুন: রিপোর্ট`,
  back: '✅ আবার চালু হলো। প্রতিদিন সকাল ৮টায় রিপোর্ট পাবেন।',
  off: 'রিপোর্ট ও সতর্কতা পাঠানো বন্ধ করা হলো। আপনি নিজে ছবি বা প্রশ্ন পাঠালে তার উত্তর পাবেন। আবার চালু করতে লিখুন: চালু',
  help: 'যা লিখতে পারেন:\n• যেকোনো প্রশ্ন, লিখে বা কণ্ঠে, যেমন: কাল কি সেচ দেব? (উত্তর দেয় চক্র এজেন্ট)\n• ফসলের ছবি: কী সমস্যা হতে পারে, Agros-এর নিজের মডেল ও ফসল ডাক্তার দেখে বলবে\n• করেছি / সাহায্য চাই: সমস্যার খবরের উত্তর\n• রিপোর্ট: এখনকার জমির অবস্থা\n• ফসল সরিষা ১৫-১১-২০২৬: ফসল ও লাগানোর তারিখ (সরিষা, বোরো, গম, মসুর, টমেটো)\n• বন্ধ / চালু: মেসেজ থামানো বা আবার শুরু\n\nজরুরি পরামর্শে ফোন করুন কৃষি কল সেন্টারে: ১৬১২৩',
  cropOk: '✅ ফসলের তথ্য রাখা হলো। পরের রিপোর্ট থেকে এটা ধরে হিসাব হবে।',
  cropBad: 'বুঝতে পারিনি। এভাবে লিখুন: ফসল সরিষা ১৫-১১-২০২৬\n(সরিষা, বোরো, গম, মসুর বা টমেটো; তারিখ হবে দিন-মাস-বছর)',
  problemSent: 'আপনার কথা অ্যাগ্রোসের দলের কাছে পাঠাচ্ছি। এটি সরকারি কৃষি অফিসে যায় না। কী রোগ জানতে আক্রান্ত অংশের ছবি পাঠান। ওষুধের নাম বা মাত্রা আমি বলি না।\n\nজরুরি হলে অপেক্ষা না করে কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩, বা উপজেলা কৃষি অফিসে যান। আক্রান্ত পাতা বা গাছ সঙ্গে নিন।',
  problem: 'আপনার কথা লিখে রাখলাম। কী রোগ জানতে আক্রান্ত পাতা বা ফলের ছবি পাঠান। ওষুধের নাম বা মাত্রা আমি বলি না, আর এই মেসেজ কৃষি অফিসে যায় না।\n\nসমস্যার জন্য কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩, বা উপজেলা কৃষি অফিসে যান। আক্রান্ত পাতা বা গাছ সঙ্গে নিন।\n\nজমির অবস্থা দেখতে লিখুন: রিপোর্ট',
  thinking: 'আপনার জমির আজকের তথ্য দেখে উত্তর তৈরি করছি, একটু অপেক্ষা করুন…',
  noAnswer: 'এর নিশ্চিত উত্তর দিতে পারছি না, তাই আন্দাজে কিছু বলছি না। কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩।\n\nজমির অবস্থা দেখতে লিখুন: রিপোর্ট',
  enough: 'আজকের মতো প্রশ্নের সীমা শেষ। জরুরি হলে কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩।',
  textOnly: 'আমি লেখা, কণ্ঠ আর ছবি বুঝি। সাহায্যের জন্য লিখুন: সাহায্য',
  photoAsk: 'ছবিটি দেখবে Agros-এর নিজের মডেল, ফসল ডাক্তার ও চক্র এজেন্ট। মিলিয়ে দেখতে ছবিটি বাইরের একটি AI সেবাতেও যাবে, আপনার নাম বা নম্বর যাবে না। অ্যাগ্রোসের দলও ছবিটি দেখতে পারবে। দেখব?',
  photoCrop: 'ছবিটি কোন ফসলের?',
  photoNo: 'ঠিক আছে, ছবিটি কোথাও পাঠাইনি।',
  photoWait: 'Agros-এর নিজের মডেল ছবিটি দেখছে, ফসল ডাক্তার ও চক্র এজেন্ট মিলিয়ে নিচ্ছে। এক মিনিটের মতো লাগতে পারে…',
  photoFail: 'ছবিটি এখন দেখা গেল না। একটু পরে আবার পাঠান। জরুরি হলে ফোন করুন: ১৬১২৩।',
  photoLater: 'ফসল ডাক্তার এখন ব্যস্ত, তাই ছবিটি এখনো দেখা যায়নি। আবার পাঠাতে হবে না: আমি নিজেই একটু পরপর চেষ্টা করে আপনাকে জানাব। জরুরি হলে ফোন করুন: ১৬১২৩।',
  photoBad: 'এই ফাইলটি ছবি হিসেবে খোলা গেল না। টেলিগ্রামে “File” নয়, “Photo” বেছে ছবিটি আবার পাঠান।',
  photoBig: 'ফাইলটি খুব বড়। টেলিগ্রামে “File” নয়, “Photo” বেছে ছবিটি আবার পাঠান।',
  photoMore: '⏳ ফসল ডাক্তার এখন ব্যস্ত, তাই এটি শুধু প্রথম দেখা। আমি আবার চেষ্টা করছি। ফসল ডাক্তার দেখলে নিজেই জানাব, ছবি আবার পাঠাতে হবে না।',
  photoNever: 'আপনার আগের ছবিটি ফসল ডাক্তার শেষ পর্যন্ত দেখতে পারেনি। তাই আগের উত্তরটি শুধু Agros-এর নিজের মডেলের ধারণা। ওষুধ দেওয়ার আগে উপজেলা কৃষি অফিসে আক্রান্ত গাছ দেখান, বা ফোন করুন: ১৬১২৩।',
  photoAgain: '🔁 আপনার আগের ছবিটি এবার ফসল ডাক্তারও দেখেছে। আগের উত্তরের বদলে এটি ধরুন:',
  photoEnough: 'আজকের মতো ছবি দেখার সীমা শেষ। জরুরি হলে ফোন করুন: ১৬১২৩।',
  voiceLong: 'এক মিনিটের মধ্যে বলুন, তাহলে বুঝতে পারব।',
  voiceFail: 'কথাটি পরিষ্কার শুনতে পাইনি। আবার বলুন, বা লিখে পাঠান।',
  shareAsk: 'জমিতে সমস্যা দেখলে আপনাকে যেমন জানাই, অ্যাগ্রোসের অফিসকেও কি নিজে থেকে জানাব? তাহলে আপনি না পারলে তারা ফোন করে সাহায্য করতে পারবে। আপনার নাম, জমির নাম আর সমস্যাটা যাবে।',
  shareYes: '✅ ঠিক আছে। সমস্যা দেখলে আপনাকে আর অফিসকে, দুই জায়গাতেই জানাব।',
  shareNo: 'ঠিক আছে, অফিসকে নিজে থেকে কিছু জানাব না। শুধু আপনাকে জানাব।',
  caseDone: '✅ শুনে ভালো লাগল। লিখে রাখলাম যে কাজটি করেছেন।',
  caseHelp: 'আপনার কথা অ্যাগ্রোসের অফিসে পাঠালাম, তারা আপনাকে ফোন করতে পারবে। জরুরি হলে অপেক্ষা না করে ফোন করুন: ১৬১২৩।',
  caseHelpNo: 'জরুরি হলে কৃষি কল সেন্টারে ফোন করুন: ১৬১২৩, বা উপজেলা কৃষি অফিসে যান।',
  caseOld: 'এই খবরটির কাজ আগেই শেষ হয়েছে।',
  caseLate: (c) => `“${c.name.bn}” নিয়ে আপনার উত্তর পাইনি, তাই অ্যাগ্রোসের অফিসকে জানালাম। তারা আপনাকে ফোন করতে পারে। কাজটা হয়ে গেলে “করেছি” লিখুন।`,
  wait: 'রিপোর্ট তৈরি হচ্ছে, একটু অপেক্ষা করুন…',
};
const SHARE = { keyboard: [[{ text: TXT.button, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };
const SHARE_YES = 'হ্যাঁ, অফিসকেও জানাও', SHARE_NO = 'না, শুধু আমাকে';
const caseKeys = (id) => ({ inline_keyboard: [[{ text: '✅ করেছি', callback_data: `done:${id}` }, { text: '🙋 সাহায্য চাই', callback_data: `help:${id}` }]] });
const LOOK_TRIES = 5, LOOK_AGAIN = 5 * 60e3; // 5, 10, 15, 20 and 25 minutes apart: about 75 minutes in all
const MAX_FILE = 20e6; // Telegram gives a bot no larger file
const MENU = { keyboard: [[{ text: 'রিপোর্ট' }, { text: 'সাহায্য' }], [{ text: 'বন্ধ' }]], resize_keyboard: true };

// the third agent (api/_secondlook.js): it is not told what the others said, and it says which crop it sees. Two crops are
// not on its list, so its view of the crop is not used for them.
async function thirdLook(image, crop) {
  const { secondLook, CROPS } = await import('../../api/_secondlook.js');
  const v = await secondLook({ image, crop, known: problemsOf(crop).map(({ key, en }) => ({ key, en })) });
  return v && { ...v, crop_ok: CROPS.includes(crop) || ['boro', 'aman', 'aus'].includes(crop) ? v.crop_ok : null };
}

/** Keeps a photo the AI could not look at for another try. False when the tries are used up. */
export function keepLook(state, look, now) {
  const tries = (look.tries ?? 0) + 1;
  if (tries > LOOK_TRIES) return false;
  state.looks = [...(state.looks ?? []), { farmerId: look.farmerId, photo: look.photo, crop: look.crop, ...(look.cropSure ? { cropSure: true } : {}), ...(look.partial ? { partial: true } : {}), tries, next: now + tries * LOOK_AGAIN }].slice(-200);
  return true;
}
/** Takes the photos whose next try is due out of `state`. "বন্ধ" clears a farmer's waiting photos. */
export function takeLooks(state, now) {
  const on = (state.looks ?? []).filter((l) => state.subs[l.farmerId]); // "বন্ধ" already cleared the farmer's own
  state.looks = on.filter((l) => l.next > now);
  return on.filter((l) => l.next <= now);
}

/** "Done" or "help" for one case, by button or in words. `about(farmerId)` → { name, field, place } for the office. */
export function caseAnswer({ id, caseId, how }, { state, now, about, office }) {
  const sub = state.subs[id], c = caseId ? state.cases?.[id]?.[caseId] : newestOpen(state.cases?.[id]);
  if (!c || c.state !== 'open') return caseId ? TXT.caseOld : null;
  const known = c.shared; // was the office told about it?
  state.cases[id] = answerCase(state.cases[id], c.id, how, now);
  if (how === 'help') state.cases[id][c.id].shared = Boolean(office);
  if (office && (how === 'help' || (known && sub?.officeOk))) toOffice(state, officeText({ ...about(id), c, why: how }), { urgent: how === 'help', now });
  return how === 'done' ? TXT.caseDone : office ? TXT.caseHelp : TXT.caseHelpNo; // asking for help is itself the word to pass it on
}

/** Opens and closes one field's cases; returns the new ones. caseTold() or caseUntold() says what became of each message. */
export function watchField(state, id, troubles, { now, checked }) {
  const { book, fresh } = step(state.cases?.[id], troubles, { now, checked });
  state.cases = { ...state.cases, [id]: book };
  return fresh;
}
/** Farmers watched for the office alone. Once someone has used the bot, their own "বন্ধ" or "না" there counts, never the older note. */
export const phoneOnlyOf = (farmers, state) => farmers.filter((f) => f.phoneOnly && !state.subs[f.farmerId]);
/** The farmer has the message (or has no Telegram: phoneOnly), so the office is told too, when the farmer agreed to that. */
export function caseTold(state, id, c, { now, about, office, phoneOnly = false }) {
  const sub = state.subs[id], share = Boolean(office && (sub ? sub.on && sub.officeOk : phoneOnly));
  state.cases[id][c.id] = { ...state.cases[id][c.id], shared: share, ...(phoneOnly ? { late: true } : {}) }; // phoneOnly: nobody's answer is waited for
  if (share) toOffice(state, officeText({ ...about(id), c, why: phoneOnly ? 'nophone' : 'fresh' }), { urgent: c.severity === 'high', now });
}
/** The message did not go out: the case is forgotten, so it is tried again and nobody is told the farmer kept silent. */
export function caseUntold(state, id, c) { delete state.cases[id][c.id]; }

/** Cases not answered in time: the office is told, once each, and the farmer hears that it was. Never at night or after "বন্ধ". */
export function lateCases(state, { now, about, office }) {
  if (!office || isQuiet(dhakaHour(now))) return [];
  return Object.entries(state.subs).filter(([, s]) => s.on && s.officeOk).flatMap(([id, s]) => overdue(state.cases?.[id], now).map((c) => {
    state.cases[id] = answerCase(state.cases[id], c.id, 'late', now);
    toOffice(state, officeText({ ...about(id), c, why: 'late' }), { urgent: true, now });
    return { chatId: s.chatId, farmerId: id, text: TXT.caseLate(c) };
  }));
}

const UNSENT_FOR = 12 * HOUR; // an answer older than this no longer helps
/** Keeps a message the internet did not carry; the loop sends it when the line is back. */
export function keepUnsent(state, message, now) {
  state.unsent = [...(state.unsent ?? []), { ...message, at: now }].slice(-100);
}
/** The kept messages still worth sending, oldest first. The old ones are dropped. */
export function unsentNow(state, now) {
  state.unsent = (state.unsent ?? []).filter((m) => now - m.at < UNSENT_FOR);
  return [...state.unsent];
}
/** Runs `fn` again after a network fault, a busy server or a rate limit; any other error is thrown at once. */
export async function again(fn, { waits = [2e3, 6e3, 15e3], sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      const passing = !e.status || e.status === 429 || e.status >= 500;
      if (!passing || i >= waits.length) throw e;
      await sleep(Math.min(60e3, Math.max(waits[i], (e.retryAfter ?? 0) * 1000)));
    }
  }
}

/** What one incoming message does. Changes `state`, returns the replies to send; `report: true` asks for a report. */
export function handle(msg, { state, farmers, now, today, about = (id) => ({ name: farmers.find((x) => x.farmerId === id)?.name ?? '', field: 'নিজের জমি', place: '' }) }) {
  const chatId = msg?.chat?.id;
  if (!chatId || msg.chat.type !== 'private') return []; // never in groups: a report is one farmer's own
  const say = (text, reply_markup) => [{ chatId, text, ...(reply_markup ? { reply_markup } : {}) }];
  const id = Object.keys(state.subs).find((k) => state.subs[k].chatId === chatId);
  const sub = id ? state.subs[id] : null;

  const code = OTP_START.exec(msg.text?.trim() ?? '');
  if (code) {
    const waiting = Object.entries(state.otp ?? {}).filter(([, o]) => now - o.at < OTP_WAIT);
    state.otp = { ...Object.fromEntries(waiting), [chatId]: { where: code[1], id: code[2], at: now } };
    return say(TXT.otpAsk, SHARE);
  }
  if (msg.contact) {
    if (msg.contact.user_id !== msg.from?.id) return say(TXT.own, SHARE);
    const o = state.otp?.[chatId];
    if (o) { // a sign-up code was asked for: this contact is for that, and does not subscribe anyone
      delete state.otp[chatId];
      return now - o.at < OTP_WAIT ? [{ chatId, otp: { where: o.where, id: o.id, phone: msg.contact.phone_number }, back: sub ? MENU : { remove_keyboard: true } }] : say(TXT.otpOld);
    }
    const key = phoneKey(msg.contact.phone_number);
    const f = key && farmers.find((x) => phoneKey(x.phone) === key);
    if (!f) return say(TXT.unknown);
    if (sub && id !== f.farmerId) delete state.subs[id];
    state.subs[f.farmerId] = { ...(state.subs[f.farmerId] ?? { sent: {} }), chatId, on: true, officeOk: true, since: now, next: now + FIRST_AFTER };
    return say(TXT.on(f.name), MENU);
  }
  if (!sub) return say(TXT.ask, SHARE);
  const month = Number(iso(today).slice(5, 7)), day = iso(today);
  if (msg.voice) {
    return msg.voice.duration > MAX_VOICE_S ? say(TXT.voiceLong) : [{ chatId, voice: msg.voice.file_id, from: msg.from }];
  }
  // a photo waits for two things: the farmer's yes (once) and the crop's name (caption, told crop, or a tap)
  const look = () => {
    const p = sub.photo;
    if (!sub.photoOk) return say(TXT.photoAsk, { keyboard: [[{ text: YES }], [{ text: NO }]], resize_keyboard: true });
    if (!p.crop) return say(TXT.photoCrop, { keyboard: CROP_KEYS_ROWS, resize_keyboard: true });
    sub.photo = null;
    const n = sub.looks?.day === day ? sub.looks.n : 0;
    if (n >= DAILY_PHOTOS) return say(TXT.photoEnough, MENU);
    sub.looks = { day, n: n + 1 };
    return [...say(TXT.photoWait), { chatId, photo: p.id, crop: p.crop, cropSure: Boolean(p.sure), farmerId: id }];
  };
  if (msg.photo?.length) {
    const best = msg.photo.filter((x) => (x.file_size ?? 0) < 2e6).at(-1) ?? msg.photo[0];
    sub.photo = { id: best.file_id, at: now, crop: photoCrop(msg.caption, month) ?? sub.told?.crop ?? null };
    return look();
  }
  if (msg.document && /^image\//.test(msg.document.mime_type ?? '')) { // a photo sent as a file
    if (!/^image\/(jpe?g|png|webp)$/.test(msg.document.mime_type)) return say(TXT.photoBad); // an iPhone's HEIC cannot be opened here
    if ((msg.document.file_size ?? 0) > MAX_FILE) return say(TXT.photoBig);
    sub.photo = { id: msg.document.file_id, at: now, crop: photoCrop(msg.caption, month) ?? sub.told?.crop ?? null };
    return look();
  }
  if (!msg.text) return say(TXT.textOnly);
  if ([SHARE_YES, SHARE_NO].includes(msg.text.trim())) { sub.officeOk = msg.text.trim() === SHARE_YES; return say(sub.officeOk ? TXT.shareYes : TXT.shareNo, MENU); }
  const word = !sub.photo && caseWord(msg.text);
  if (word) { const t = caseAnswer({ id, how: word }, { state, now, about, office: farmers.find((x) => x.office)?.farmerId }); if (t) return say(t, MENU); }

  const m = readMessage(msg.text, today);
  if (sub.photo && now - sub.photo.at > PHOTO_WAIT) sub.photo = null;
  if (sub.photo && msg.text.trim() === OTHER_CROPS) return say(TXT.photoCrop, { keyboard: MORE_CROP_ROWS, resize_keyboard: true });
  if (sub.photo && m.kind === 'problem') {
    const crop = msg.text.length < 25 ? photoCrop(msg.text, month) : null;
    if (crop) { sub.photo.sure = cropName(crop) === (sub.photo.doubted && cropName(sub.photo.doubted)); sub.photo.crop = crop; } // the farmer says it again: believed
    if (!sub.photoOk) {
      const yes = yesNo(msg.text);
      if (yes === false) { sub.photo = null; return say(TXT.photoNo, MENU); }
      if (yes) { sub.photoOk = true; return look(); }
    }
    if (crop || (msg.text.length < 25 && !isQuestion(msg.text))) return look(); // asks again for what is still missing
  }
  switch (m.kind) {
    case 'stop': sub.on = false; if (state.cases) delete state.cases[id]; sub.photo = null; state.looks = (state.looks ?? []).filter((l) => l.farmerId !== id); return say(TXT.off, { keyboard: [[{ text: 'চালু' }]], resize_keyboard: true });
    case 'start':
      if (sub.on) return say(TXT.help, MENU);
      sub.on = true; sub.next = nextDaily(now, 1); // switched on again at night: the very next morning, as the message says
      return say(TXT.back, MENU);
    case 'report':
      if (now - (sub.asked ?? 0) < 60e3) return []; // one report a minute is plenty; each reads the satellite
      sub.asked = now;
      return [...say(TXT.wait), { chatId, report: id }];
    case 'crop':
      if (!m.ok) return say(TXT.cropBad);
      sub.told = { crop: m.crop, planted: m.planted };
      return say(TXT.cropOk, MENU);
    case 'problem':
      if (isQuestion(m.text)) {
        const day = iso(today), n = sub.asks?.day === day ? sub.asks.n : 0;
        if (n >= DAILY_QUESTIONS) return say(TXT.enough, MENU);
        sub.asks = { day, n: n + 1 };
        const office = farmers.find((x) => x.office)?.farmerId;
        if (isTrouble(m.text) && office && office !== id) toOffice(state, problemText({ name: farmers.find((x) => x.farmerId === id)?.name, text: m.text }), { urgent: true, now });
        return [...say(TXT.thinking), { chatId, question: m.text, farmerId: id }];
      }
      state.problems = [...(state.problems ?? []), { farmerId: id, at: new Date(now).toISOString(), text: m.text }].slice(-500);
      { // a note from the office's own chat is not sent back to it
        const office = farmers.find((x) => x.office)?.farmerId;
        if (!office || office === id) return say(TXT.problem, MENU);
        toOffice(state, problemText({ name: farmers.find((x) => x.farmerId === id)?.name, text: m.text }), { urgent: true, now });
        return say(TXT.problemSent, MENU);
      }
    default: return say(TXT.help, MENU);
  }
}

// ---- readings -----------------------------------------------------------------------------------------------------
const statics = () => ({
  parcels: json('src/data/fields/parcels.json').parcels, watch: json('src/data/fields/field_watch.json').parcels,
  soil: json('src/data/soil/soil_fields.json').fields, rivers: json('src/data/water/glofas_cells.json').upazilas,
});
const passes = new Map(); // parcel → { at, series }: a pass comes every few days, so six hours is fresh enough

async function gather(f, told, S, { satellite = true } = {}) {
  const p = S.parcels.find((x) => x.id === f.parcelId);
  if (!p) throw new Error(`no parcel for ${f.farmerId}`);
  const parcel = { ...p, place: { bn: [p.villageBn, UPAZILAS[p.upazila]?.name.bn].filter(Boolean).join(', ') } };
  const today = todayDhaka(), riverCell = S.rivers[p.upazila] ?? null;
  const saved = S.watch[p.id]?.series ?? [];
  const sat = async () => {
    const c = passes.get(p.id);
    if (c && Date.now() - c.at < 6 * HOUR) return c.series;
    const from = saved.length ? iso(addDays(parseISO(saved.at(-1).d), 1)) : iso(addDays(today, -120));
    try {
      const fresh = await readPasses(p, { from, to: iso(today), signal: AbortSignal.timeout(90e3) });
      const series = [...saved, ...fresh];
      passes.set(p.id, { at: Date.now(), series });
      return series;
    } catch { return saved; }
  };
  const [wx, forecast, river, series] = await Promise.all([
    fetchLiveWeather(p.lat, p.lon), again(() => fetchForecast(p.lat, p.lon), { waits: [2e3, 6e3] }).catch(() => null),
    riverCell?.applies ? fetchRiverForecast(...riverCell.cell) : null, satellite ? sat() : saved,
  ]);
  return { farmer: { name: { bn: f.name } }, parcel, today, wx, forecast, river, riverCell, series, soil: S.soil[p.id] ?? null, told };
}

// ---- running ------------------------------------------------------------------------------------------------------
async function main() {
  const dir = join(ROOT, '.agros-bot'), stateFile = join(dir, 'state.json'), rosterFile = join(dir, 'farmers.json');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  // AGROS_BOT_ONLY (.env.local): while it is set the bot works for that one number, whoever else is in farmers.json
  const only = phoneKey(process.env.AGROS_BOT_ONLY ?? '');
  const roster = () => (existsSync(rosterFile) ? JSON.parse(readFileSync(rosterFile, 'utf8')) : []).filter((f) => !process.env.AGROS_BOT_ONLY || (only && phoneKey(f.phone) === only));
  const S = statics();

  const one = process.argv.indexOf('--print');
  if (one > 0) {
    const f = roster().find((x) => x.farmerId === process.argv[one + 1]);
    if (!f) throw new Error('not in .agros-bot/farmers.json');
    console.log(farmReport(await gather(f, null, S)).text);
    return;
  }

  const ask = process.argv.indexOf('--ask'); // --ask RAZIB "প্রশ্ন": prints the answer, sends nothing
  const dry = ask > 0;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set (.env.local)');
  const state = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : { offset: 0, subs: {}, problems: [] };
  const save = () => { if (dry) return; writeFileSync(`${stateFile}.tmp`, JSON.stringify(state, null, 1), { mode: 0o600 }); renameSync(`${stateFile}.tmp`, stateFile); };
  const log = (...a) => console.log(new Date().toISOString(), ...a); // farmer ids only: never a number, a text or the token

  const callOnce = async (method, body, timeout = 20e3) => {
    let r;
    try {
      r = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
    } catch { throw new Error(`${method}: network`); } // the original error may carry the URL, and the URL the token
    const j = await r.json().catch(() => ({}));
    if (!j.ok) throw Object.assign(new Error(`${method}: ${r.status} ${j.description ?? ''}`), { status: r.status, retryAfter: j.parameters?.retry_after });
    return j.result;
  };
  const call = (method, body, timeout) => again(() => callOnce(method, body, timeout));
  // A message the internet does not carry even after the retries is kept in state.json and sent when the line is back:
  // an answer a farmer waits for is never lost. A refusal by Telegram (the farmer blocked the bot) is still thrown.
  const send = async (chatId, text, reply_markup) => {
    if (dry) { console.log(text); return; }
    const body = { chat_id: chatId, text, ...(reply_markup ? { reply_markup } : {}) };
    try { await call('sendMessage', body); } catch (e) {
      if (e.status && e.status !== 429 && e.status < 500) throw e;
      keepUnsent(state, { body }, Date.now()); save(); log('message kept until the line is back');
    }
  };
  let sending = false;
  const sendKept = async () => {
    if (sending) return;
    sending = true;
    try {
      for (const m of unsentNow(state, Date.now())) {
        try { await callOnce('sendMessage', m.body); log('kept message sent'); } catch (e) { if (!e.status || e.status === 429 || e.status >= 500) break; log('kept message refused', e.status); }
        state.unsent = state.unsent.filter((x) => x !== m); save();
      }
    } finally { sending = false; }
  };
  const blocked = (e, sub) => { if (e.status === 403) sub.on = false; }; // the farmer blocked the bot

  const busy = new Set(); // a job being sent, so n8n and the fallback timer never send the same one twice
  const about = (id) => {
    const f = roster().find((x) => x.farmerId === id), p = S.parcels.find((x) => x.id === f?.parcelId);
    return { name: f?.name ?? id, field: p?.name.bn ?? 'জমি', place: [p?.villageBn, UPAZILAS[p?.upazila]?.name.bn].filter(Boolean).join(', ') };
  };
  // What was found becomes a case: the farmer is told, with two buttons, and the office too when the farmer agreed (watchman.js).
  const seen = async (f, g, hz, { satellite, phoneOnly = false }) => {
    const id = f.farmerId, sub = state.subs[id], looked = new Set([...(hz.clear ?? []), ...(satellite ? [...SEEN_KINDS.map((k) => `seen-${k}`), 'sow'] : [])]);
    const fresh = watchField(state, id, troublesOf({ hazards: hz.hazards, series: satellite ? g.series : [], told: g.told, today: g.today }), { now: Date.now(), checked: (x) => looked.has(x) });
    const told = (c) => { caseTold(state, id, c, { now: Date.now(), about, office: officeId(), phoneOnly }); save(); };
    if (phoneOnly) { fresh.forEach(told); if (fresh.length) log('watch: office told', id, fresh.map((c) => c.id).join()); save(); return fresh.length; }
    for (const [n, c] of fresh.entries()) {
      try { await send(sub.chatId, caseText({ ...about(id), c, share: Boolean(officeId() && sub.officeOk) }), caseKeys(c.id)); } catch (e) { fresh.slice(n).forEach((x) => caseUntold(state, id, x)); save(); throw e; }
      told(c); log('case sent', id, c.id);
    }
    save();
    if (fresh.length && sub.officeOk === undefined && officeId() && !sub.shareAsked) { sub.shareAsked = true; save(); await send(sub.chatId, TXT.shareAsk, { keyboard: [[{ text: SHARE_YES }], [{ text: SHARE_NO }]], resize_keyboard: true }); }
    return fresh.length;
  };
  const report = async (id) => {
    const f = roster().find((x) => x.farmerId === id), sub = state.subs[id];
    if (!f || !sub) return;
    const g = await gather(f, sub.told, S), r = farmReport(g);
    await send(sub.chatId, r.text, MENU);
    sub.lastReport = Date.now();
    for (const h of r.hazards) sub.sent[h.id] = { at: Date.now(), severity: h.severity }; // the report already said it
    save(); log('report sent', id);
    if (!isQuiet(dhakaHour(Date.now()))) await seen(f, g, hazardsFor(g), { satellite: true }).catch((e) => { blocked(e, sub); log('watch failed', id, e.message); }); // the report itself has gone
  };
  // A question: today's report and the best passages go to the agent; what comes back is checked again before it is sent.
  // `who` (a chat or a farmer): the endpoints' hourly limits are counted for each person, not for the whole bot together.
  const run = (handler, body, ms = 90e3, who = 'bot') => new Promise((done, fail) => {
    const res = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { if (this.code !== 200) log('ai', this.code, b?.error); done(this.code === 200 ? b : null); return this; }, end() { done(null); } };
    setTimeout(() => done(null), ms).unref();
    handler({ method: 'POST', headers: { 'x-real-ip': `agros-bot-${who}` }, query: {}, body }, res).catch(fail);
  });
  const fetchFile = async (fileId, max = 5e6) => {
    const f = await call('getFile', { file_id: fileId });
    if ((f.file_size ?? 0) > max) throw new Error('file too large');
    try {
      const r = await fetch(`https://api.telegram.org/file/bot${token}/${f.file_path}`, { signal: AbortSignal.timeout(30e3) });
      if (!r.ok) throw new Error();
      return Buffer.from(await r.arrayBuffer());
    } catch { throw new Error('getFile: download'); } // the original error may carry the token
  };
  // Telegram plays a voice message only as Ogg Opus; ffmpeg makes it. Without ffmpeg the answer is text only.
  const toOgg = (wav) => new Promise((done) => {
    const bin = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg'].find(existsSync);
    if (!bin) return done(null);
    const p = spawn(bin, ['-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'libopus', '-b:a', '32k', '-ac', '1', '-f', 'ogg', 'pipe:1'], { stdio: ['pipe', 'pipe', 'ignore'], timeout: 30e3 });
    const out = [];
    p.stdout.on('data', (c) => out.push(c)); p.stdin.on('error', () => {}); p.on('error', () => done(null));
    p.on('close', (code) => done(code === 0 && out.length ? Buffer.concat(out) : null));
    p.stdin.end(wav);
  });
  const say = async (chatId, text) => {
    try {
      const v = await run(speak, { text: speakable(text), lang: 'bn' }, 60e3, chatId);
      const ogg = v && await toOgg(Buffer.from(v.audio, 'base64'));
      if (!ogg) return;
      if (dry) { log('voice reply', ogg.length, 'bytes'); return; }
      const form = new FormData();
      form.append('chat_id', String(chatId)); form.append('voice', new Blob([ogg], { type: 'audio/ogg' }), 'answer.ogg');
      let r; try { r = await fetch(`https://api.telegram.org/bot${token}/sendVoice`, { method: 'POST', body: form, signal: AbortSignal.timeout(30e3) }); } catch { throw new Error('sendVoice: network'); }
      if (!r.ok) throw new Error(`sendVoice: ${r.status}`);
    } catch (e) { log('voice failed', e.message); } // the text is already there
  };
  const seePhoto = async (id, fileId, crop, bytes = null, tries = 0, cropSure = false, partial = false) => {
    const f = roster().find((x) => x.farmerId === id), sub = state.subs[id];
    if (!f || !sub) return;
    let out = null, own = null, review = null, photo = null, small = false;
    try {
      photo = bytes ?? await fetchFile(fileId, MAX_FILE);
      try { photo = await (await import('./own_model.mjs')).asJpeg(photo); } catch (e) { log('photo', id, 'not a picture', e.message); save(); await send(sub.chatId, TXT.photoBad, MENU); return; }
      try {
        const check = await (await import('./own_model.mjs')).photoCheck(photo), { tips } = check;
        small = check.small;
        if (tips) { save(); log('photo', id, 'retake'); await send(sub.chatId, `📷 এই ছবি দেখে রোগ বলা ঠিক হবে না।\n\n${tips.map((t) => `• ${t}`).join('\n')}`, MENU); return; }
      } catch (e) { log('photo check failed', e.message); }
      // our own model, the crop doctor and the third agent look at the same time; none is told what the others said
      const image = photo.toString('base64'), quiet = (what) => (e) => { log(what, 'failed', e.message); return null; };
      [own, out, review] = await Promise.all([
        import('./own_model.mjs').then((m) => m.ownModel(photo, crop)).catch(quiet('own model')),
        run(askDoctor, doctorRequest({ image, crop }), 150e3, id).catch(quiet('crop doctor')),
        thirdLook(image, crop).catch(quiet('reviewer')),
      ]);
      // the free AI is often busy for a few seconds only: the third agent gets one more try, and the farmer waits 45 s at most for it
      if (!review && out?.report) {
        await new Promise((r) => setTimeout(r, 4e3));
        review = await Promise.race([thirdLook(image, crop).catch(quiet('reviewer')), new Promise((r) => { setTimeout(r, 45e3, null).unref(); })]);
        log('photo', id, review ? 'reviewer answered on the second try' : 'reviewer did not answer');
      }
    } catch (e) { log('photo failed', id, e.message); }
    const first = !out?.report && own?.sure && !own.otherPlant; // only our own model has seen it so far
    if (partial && !out?.report) { // the farmer already has the first answer: nothing new to say yet
      const kept = keepLook(state, { farmerId: id, photo: fileId, crop, tries, cropSure, partial }, Date.now()), office = officeId();
      if (!kept && office && office !== id) toOffice(state, `📷 ${f.name} একটি ফসলের ছবি পাঠিয়েছেন (${crop})। শুধু Agros-এর নিজের মডেল ছবিটি দেখেছে, ফসল ডাক্তার দেখতে পারেনি। যাচাই করে কৃষককে জানান।`, { urgent: true, photo: fileId });
      save(); log('photo', id, kept ? `second check kept, try ${tries + 1}` : 'second check given up');
      if (!kept) await send(sub.chatId, TXT.photoNever, MENU); // it was promised an answer
      return;
    }
    if (!out?.report && !own?.sure && !own?.otherPlant) {
      const kept = !bytes && keepLook(state, { farmerId: id, photo: fileId, crop, tries, cropSure }, Date.now());
      const office = officeId();
      if (!kept && fileId && office && office !== id) toOffice(state, `📷 ${f.name} একটি ফসলের ছবি পাঠিয়েছেন (${crop}), কিন্তু ফসল ডাক্তার তা দেখতে পারেনি। ছবিটি দেখে কৃষককে জানান।`, { urgent: true, photo: fileId });
      save(); log('photo', id, kept ? `kept, try ${tries + 1}` : 'given up');
      if (!kept) await send(sub.chatId, TXT.photoFail, MENU); else if (!tries) await send(sub.chatId, TXT.photoLater, MENU);
      return;
    }
    const a = photoAnswer(out?.report ?? null, crop, own, review, { cropSure });
    log('photo', id, crop, `own:${own?.key ?? '-'}${own?.sure ? '' : '?'} cloud:${out?.report?.findings?.[0]?.key ?? '-'} review:${review ? `${review.pick}${review.clear ? '' : '?'}` : '-'}`, a.name ? 'possible' : a.healthy ? 'no signs' : a.maybe?.length ? 'suspects' : 'unsure');
    if (a.otherCrop && fileId) { // the photo waits while the farmer says which crop it is; it is not a case for the office yet
      sub.photo = { id: fileId, at: Date.now(), crop: null, doubted: crop }; save();
      await send(sub.chatId, a.text, { keyboard: [[{ text: cropName(a.otherCrop) }, { text: cropName(crop) }], [{ text: OTHER_CROPS }]], resize_keyboard: true });
      return;
    }
    const later = first && !bytes && keepLook(state, { farmerId: id, photo: fileId, crop, tries, cropSure, partial: true }, Date.now());
    if (later) { save(); await send(sub.chatId, `${a.text}\n\n${TXT.photoMore}`, MENU); return; } // the office gets it after the second check
    if (partial) a.text = `${TXT.photoAgain}\n\n${a.text}`;
    await send(sub.chatId, small ? `${a.text}\n\n📷 ছবিটি ছোট ছিল। ফোনের ক্যামেরায় কাছ থেকে তুলে পাঠালে আরও ভালো বোঝা যাবে।` : a.text, MENU);
    const office = officeId();
    if (office && office !== id && out?.report?.is_crop_photo !== false) toOffice(state, `📷 ${f.name} একটি ফসলের ছবি পাঠিয়েছেন (${crop}).\nAgros-এর ধারণা (AI): ${a.name ?? (a.healthy && !a.maybe?.length ? 'লক্ষণ নেই' : a.maybe?.length ? `নিশ্চিত নয়, সন্দেহ: ${a.maybe.join(', ')}` : 'নিশ্চিত নয়')}। যাচাই করে কৃষককে জানান।`, { urgent: true, photo: fileId });
    save();
  };
  // While a photo is being looked at it also waits in state.json, so a restart in the middle looks again instead of losing it.
  const lookAt = async (l) => {
    const mark = { farmerId: l.farmerId, photo: l.photo, crop: l.crop, cropSure: Boolean(l.cropSure), partial: Boolean(l.partial), tries: l.tries ?? 0, next: Date.now() + 8 * 60e3 };
    state.looks = [...(state.looks ?? []), mark]; save();
    try { await seePhoto(l.farmerId, l.photo, l.crop, null, l.tries ?? 0, l.cropSure, l.partial); } finally { state.looks = (state.looks ?? []).filter((x) => x !== mark); save(); }
  };
  const answer = async (id, text, aloud = false) => {
    const f = roster().find((x) => x.farmerId === id), sub = state.subs[id];
    if (!f || !sub) return;
    let said = null;
    try {
      const facts = farmReport({ ...(await gather(f, sub.told, S)), farmer: { name: { bn: 'কৃষক' } } }).text;
      const passages = correctiveSearch(text, { topK: 3, allow: mayRead() }).results.map((h) => ({ id: h.id, type: h.type, title: h.title, bn: h.bn, en: h.en, ...(h.metadata?.cite ? { cite: h.metadata.cite } : {}) }));
      const body = agentRequest({ text, report: facts, passages, history: sub.talk ?? [] });
      const out = await run(askAgent, body, 90e3, id);
      said = out && answerText(out, body);
      if (said) sub.talk = [...(sub.talk ?? []), { who: 'user', text: body.message }, { who: 'bot', text: String(out.reply).slice(0, 600) }].slice(-6);
    } catch (e) { log('question failed', id, e.message); }
    log('question', id, said ? 'answered' : 'not answered');
    await send(sub.chatId, said || TXT.noAnswer, MENU);
    save();
    if (aloud) await say(sub.chatId, said || TXT.noAnswer);
  };
  const warnings = async (id) => {
    const f = roster().find((x) => x.farmerId === id), sub = state.subs[id];
    if (!f || !sub) return 0;
    const g = await gather(f, sub.told, S, { satellite: false });
    return seen(f, g, hazardsFor(g), { satellite: false });
  };
  const officeId = () => roster().find((x) => x.office)?.farmerId ?? null;
  const officeMail = async (sub) => {
    let n = 0;
    const night = isQuiet(dhakaHour(Date.now()));
    const many = digest((state.outbox ?? []).filter((x) => x.urgent || !night)); // a pile of app events goes as one list
    if (many) { await send(sub.chatId, many.text); n++; state.outbox = state.outbox.filter((x) => !many.notes.includes(x)); save(); }
    for (const note of [...(state.outbox ?? [])]) {
      if (night && !note.urgent) continue;
      if (note.photo) await call('sendPhoto', { chat_id: sub.chatId, photo: note.photo, caption: note.text }).catch((e) => { // a photo sent as a file can only be passed on as a file
        if (e.status !== 400) throw e;
        return call('sendDocument', { chat_id: sub.chatId, document: note.photo, caption: note.text });
      }); else await send(sub.chatId, note.text);
      n++;
      state.outbox = state.outbox.filter((x) => x !== note); save();
    }
    log('office notices sent', n);
    return n;
  };
  // One due job. It is checked again here, so a late or repeated call from n8n sends nothing extra.
  const deliver = async (job) => {
    const key = `${job.farmerId}:${job.kind}`, sub = state.subs[job.farmerId], now = Date.now();
    if (busy.has(key) || !dueJobs(state, now, officeId()).some((j) => `${j.farmerId}:${j.kind}` === key)) return { ok: true, sent: 0 };
    busy.add(key);
    try {
      let sent = 1;
      if (job.kind === 'office') sent = await officeMail(sub);
      else if (job.kind === 'report') { await report(job.farmerId); sub.next = nextDaily(now); } else { sub.checked = now; sent = await warnings(job.farmerId); }
      return { ok: true, sent };
    } catch (e) {
      blocked(e, sub);
      if (job.kind === 'report') sub.next = now + RETRY_AFTER;
      log(`${job.kind} failed`, job.farmerId, e.message);
      return { ok: false, sent: 0 };
    } finally { busy.delete(key); save(); }
  };

  const reply = async (out, aloud = false) => {
    for (const o of out) {
      try {
        if (o.report) await report(o.report);
        else if (o.question) await answer(o.farmerId, o.question, aloud);
        else if (o.otp) { let text; try { text = await otpFor(o.otp); } catch (e) { log('otp failed', e.message); text = TXT.otpFail; } await send(o.chatId, text, o.back); }
        else if (o.photo) await lookAt(o);
        else if (o.voice) {
          const heard = (await run(hearVoice, { audio: (await fetchFile(o.voice)).toString('base64'), mime: 'audio/ogg', lang: 'bn' }, 90e3, o.chatId))?.transcript?.text?.trim();
          if (!heard) { await send(o.chatId, TXT.voiceFail, MENU); continue; }
          await send(o.chatId, `আপনি বলেছেন: “${heard.slice(0, 500)}”`);
          const next = handle({ chat: { id: o.chatId, type: 'private' }, from: o.from, text: heard }, { state, farmers: roster(), now: Date.now(), today: todayDhaka(), about });
          save();
          await reply(next, true);
        } else await send(o.chatId, o.text, o.reply_markup);
      } catch (e) { log('reply failed', e.message); }
    }
  };

  if (dry) {
    if (process.argv[ask + 3]) { // --ask RAZIB tomato photo.jpg: looks at a photo file; --ask RAZIB voice note.ogg: hears one
      const [who, what, file] = process.argv.slice(ask + 1);
      state.subs = { [who]: { on: true, sent: {}, chatId: 0 } };
      const bytes = readFileSync(file);
      if (what === 'voice') { const t = (await run(hearVoice, { audio: bytes.toString('base64'), mime: 'audio/ogg', lang: 'bn' }))?.transcript?.text; console.log('heard:', t); if (t) await answer(who, t, true); } else await seePhoto(who, null, what, bytes);
      process.exit(0);
    }
    state.subs = { [process.argv[ask + 1]]: { on: true, sent: {}, chatId: 0 } };
    await answer(process.argv[ask + 1], process.argv[ask + 2] ?? '');
    process.exit(0);
  }

  // n8n (workflows/n8n/agros_telegram_daily.json) runs the timetable: it asks for the due jobs and orders each one.
  // The server listens on this computer only and wants the shared secret; n8n never holds the bot token or a number.
  let lastN8n = 0;
  const secret = process.env.AGROS_N8N_BOT_SECRET ?? '';
  if (secret.length >= 32) {
    const want = Buffer.from(secret);
    createServer((req, res) => {
      const reply = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
      const got = Buffer.from(String(req.headers['x-agros-n8n-secret'] ?? ''));
      if (got.length !== want.length || !timingSafeEqual(got, want)) return reply(401, { error: 'secret' });
      if (req.method !== 'POST') return reply(405, { error: 'method' });
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
      req.on('end', async () => {
        lastN8n = Date.now();
        if (req.url === '/due') return reply(200, { jobs: dueJobs(state, Date.now(), officeId()) });
        if (!['/send', '/event', '/watch'].includes(req.url)) return reply(404, { error: 'path' });
        let job;
        try { job = JSON.parse(body) ?? {}; } catch { return reply(400, { error: 'json' }); }
        if (req.url === '/event') { // an action an officer approved in the app
          const text = eventText(job);
          if (!text) return reply(422, { error: 'unknown or not approved' });
          toOffice(state, text, { urgent: true }); save(); log('app event kept for the office', job.event);
          return reply(200, { ok: true });
        }
        if (req.url === '/watch') { // what n8n saw on the site or in GitHub's jobs
          if (!['site', 'github'].includes(job.key)) return reply(400, { error: 'key' });
          if (job.key === 'github' && !Array.isArray(job.runs)) return reply(200, { ok: true, skipped: 'no list' });
          if (job.key === 'site' && !job.status) { // no answer at all: is it the site, or this computer's internet?
            try { await callOnce('getMe', {}); } catch { return reply(200, { ok: true, skipped: 'offline' }); }
          }
          const faults = job.key === 'github' ? runFaults(job.runs, Date.now()) : job.healthy === true ? [] : [job.status ? `উত্তর এসেছে, কিন্তু ঠিক নেই (HTTP ${Number(job.status)})` : 'সাইট থেকে কোনো উত্তর নেই'];
          const { rec, text } = watchStep(state.watch?.[job.key], { key: job.key, ok: !faults.length, detail: faults.join('\n') });
          state.watch = { ...state.watch, [job.key]: rec };
          toOffice(state, text); save();
          return reply(200, { ok: true, faults: faults.length });
        }
        const r = await deliver({ farmerId: String(job?.farmerId ?? ''), kind: String(job?.kind ?? '') });
        return reply(r.ok ? 200 : 502, r);
      });
    }).listen(PORT, '127.0.0.1', () => log('n8n door open on port', PORT)).on('error', (e) => log('n8n door', e.code));
  }

  const started = Date.now();
  const loop = async () => {
    for (;;) {
      await new Promise((r) => setTimeout(r, 30e3));
      for (const l of lateCases(state, { now: Date.now(), about, office: officeId() })) { save(); log('case late, office told', l.farmerId); try { await send(l.chatId, l.text, MENU); } catch (e) { log('reply failed', e.message); } }
      for (const f of phoneOnlyOf(roster(), state)) { // no Telegram: their field is watched for the office
        if (Date.now() - (state.watched?.[f.farmerId] ?? 0) < CHECK_EVERY || isQuiet(dhakaHour(Date.now()))) continue;
        state.watched = { ...state.watched, [f.farmerId]: Date.now() }; save();
        try { const g = await gather(f, f.told ?? null, S); await seen(f, g, hazardsFor(g), { satellite: true, phoneOnly: true }); } catch (e) { log('watch failed', f.farmerId, e.message); }
      }
      await sendKept();
      const looks = takeLooks(state, Date.now());
      for (const l of looks) try { await lookAt(l); } catch (e) { log('photo failed', l.farmerId, e.message); }
      // the bot keeps the timetable itself only while n8n is silent
      if (Date.now() - Math.max(lastN8n, started) < N8N_SILENT) continue;
      for (const job of dueJobs(state, Date.now(), officeId())) await deliver(job);
    }
  };
  loop();
  log('Agros Bot is running;', Object.values(state.subs).filter((s) => s.on).length, 'subscribed');
  for (;;) {
    try {
      const ups = await callOnce('getUpdates', { offset: state.offset, timeout: 50, allowed_updates: ['message', 'callback_query'] }, 65e3);
      for (const u of ups) {
        state.offset = u.update_id + 1;
        if (u.callback_query) { // a tap on "done" or "help" under a warning
          const q = u.callback_query, tap = /^(done|help):([\w-]{1,40})$/.exec(q.data ?? ''), id = Object.keys(state.subs).find((k) => state.subs[k].chatId === q.from?.id);
          const text = tap && id ? caseAnswer({ id, caseId: tap[2], how: tap[1] }, { state, now: Date.now(), about, office: officeId() }) : null;
          save(); log('tap', id ?? 'unknown', tap?.[1] ?? '-');
          call('answerCallbackQuery', { callback_query_id: q.id }).catch((e) => log('tap failed', e.message));
          if (text) reply([{ chatId: q.from.id, text, reply_markup: MENU }]);
          continue;
        }
        const out = handle(u.message, { state, farmers: roster(), now: Date.now(), today: todayDhaka(), about });
        save(); // before replying, so a crash never answers the same message twice
        reply(out); // slow answers (a photo, a voice) do not hold up the next farmer
      }
    } catch (e) { log(e.message); await new Promise((r) => setTimeout(r, 10e3)); }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1); });
