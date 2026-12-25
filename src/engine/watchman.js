// The watchman: a problem on a farmer's field is found from the readings, the farmer is told what to do, and when it is not
// answered in time the office is told, once. Pure and tested (watchman.test.js).
// Used by the Telegram bot (scripts/bot/telegram_bot.mjs) and by Chakra in the app (appWatch → engine/chakra.js farmerTasks).
//
//   troublesOf({ hazards, series, told, today }) → [{ id, severity, name, what, todo, date }], from three places only: the
//     hazard list (hazards.js), the satellite's own findings (fieldwatch.js) and a field still empty after Boro's usual day
//   step(book, troubles, { now, checked }) → { book, fresh }   opens, updates and closes cases; fresh: the ones to tell now
//   overdue(book, now) / answerCase(book, id, how, now) / caseText / officeText
//
// Fixed words, no AI. A case never names a disease, a spray or a dose, and "done" is the farmer's word, never a measurement.
// The hours are rules of this app, not agronomy (docs/THRESHOLDS.md, "The watchman").
import { parseISO, daysBetween, bnDigits, fmtDate, iso, DAY } from './dates.js';
import { RABI_CROPS } from './crops.js';
import { readField, stateNow } from './fieldwatch.js';
import { HAZARD_NAMES } from './farmerHome.js';

const HOUR = 36e5;
export const DEADLINE_H = { high: 24, medium: 48 }; // the farmer's time to answer before the office is told it was not done
export const REOPEN_DAYS = 3; // a case that was answered is not opened again within this many days, unless it got worse
export const SEEN_DAYS = 12; // a satellite picture older than this opens no case
export const SOW_LATE = 7, SOW_UNTIL = 45; // days after Boro's usual planting day in which an empty field is asked about
export const SEEN_KINDS = ['vigour', 'drop', 'flood']; // the findings about a crop; a doubtful pin is the office's to fix, not the farmer's
const RANK = { medium: 1, high: 2 };
const both = (bn, en) => ({ bn: bnDigits(bn), en });
const LOOK = both('আজ বা কাল সকালে জমিটা ঘুরে দেখুন। পাতায় দাগ বা পোকা পেলে কাছ থেকে ছবি দিন।', 'Walk the field today or tomorrow morning. If you find spots or insects, send a close photo.');

const fromHazard = (h) => ({ id: h.id, severity: h.severity, name: HAZARD_NAMES[h.id] ?? both(h.id, h.id), what: h.rule, todo: h.advice ?? [], date: h.date ?? null });

/** An empty field after the usual planting day of Boro, the last winter crop. It asks; it does not say the farmer is wrong. */
export function sowTrouble({ series = [], told = null, today }) {
  const last = series.at(-1);
  if (told?.crop || !last || daysBetween(parseISO(last.d), today) > SEEN_DAYS || stateNow(series) !== 'bare') return null;
  const p = RABI_CROPS.boro.plant, late = daysBetween(Date.UTC(new Date(today).getUTCFullYear(), p.m - 1, p.d), today);
  if (late < SOW_LATE || late > SOW_UNTIL) return null;
  return { id: 'sow', severity: 'medium', date: null, name: both('জমি এখনো ফাঁকা', 'The field is still empty'),
    what: both(`${fmtDate(parseISO(last.d), 'bn')} তারিখের উপগ্রহ ছবিতে জমি ফাঁকা। বোরো রোপণের সাধারণ দিন ${late} দিন আগে পার হয়েছে।`, `The satellite picture of ${fmtDate(parseISO(last.d), 'en')} shows an empty field. The usual day to plant Boro passed ${late} days ago.`),
    todo: [both('লাগাতে চাইলে দেরি করবেন না; চারা, পানি বা টাকার অসুবিধা থাকলে সাহায্য চান। ইচ্ছা করে খালি রাখলে বা লাগিয়ে ফেললে “করেছি” জানান।', 'If you mean to plant, do not wait longer; ask for help if seedlings, water or money are the trouble. If you left it empty on purpose, or have planted, say “done”.')] };
}

