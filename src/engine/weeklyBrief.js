// The officer's weekly upazila brief (সাপ্তাহিক উপজেলা ব্রিফ): the facts the AI may use, and the rules its draft must
// pass. Pure. The draft is written by the Deep Agent in api/_briefAgent.js and is a draft until an officer approves it.
//
// Each Agros tool result is turned here into short numbered facts (exact counts, units, scope, the price-age warning,
// source URL and date). The agent sees only these facts and cites [f:<id>] on the line where it uses one. Rules:
//   WB1_UNSOURCED_NUMBER  a number on a line that no fact cited on that line contains. (A first version only asked
//                         whether a number appeared anywhere in the tool results; a live draft then said rice had
//                         "15" DAE problems with advice, where the tool said 22, and passed. Hence per-line citing.)
//   WB2_NO_TOOLS          no tool was used, so nothing is sourced
//   WB3_EMPTY             no text
//   WB4_UNKNOWN_FACT      a cited id that this run did not issue
//   WB5_PRICE_AGE         prices are cited but the warning that they are old is not
//   WB7_LANGUAGE          a line written mostly in the other language (a live Bangla draft ended on an English line)
//   WB6_PROGRAMME_STATUS  a line cites a support programme that is announced, a pilot or to be checked, but does not
//                         say so (a live draft said the 2026-27 loan waiver "sets aside" money as if it were running)
// Rounding: to a whole number only for figures of 10 or more, to one decimal only when the source has more decimals,
// so 1.5 ml never becomes 2 ml. Bangla digits count as digits: ৪৭.৫ is 47.5.
import { allEntries } from './diseaseControl.js';

const BN = '০১২৩৪৫৬৭৮৯';
export const toAscii = (s) => String(s).replace(/[০-৯]/g, (d) => String(BN.indexOf(d)));
const NUM = /(?<![\w.])-?\d{1,3}(?:,\d{3})+(?:\.\d+)?(?![\w])|(?<![\w.])-?\d+(?:\.\d+)?(?![\w])/g;
// [f:id], also as the model writes it in Bangla ([ফ:id]) and grouped ([f:a, f:b] / [ফ:a, b])
const CITE = /\[(?:f|ফ)\s*:\s*([^\]\n]+)\]/g;
const idsIn = (group) => group.split(',').map((x) => x.trim().replace(/^(?:f|ফ)\s*:\s*/, '')).filter(Boolean);

