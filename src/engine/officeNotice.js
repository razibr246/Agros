// What Agros Bot tells the office chat (docs/TELEGRAM_BOT.md): events an officer approved in the app, problems farmers
// wrote, and faults n8n found on the site or in the daily GitHub jobs. Pure; fixed words; nothing here reaches a farmer.
import { N8N_EVENTS } from './n8nBridge.js';
import { cropName } from './botMedia.js';
import { bnDigits } from './dates.js';

const HOUR = 36e5;
export const FAILS_BEFORE_ALERT = 2; // one missed site check is often only the network
export const STALE_AFTER = 36 * HOUR; // the daily data refresh has missed a day
const DAILY = 'Refresh data';
const cut = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// the app sends some of its own codes inside a summary; the office reads Bangla
const CODES = { help: 'সাহায্য', crop_doctor: 'ফসল ডাক্তারের ছবি', approve: 'অনুমোদন', reject: 'বাতিল', suspend: 'স্থগিত', land_ok: 'জমির কাগজ দেখা হয়েছে', land_no: 'জমির কাগজে সমস্যা', farmer: 'কৃষক', buyer: 'ক্রেতা', seller: 'বিক্রেতা' };
const inBangla = (t) => t.replace(/(ধরন: |“|নতুন )([a-z_]+)/g, (m, a, k) => (Object.hasOwn(CODES, k) ? a + CODES[k] : m))
  .replace(/(ফসল: )([a-z_]+)/g, (m, a, k) => a + (cropName(k) || k));
const APPROVED = 'অ্যাপে একজন মানুষ অনুমোদন করে পাঠিয়েছেন। কৃষকের কাছে এটি যায়নি।';

/** An app event as a message, or null when it is unknown or no person approved it. */
export function eventText(body) {
  if (!Object.hasOwn(N8N_EVENTS, body?.event ?? '') || body.approvedByHuman !== true) return null;
  const p = body.payload && typeof body.payload === 'object' ? body.payload : {};
  const title = N8N_EVENTS[body.event].bn.split('→')[0].trim();
  const what = inBangla(cut(p.summary || p.message || p.text || p.crop || p.receiptId || p.orderId, 700));
  return [`📌 ${title}`, body.upazila ? `উপজেলা: ${cut(body.upazila, 80)}` : '', what, APPROVED].filter(Boolean).join('\n\n');
}

export const PILE = 4; // from this many waiting app events on, one list is sent instead
/** Many waiting app events as one list, the same ones counted together: { text, notes }, or null when there are few.
 *  A farmer's own words, a photo and a fault are never put in it: each of those needs its own answer. */
export function digest(notes) {
  const app = (notes ?? []).filter((n) => n.text?.startsWith('📌') && !n.photo);
  if (app.length < PILE) return null;
  const lines = new Map();
  for (const n of app) {
    const [title, ...rest] = n.text.split('\n\n').filter((x) => x !== APPROVED && !x.startsWith('উপজেলা:'));
    const line = inBangla([title.replace('📌', '').trim(), rest.join(' ')].filter(Boolean).join(': '));
    lines.set(line, (lines.get(line) ?? 0) + 1);
  }
  const all = [...lines].map(([l, k]) => `• ${cut(l, 220)}${k > 1 ? ` (${bnDigits(k)}টি)` : ''}`), shown = all.slice(0, 15);
  return { notes: app, text: [`📌 অ্যাপ থেকে ${bnDigits(app.length)}টি নোটিশ`, shown.join('\n') + (all.length > 15 ? `\n• আরও ${bnDigits(all.length - 15)} রকম` : ''), 'বিস্তারিত অ্যাপের অফিসার পাতায় আছে। কৃষকদের কাছে এগুলো যায়নি।'].join('\n\n') };
}

export const problemText = ({ name, text }) => `🧑‍🌾 ${cut(name, 80)} লিখেছেন:\n\n“${cut(text, 700)}”\n\nকৃষক নিজে জানিয়েছেন, যাচাই করা হয়নি। তাঁকে ফোন করুন।`;

/** GitHub's list of runs → the workflows whose newest finished run on main failed, and whether the data refresh is late. */
export function runFaults(runs, now) {
  const newest = new Map();
  for (const r of runs ?? []) {
    if (r?.head_branch !== 'main' || r.status !== 'completed' || r.conclusion === 'cancelled' || r.conclusion === 'skipped') continue;
    const at = Date.parse(r.created_at), had = newest.get(r.name);
    if (Number.isFinite(at) && (!had || at > had.at)) newest.set(r.name, { at, good: r.conclusion === 'success' });
  }
  const out = [...newest].filter(([, r]) => !r.good).map(([name]) => `“${cut(name, 60)}” ব্যর্থ হয়েছে`);
  const daily = newest.get(DAILY);
  if (daily?.good && now - daily.at > STALE_AFTER) out.push('দৈনিক ডেটা হালনাগাদ ৩৬ ঘণ্টার বেশি হয়নি');
  return out;
}

/** One check's result against what was said before. Returns the new record, and a text only when the news changed. */
export function watchStep(prev, { key, ok, detail = '' }) {
  const name = key === 'site' ? 'অ্যাগ্রোস ওয়েবসাইট' : 'GitHub-এর স্বয়ংক্রিয় কাজ';
  const was = prev ?? { fails: 0, told: null };
  if (ok) return { rec: { fails: 0, told: null }, text: was.told === null ? null : `✅ ${name} আবার ঠিক চলছে।` };
  const fails = was.fails + 1;
  if ((key === 'site' && fails < FAILS_BEFORE_ALERT) || (was.told !== null && (key === 'site' || was.told === detail))) return { rec: { ...was, fails }, text: null };
  return { rec: { fails, told: detail }, text: `⚠️ ${name}: সমস্যা\n\n${cut(detail, 500)}` };
}