export function troublesOf({ hazards = [], series = [], told = null, today }) {
  const out = hazards.map(fromHazard);
  if (series.length) {
    const r = readField({ series }, { today });
    // against the usual curve of a crop only while that crop is the satellite's own guess (as farmReport.js does)
    if (r.last && r.ageDays <= SEEN_DAYS) for (const f of r.findings) if (f.tone === 'warn' && SEEN_KINDS.includes(f.kind) && (!told?.crop || !['vigour', 'drop'].includes(f.kind))) out.push({ id: `seen-${f.kind}`, severity: 'high', date: null, name: both('উপগ্রহের ছবিতে সমস্যার চিহ্ন', 'A sign of trouble in the satellite picture'), what: { bn: f.bn, en: f.en }, todo: [LOOK] });
  }
  const sow = sowTrouble({ series, told, today });
  return sow ? [...out, sow] : out;
}

/** checked(id): was this kind of trouble looked for this time? Only then may a case that is no longer found be closed. */
export function step(book = {}, troubles = [], { now, checked = () => false }) {
  const next = { ...book }, fresh = [];
  for (const t of troubles) {
    const had = next[t.id], worse = had && RANK[t.severity] > RANK[had.severity];
    if (had && !worse && (had.state === 'open' || now - had.closed < REOPEN_DAYS * DAY)) { if (had.state === 'open') next[t.id] = { ...had, name: t.name, what: t.what, todo: t.todo, date: t.date }; continue; }
    next[t.id] = { ...t, state: 'open', at: now, due: now + DEADLINE_H[t.severity] * HOUR, late: false };
    fresh.push(next[t.id]);
  }
  const found = new Set(troubles.map((t) => t.id));
  for (const [id, c] of Object.entries(next)) {
    if (c.state === 'open' && !found.has(id) && checked(id)) next[id] = { ...c, state: 'gone', closed: now };
    else if (c.state !== 'open' && now - c.closed > 60 * DAY) delete next[id];
  }
  return { book: next, fresh };
}

/** Open cases whose time is up and which the office has not been told about as late. */
export const overdue = (book = {}, now) => Object.values(book).filter((c) => c.state === 'open' && !c.late && c.due <= now);
export const newestOpen = (book = {}) => Object.values(book).filter((c) => c.state === 'open').sort((a, b) => b.at - a.at)[0] ?? null;
/** how: 'done' closes the case on the farmer's word; 'help' and 'late' keep it open and mark it as with the office. */
export function answerCase(book = {}, id, how, now) {
  const c = book[id];
  if (!c || c.state !== 'open') return book;
  return { ...book, [id]: how === 'done' ? { ...c, state: 'done', closed: now } : { ...c, late: true, ...(how === 'help' ? { help: now } : {}) } };
}

const list = (xs) => xs.map((x) => `• ${x.bn}`).join('\n');
export const caseText = ({ name, field, c, share }) => [
  `${c.severity === 'high' ? '🔴' : '🟠'} ${name}, “${field}” জমির খবর: ${c.name.bn}${c.date ? ` (${fmtDate(parseISO(c.date), 'bn')})` : ''}`, c.what.bn, `কী করবেন:\n${list(c.todo)}`,
  `কাজটা হলে “করেছি” চাপুন, না পারলে “সাহায্য চাই”।${share ? ` ${bnDigits(DEADLINE_H[c.severity])} ঘণ্টায় খবর না পেলে আমি নিজেই অ্যাগ্রোসের অফিসকে জানাব।` : ''}`, 'এটি হিসাব ও উপগ্রহের ছবি থেকে, নিশ্চিত নয়। বন্ধ করতে লিখুন: বন্ধ',
].join('\n\n');

const WHY = {
  fresh: () => 'কৃষককে কী করতে হবে জানানো হয়েছে। তিনি এখনো উত্তর দেননি।',
  late: (c) => `কৃষককে ${bnDigits(DEADLINE_H[c.severity])} ঘণ্টা আগে জানানো হয়েছিল, কিন্তু কাজ হয়েছে কি না তিনি জানাননি। তাঁকে ফোন করে সমাধান করে দিন।`,
  help: () => 'কৃষক নিজে সাহায্য চেয়েছেন। তাঁকে ফোন করে সমাধান করে দিন।',
  nophone: () => 'কৃষকের টেলিগ্রাম নেই (বাটন ফোন), তাই তাঁকে মেসেজ যায়নি। তাঁকে ফোন করে জানান।',
  done: () => 'কৃষক জানিয়েছেন কাজটি করেছেন (যাচাই করা হয়নি)।',
};
/** What the office chat reads. why: fresh | late | help | nophone | done */
export const officeText = ({ name, field, place, c, why }) => [
  `${why === 'done' ? '✅' : why === 'late' ? '⏰' : '🧑‍🌾'} কৃষক ${name}-এর জমিতে সমস্যা: ${c.name.bn}`, `জমি: ${field}${place ? `, ${place}` : ''}${c.date ? `\nকবে: ${fmtDate(parseISO(c.date), 'bn')}` : ''}`,
  ...(why === 'done' ? [] : [c.what.bn, `কৃষকের করণীয়:\n${list(c.todo)}`]), WHY[why](c), 'অ্যাগ্রোস নিজে থেকে পাঠিয়েছে; মাঠে গিয়ে দেখা হয়নি।',
].join('\n\n');