/** Numbers in free text, as numbers. Fact citations and list numbering ("1." / "2)" at a line start) are left out. */
export function numbersIn(text) {
  const body = toAscii(text).replace(CITE, ' ').split('\n').map((l) => l.replace(/^\s*(?:[-*#]+\s*)?\d{1,2}[.)]\s+/, '')).join('\n');
  return [...body.matchAll(NUM)].map((m) => ({ raw: m[0], value: Number(m[0].replace(/,/g, '')) })).filter((n) => Number.isFinite(n.value));
}

const roundTo = (x, d) => Math.round(x * 10 ** d) / 10 ** d;
const decimals = (x) => (String(x).split('.')[1] ?? '').length;
const matches = (n, sources) => sources.has(n) || [...sources].some((s) =>
  (Math.abs(s) >= 10 && roundTo(s, 0) === n) || (decimals(s) > 1 && roundTo(s, 1) === n));

const L = (o, lang) => (o && typeof o === 'object' ? (o[lang] ?? o.en ?? o.bn) : o);
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
const sign = (x) => (x > 0 ? `+${x}` : `${x}`);

/** Crop names for the brief, Bangla first; also used by the officer page. Unknown keys fall back to the key. */
export const BRIEF_CROP_NAMES = {
  rice: { bn: 'ধান', en: 'Rice' }, wheat: { bn: 'গম', en: 'Wheat' }, jute: { bn: 'পাট', en: 'Jute' }, groundnut: { bn: 'চিনাবাদাম', en: 'Groundnut' },
  mungbean: { bn: 'মুগ ডাল', en: 'Mungbean' }, maize: { bn: 'ভুট্টা', en: 'Maize' }, potato: { bn: 'আলু', en: 'Potato' }, lentil: { bn: 'মসুর ডাল', en: 'Lentil' },
  sugarcane: { bn: 'আখ', en: 'Sugarcane' }, mustard: { bn: 'সরিষা', en: 'Mustard' },
};
export const briefCropName = (k, lang = 'en') => BRIEF_CROP_NAMES[k]?.[lang === 'bn' ? 'bn' : 'en'] ?? String(k ?? '');
const STATUS_BN = { running: 'চালু', announced: 'ঘোষিত, এখনো চালু হয়নি', pilot: 'পাইলট, কিছু এলাকায়', check: 'যাচাই দরকার', ended: 'শেষ' };

/** The facts one tool result gives. `n` keeps ids unique when a tool is called more than once. */
export function factsFor(tool, args = {}, result = {}, { lang = 'en', n = 0 } = {}) {
  const en = lang !== 'bn';
  const none = (what) => [{ id: `none-${slug(tool)}-${n}`, text: en ? `${tool} found nothing for ${what}.` : `${tool}: ${what} এর জন্য কিছু পাওয়া যায়নি।`, url: null }];
  if (!result || result.error) return none(JSON.stringify(args));
  if (tool === 'list_dae_problems') {
    const t = result.withText ?? [], p = result.pictureOnly ?? [];
    if (!t.length && !p.length) return none(args.crop);
    const pics = p.map((x) => x.name).join(', ');
    return [{ id: `dae-${slug(args.crop)}${args.season ? `-${args.season}` : ''}`, url: (t[0] ?? p[0]).url,
      text: en ? `${briefCropName(args.crop, 'en')}: DAE (BAMIS) gives text advice for ${t.length} diseases and pests${p.length ? `, and shows ${p.length} only as pictures (${pics}), with no advice for those` : ''}. Page read ${result.fetched}.`
        : `${briefCropName(args.crop, 'bn')}: কৃষি সম্প্রসারণ অধিদপ্তর (BAMIS) ${t.length}টি রোগ ও পোকার লিখিত পরামর্শ দেয়${p.length ? `; ${p.length}টি শুধু ছবিতে (${pics}), সেগুলোর পরামর্শ নেই` : ''}। পাতা পড়া হয়েছে ${result.fetched}।` }];
  }
  if (tool === 'get_dae_control') {
    if (!result.found) return none(`${args.crop} ${args.name ?? ''}`.trim());
    const ctl = (result.control ?? []).map((c) => c.text).join(' ');
    return [{ id: `ctl-${slug(result.id)}`, url: result.url,
      text: en ? `${result.name} on ${result.crop} (DAE's own words, Bangla): control: ${ctl} Favoured by: ${result.weather ?? 'not given'}. Stage: ${result.stage ?? 'not given'}.`
        : `${result.crop}-এ ${result.name} (কৃষি সম্প্রসারণ অধিদপ্তরের নিজের ভাষায়): দমন: ${ctl} অনুকূল আবহাওয়া: ${result.weather ?? 'দেওয়া নেই'}। ধাপ: ${result.stage ?? 'দেওয়া নেই'}।` }];
  }
  if (tool === 'get_dhaka_market_prices') {
    const items = result.items ?? [];
    if (!items.length) return none(args.item ?? 'prices');
    const facts = items.map((i) => ({ id: `price-${slug(i.key)}`, url: null,
      text: en ? `${i.en}: ${i.price} Tk/${i.unit}, ${result.market}, week of ${result.week}; last week ${i.lastWeek} (${sign(i.pctWeek)}%).`
        : `${i.bn}: ${i.price} টাকা/${i.unit === 'kg' ? 'কেজি' : i.unit}, ঢাকার চারটি বাজারের খুচরা দাম, সপ্তাহ ${result.week}; আগের সপ্তাহে ${i.lastWeek} (${sign(i.pctWeek)}%)।` }));
    if (result.current === false) facts.push({ id: 'price-age', url: null,
      text: en ? `These Dhaka prices are from the week of ${result.week}, ${result.ageDays} days old: check today's price before advising a sale.`
        : `এই দাম ${result.week} সপ্তাহের, ${result.ageDays} দিন পুরনো: বিক্রির পরামর্শের আগে আজকের দাম দেখে নিন।` });
    return facts;
  }
  if (tool === 'get_harvest_record') {
    if (!result.found) return none(args.crop);
    const worst = (result.worst ?? []).map((w) => `${w.year} (${w.pct}%)`).join(', ');
    return [{ id: `harvest-${slug(args.crop)}`, url: null,
      text: en ? `${result.crop}, ${result.scope} (FAOSTAT): latest yield ${result.latest?.yieldTHa} t/ha in ${result.latest?.year}; of ${result.years} years since ${result.since}, ${result.good} good and ${result.bad} bad against the trend; weakest years ${worst}.`
        : `${briefCropName(args.crop, 'bn')}, সারা দেশের হিসাব (FAOSTAT): সর্বশেষ ফলন ${result.latest?.yieldTHa} টন/হেক্টর (${result.latest?.year}); ${result.since} থেকে ${result.years} বছরে ধারার তুলনায় ${result.good}টি ভালো ও ${result.bad}টি খারাপ বছর; দুর্বলতম বছর ${worst}।` }];
  }
  if (tool === 'find_support_programmes') {
    const m = result.matches ?? [];
    if (!m.length) return none(args.query);
    return m.slice(0, 6).map((p) => ({ id: `support-${slug(p.id)}`, url: p.src ?? null, status: p.status,
      text: `${L(p.name, lang)} (${L(p.by, lang)}; ${en ? 'status' : 'অবস্থা'}: ${en ? p.status : STATUS_BN[p.status] ?? p.status}): ${L(p.benefit, lang)} ${en ? 'Checked by hand' : 'হাতে যাচাই'} ${result.checked}.` }));
  }
  return [{ id: `${slug(tool)}-${n}`, url: null, text: JSON.stringify(result).slice(0, 600) }];
}

// How a line may say that a programme is not running yet (or must be checked), in English or Bangla.
const STATUS_WORDS = {
  announced: /announc|not (yet )?(running|started|in force)|planned|proposed|ঘোষ|এখনো চালু হয়নি|চালু হয়নি|প্রস্তাবিত/i,
  pilot: /pilot|trial|some (areas|districts|upazilas)|পাইলট|পরীক্ষামূলক|কিছু (এলাকা|জেলা|উপজেলা)/i,
  check: /check|confirm|verify|যাচাই|নিশ্চিত/i,
  ended: /ended|closed|no longer|শেষ|বন্ধ/i,
};

/** brief: the draft; facts: every fact issued in this run; toolCalls: how many tool calls were made. */
export function checkBrief({ brief, facts = [], toolCalls = facts.length, lang = null }) {
  const problems = [];
  const text = String(brief ?? '').trim();
  if (!text) problems.push({ id: 'WB3_EMPTY', level: 'fix', note: 'The brief has no text.' });
  if (!toolCalls) problems.push({ id: 'WB2_NO_TOOLS', level: 'fix', note: 'No Agros tool was used, so nothing in the brief is sourced.' });
  const byId = new Map(facts.map((f) => [f.id, f]));
  const numsOf = new Map(facts.map((f) => [f.id, new Set(numbersIn(f.text).map((x) => x.value))]));
  const cited = new Set();
  for (const line of text.split('\n')) {
    const ids = [...line.matchAll(CITE)].flatMap((m) => idsIn(m[1]));
    for (const id of ids) {
      if (!byId.has(id)) problems.push({ id: 'WB4_UNKNOWN_FACT', level: 'fix', value: id, note: `[f:${id}] was not issued in this run.` });
      else cited.add(id);
    }
    const sources = new Set(ids.flatMap((id) => [...(numsOf.get(id) ?? [])]));
    for (const n of numbersIn(line)) {
      if (matches(n.value, sources)) continue;
      problems.push({ id: 'WB1_UNSOURCED_NUMBER', level: 'fix', value: n.raw, line: line.trim().slice(0, 160),
        note: ids.length ? `"${n.raw}" is in none of the facts cited on its line.` : `"${n.raw}" has no fact cited on its line.` });
    }
  }
  // WB7: every line in the brief's language. Citation markers and links do not count; a few Latin acronyms
  // (BAMIS, FAOSTAT, DAE) in a Bangla line, or Bangla names in an English line, are fine.
  if (lang === 'bn' || lang === 'en') for (const line of text.split('\n')) {
    const t = line.replace(CITE, '').replace(/https?:\/\/\S+/g, '');
    const bn = (t.match(/[\u0980-\u09FF]/g) ?? []).length, lat = (t.match(/[A-Za-z]/g) ?? []).length;
    const wrong = lang === 'bn' ? lat >= 20 && lat > bn : bn >= 20 && bn > lat;
    if (wrong) problems.push({ id: 'WB7_LANGUAGE', level: 'fix', line: line.trim().slice(0, 160), note: `This line is not in ${lang === 'bn' ? 'Bangla' : 'English'}.` });
  }
  // WB6: a programme that is not running must not read as a plain yes on the line that cites it.
  for (const line of text.split('\n')) {
    const notRunning = [...line.matchAll(CITE)].flatMap((m) => idsIn(m[1])).map((id) => byId.get(id)).filter((f) => f?.status && f.status !== 'running');
    for (const f of notRunning) if (!STATUS_WORDS[f.status]?.test(line))
      problems.push({ id: 'WB6_PROGRAMME_STATUS', level: 'fix', value: f.id, status: f.status, line: line.trim().slice(0, 160), note: `[f:${f.id}] is ${f.status}, not running, and the line does not say so.` });
  }
  if (byId.has('price-age') && [...cited].some((id) => id.startsWith('price-') && id !== 'price-age') && !cited.has('price-age'))
    problems.push({ id: 'WB5_PRICE_AGE', level: 'fix', note: 'Prices are cited, but not [f:price-age], which says how old they are.' });
  return { ok: problems.length === 0, problems, toolCalls, cited: [...cited] };
}

/** The note sent back to the agent when its draft fails, so the second draft fixes exactly these. */
export function briefRetryNote(problems) {
  const lines = ['Your draft failed the Agros source check. Return the whole brief again with these fixed:'];
  for (const p of problems) {
    if (p.id === 'WB1_UNSOURCED_NUMBER') lines.push(`- "${p.value}" in "${p.line}": cite the fact it comes from on that line, use that fact's figure exactly, or remove it.`);
    else if (p.id === 'WB4_UNKNOWN_FACT') lines.push(`- [f:${p.value}] does not exist: cite only ids the tools gave you.`);
    else if (p.id === 'WB5_PRICE_AGE') lines.push('- Prices are old: cite [f:price-age] beside them.');
    else if (p.id === 'WB6_PROGRAMME_STATUS') lines.push(`- [f:${p.value}] is ${p.status === 'check' ? 'to be checked' : p.status}, not running: say so on that line ("announced", "pilot", ...), never as if farmers can use it now.`);
    else if (p.id === 'WB7_LANGUAGE') lines.push(`- "${p.line}": write this line in the brief's language.`);
    else if (p.id === 'WB2_NO_TOOLS') lines.push('- You used no tool. Every fact must come from an Agros tool call.');
    else lines.push(`- ${p.note}`);
  }
  return lines.join('\n');
}

/** For display: the brief with each [f:id] replaced by a footnote number, and the footnotes in order. */
export function footnotes(brief, facts) {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const order = [];
  const text = String(brief ?? '').replace(CITE, (_m, group) => idsIn(group).filter((id) => byId.has(id)).map((id) => {
    if (!order.includes(id)) order.push(id);
    return `[${order.indexOf(id) + 1}]`;
  }).join(''));
  return { text, notes: order.map((id, i) => ({ n: i + 1, id, text: byId.get(id).text, url: byId.get(id).url })) };
}

/** The crops the weekly brief can cover: those the DAE BAMIS pages list problems for (rice seasons folded into rice),
 *  most entries first. The officer page offers only these, so every crop it sends has something behind it. */
export function briefCrops() {
  const n = new Map();
  for (const e of allEntries()) { const k = String(e.crop).replace(/_(aus|aman|boro)$/, ''); n.set(k, (n.get(k) ?? 0) + 1); }
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([crop, problems]) => ({ crop, problems }));
}
