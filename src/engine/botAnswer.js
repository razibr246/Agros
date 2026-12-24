// Questions to Agros Bot (docs/TELEGRAM_BOT.md): which messages are questions, what the Chakra agent is told, and
// which of its answers may reach the farmer. Pure. The agent has already checked its answer against the data it was
// given (replyCheck); here a dose, a spray, a red line or a wrong language stops it for good.
import { checkReply, doseOrSpray, detectRedLines, stripCitations, wrongLanguage } from './replyCheck.js';

export const DAILY_QUESTIONS = 15; // per farmer
const ASKS = /[?？]|^\s*প্রশ্ন|(^|\s)(কি|কী|কেন|কখন|কবে|কত|কতটা|কতটুকু|কোথায়|কোন|কোনটা|কেমন|কিভাবে|কীভাবে|উচিত|পারব|পারবো|যাবে)(?=[\s।!,]|$)/;
// Any weight or volume of something to put on a field: doses are never sent, whoever worked them out.
const DOSE = /([০-৯\d]|এক|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|বিশ|পঞ্চাশ|আধা|দেড়|আড়াই|শ|হাজার)\s*(কেজি|কিলোগ্রাম|গ্রাম|মিলি(?!মি)|মি\.\s?লি|এমএল|সিসি|লিটার|kg|gm?\b|ml\b)/i;
const TROUBLE = /পোকা|রোগ|হলুদ|দাগ|পচা|পচে|পচন|মরে|শুকিয়ে|ঝলস|ছত্রাক|সমস্যা|বিপদ|নষ্ট|ডুবে|আক্রান্ত/;

export const hasDose = (text) => DOSE.test(String(text ?? '').normalize('NFC'));
export const isQuestion = (text) => ASKS.test(String(text ?? '').normalize('NFC'));
/** A question about a sick or damaged crop also goes to the office: words on a phone cannot settle it. */
export const isTrouble = (text) => TROUBLE.test(String(text ?? '').normalize('NFC'));

/** The agent's request: today's report as the app data. No name, number or chat id, and long digit runs are masked. */
export function agentRequest({ text, report, passages = [], history = [] }) {
  const clean = (t) => String(t ?? '').replace(/[+০-৯\d][০-৯\d\s-]{8,}[০-৯\d]/g, '[নম্বর]').slice(0, 600);
  return {
    role: 'farmer', lang: 'bn', message: clean(text), history: history.slice(-6).map((h) => ({ who: h.who, text: clean(h.text) })),
    data: { field_report_today: report, ...(passages.length ? { rag_context: passages } : {}) },
  };
}

/** The agent's answer as a Telegram message, or null when it must not be sent. */
export function answerText(out, request) {
  const reply = stripCitations(out?.reply).replace(/\*\*|__|^#+\s*/gm, '').trim();
  if (!reply || wrongLanguage(reply, 'bn') || hasDose(reply) || doseOrSpray(reply) || detectRedLines({ reply, message: request.message }).blocked) return null;
  const c = checkReply({ reply: out.reply, data: request.data, role: 'farmer', message: request.message, sources: out.sources ?? [], lang: 'bn' });
  if (c.problems.some((p) => p.level === 'fix')) return null;
  return `${reply.slice(0, 1500)}\n\n🤖 এটি Agros-এর চক্র এজেন্টের (AI) উত্তর, আপনার জমির আজকের তথ্যের সঙ্গে মিলিয়ে দেখা। ভুল হতে পারে। বড় সিদ্ধান্তের আগে কৃষি কল সেন্টারে জিজ্ঞেস করুন: ১৬১২৩`;
}