/** "করেছি" or "সাহায্য চাই" typed or said, instead of the button. */
export function caseWord(text) {
  const t = String(text ?? '').replace(/[।!.✅🙋\s]+/gu, ' ').trim();
  if (/^(?:হ্যাঁ |জি |কাজ(?:টা|টি)? |সব )?(?:করেছি|করে ফেলেছি|করছি|হয়ে গেছে|হয়েছে|done)$/i.test(t)) return /করছি$/.test(t) ? null : 'done';
  return /^(?:আমার |একটু )?(?:সাহায্য|সাহায্য) (?:চাই|লাগবে|দরকার)$|^(?:পারছি না|পারিনি|পারি নাই|need help)$/i.test(t) ? 'help' : null;
}

// ---- in the app ----
/**
 * What Chakra should pass to the office because it was shown and not done: a hazard first shown a day ago (high) or two (medium)
 * with no "I did this" since, and a season plan whose planting day passed unconfirmed. -> [{ id, severity, title, text }]
 * hazardLog and actionLog are the store's (farmerHome.js). Each comes once: its id is the request's id.
 */
export function appWatch({ farmerId, field = null, hazards = [], hazardLog = [], actionLog = [], requests = [], plan = null, today }) {
  const out = [], had = (id) => requests.some((r) => r.id === id), where = field ? both(` জমি: ${field.bn}।`, ` Field: ${field.en}.`) : both('', '');
  for (const h of hazards) {
    const seen = hazardLog.filter((e) => e.farmerId === farmerId && e.id === h.id && (e.date ?? null) === (h.date ?? null)).sort((a, b) => a.firstSeen.localeCompare(b.firstSeen))[0];
    const days = seen ? daysBetween(parseISO(seen.firstSeen), today) : 0;
    if (!seen || days * 24 < DEADLINE_H[h.severity] || actionLog.some((a) => a.farmerId === farmerId && a.hazardId === h.id && a.d >= seen.firstSeen)) continue;
    const id = `W-${farmerId}-${h.id}-${seen.firstSeen}`, n = HAZARD_NAMES[h.id] ?? both(h.id, h.id);
    if (!had(id)) out.push({ id, severity: h.severity, title: both(`${n.bn}: ${days} দিনেও কাজটি হয়নি`, `${n.en}: not done after ${days} day${days === 1 ? '' : 's'}`),
      text: both(`${n.bn}-এর সতর্কতা ${days} দিন আগে দেখানো হয়েছে, কৃষক কাজটি করেছেন বলে জানাননি।${where.bn} করণীয় ছিল: ${h.advice?.[0]?.bn ?? h.rule.bn}`, `The ${n.en.toLowerCase()} warning was shown ${days} day${days === 1 ? '' : 's'} ago and the farmer has not marked it done.${where.en} It was: ${h.advice?.[0]?.en ?? h.rule.en}`) });
  }
  if (plan && !plan.confirmed && plan.daysToPlant != null && plan.daysToPlant <= -SOW_LATE) {
    const late = -plan.daysToPlant, id = `W-${farmerId}-sow-${plan.crop.id}-${iso(today - late * DAY)}`;
    if (!had(id)) out.push({ id, severity: 'medium', title: both(`${plan.crop.bn} লাগানোর দিন ${late} দিন আগে গেছে`, `${plan.crop.en}: planting day passed ${late} days ago`),
      text: both(`${plan.crop.bn} লাগানোর দিন ${late} দিন আগে পার হয়েছে, কৃষক পরিকল্পনা নিশ্চিত করেননি।${where.bn} লাগাতে কোনো অসুবিধা আছে কি না জেনে নিন।`, `The day to plant ${plan.crop.en.toLowerCase()} passed ${late} days ago and the farmer has not confirmed a plan.${where.en} Please ask if something is in the way.`) });
  }
  return out;
}
