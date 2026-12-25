// Writes src/data/knowledge/crop_problems.json: the crop problems of the government's picture guide Krishoker Janala that
// the phone models have no class for, so the Crop Doctor's online second look can choose them and the farmer gets advice:
//   now       farming steps without a medicine (ids of STEPS, the app's own words)
//   next      what to do for the next crop
//   medicine  the kinds of medicine (active ingredients) the guide's page names, never a dose or a brand
// Nothing is typed in: a step or a medicine is kept only when a line of that same problem's page says it (RULES, ACTIVES).
// The guide states no licence, so its text and photos stay in .cache/krishoker_janala and are never committed.
// Run: node scripts/fetch/krishoker_janala.mjs --check   (fills the cache), then node scripts/build/crop_problems.mjs
import fs from 'node:fs';
import { readGuide } from '../fetch/krishoker_janala.mjs';
import { GUIDE_CROPS, problemOf } from './crop_problem_names.mjs';
import { EXTRA, SOURCES, DAE } from './crop_problem_extra.mjs';
import { STEPS } from '../../src/data/knowledge/disease_remedies.js';
import { CROP_CLASS_NAMES } from '../../src/engine/cropModels.js';
import { isHealthyClass } from '../../src/engine/doctorModel.js';
import { ACTIVES, BRANDS } from '../../src/data/knowledge/medicines.js';

const n = (x) => x.normalize('NFC');
const rx = (r) => new RegExp(n(r.source), r.flags.includes('u') ? r.flags : `${r.flags}u`);
// a line that is about a medicine: it can never become a farming step
const CHEM = rx(/নাশক|শোধন|গ্রুপের|[০-৯0-9]\s*(ইসি|এসএল|এস এল|ডব্লিউ|এসপি|জি\b)|মি\.?\s*লি|মিলি|[০-৯0-9.]+\s*গ্রাম|কেরোসিন|বিষ|স্প্রে কর|বোর্দো|জিংক ফসফাইড/);
// one tight rule for each step: the words a line must hold. Tried on one line at a time.
const DESTROY = '(অপসারণ|অপসারন|আপসারণ|ধ্বংস|ধ্বংশ|নষ্ট|বিনষ্ট|পুড়|পুড়|পুঁতে|পুতে|কেটে|ছাটাই|ছাঁটাই|তুলে)';
const RULES = {
  pull_plants: `(আক্রা?ন্ত|রোগাক্রান্ত) (গাছ|চারা)( গুলো)?( গোড়াসহ| শিকড়সহ)?( সংগ্রহ করে| তুলে| উঠিয়ে)?[^।]{0,25}${DESTROY}`,
  cut_parts: `(আক্রা?ন্ত|আকান্ত|আক্রান্ত)[^।]{0,40}(পাতা|ডগা|ডাল|অংশ|ফল|কান্ড)[^।]{0,40}${DESTROY}`,
  fallen: 'নিচে[^।]{0,25}(পড়া|পড়ে|পড়া|পড়ে)[^।]{0,60}(সংগ্রহ|অপসারণ|পুড়|নষ্ট|পুতে|পুঁতে)',
  prune: 'প্রুনিং|অতিঘন ডাল|অতি ঘন ডাল',
  hand_kill: 'হাত দিয়ে[^।]{0,30}(মেরে|পোকা)|পিশে[^।]{0,20}(পোকা|মেরে)|ব্রাশ দিয়ে ঘ',
  egg_leaves: 'ডিম[^।]{0,60}(তুলে|সংগ্রহ করে|নষ্ট|ধ্বংস)',
  hand_net: 'হাত ?জাল', perches: '(ডাল|ডালপালা|কঞ্চি)[^।]{0,40}(পুতে|পুঁতে)[^।]*|পাখি[^।]{0,12}বসার',
  light_trap: 'আলো(ক|র)? ?ফাঁদ|আলোর ফাঁদ', sticky_trap: '(হলুদ|আঠালো)[^।]{0,20}ফাঁদ|আঠাযুক্ত বোর্ড', pheromone_trap: 'ফেরোমন',
  ash: 'ছাই', ladybirds: 'লেডিবার্ড', net_cover: 'জাল দিয়ে ঢেকে', bagging: 'ব্যাগিং|ফল[^।]{0,20}(কাগজ|পলিথিন) দিয়ে ঢেকে',
  wire_hole: 'ধাতব তার|গর্ত[^।]{0,15}পোকা মেরে', night_search: 'টর্চ|হারিকেন', trap_crop: 'ফাঁদ (শস্য|ফসল)', dig_cutworm: 'মাটি খু[রড়ড়]ে[^।]{0,20}পোকা', trash_trap: 'আবর্জনা জড়ো', trench: 'প্রতিবন্ধক নালা', termite_nest: 'ঢিবি', termite_trap: '(পাতিল|হাড়ি)[^।]{0,60}(পাট|ধৈঞ্চা)',
  flood_field: 'সেচ দিয়ে[^।]{0,12}ডুবিয়ে|ডুবিয়ে রাখা', wash_plant: 'ধুইয়ে', weekly_pick: 'সপ্তাহে[^।]{0,20}একবার[^।]{0,30}(ডগা|ফল)', pick_bored: 'প্রতিদিন পোকাসহ',
  drainage: 'নিস্ক|নিষ্কা|পানি না জমে|পানি নিকাশ', less_water: 'অতি?রি?ক্ত সেচ না', steady_water: 'পরিমিত সেচ|নিয়মিত সেচ|পরিমিত ও সময়মত', morning_water: 'সকালে সেচ', wet_dry: 'পর্যায়ক্রমে[^।]{0,12}পানি', drain_week: 'পানি বের করে|জমি শুকিয়ে', keep_water: 'পানি ধরে রাখ', no_flood: 'প্লাবন সেচের পরিবর্তে', stop_water: 'সেচ বন্ধ', dry_work: '(ভেজা|ভিজা)[^।]{0,40}(কাজ|না)', loosen: 'গোড়ার মাটি আলগা', mulch: 'মালচিং',
  compost: 'জৈব ?সার|কম্পোস্ট', no_urea: 'অতিরিক্ত (ইউরিয়া|নাইট্রোজেন)|ইউরিয়া সার[^।]{0,30}(বন্ধ|করবেন না)', balanced: 'সুষম|পরিমিত (মাত্রায়|সার)',
  clean: '(ক্ষেত|জমি|বাগান|বরজ|আশ ?পাশ)[^।]{0,45}(পরিস্কার|পরিষ্কার|পরিচ্ছন্ন|পরচ্ছন্ন|পরিছন্ন|অপরিচ্ছন্ন)|আগাছা ?মুক্ত|আগাছা[^।]{0,10}(পরিস্কার|পরিষ্কার|দমন)|পরিচ্ছন্ন চাষ|(গাছ|বাগান) পরিস্কার', tools: 'যন্ত্রপাতি[^।]{0,60}মুক্ত',
  // for the next crop
  clean_seed: '(রোগমুক্ত|ভাইরাসমুক্ত|সুস্থ|সুস্ত|সুস্থ্য|নীরোগ|পোকা মুক্ত)[^।]{0,30}(বীজ|চারা|গাছ)', no_own_seed: '(ক্ষেত|জমি|বাগান) থেকে (বীজ|চারা)[^।]{0,30}না', tolerant: '(রোগ )?(সহনশীল|প্রতিরোধ(ী|ি)?)[^।]{0,30}জাত', spacing: 'দ[ুূ]রত্ব|অতি ঘন করে', early: 'আগাম[^।]{0,25}(বপন|চাষ|রোপ)|বিলম্বে', rotate: 'বার ?বার|শস্য পর্যায়|ছাড়া অন্য ফসল|পরপর', no_ratoon: 'মুড়ি|মুড়ি', deep_plough: '(গভীর|ভালভাবে|উত্তমরুপে)[^।]{0,20}চাষ|মাটি চাষ|চাষ দিয়ে[^।]{0,30}(পোকা|ফেলে|নাড়া)',
  residue: '(কাটার পর|সংগ্রহের পর|সংগ্রহ শেষ|পরিত্য)[^।]{0,70}(পুড়|পুড়|ধ্বংস|নষ্ট|সরি|অপসারণ|মিশিয়)', scout: 'নিয়মিত[^।]{0,20}পরিদর্শন|প্রতিদিন সকালে[^।]{0,20}পরিদর্শন|লক্ষণ দেখা যেতেই', lime: 'ডলোচুন|চুন প্রয়োগ', solarize: 'সোলারাইজেশন',
};
// said in lines that also carry a number: what is mixed is water, neem or soap, not a crop medicine
const NATURAL = { water_jet: '(পরিস্কার|পরিষ্কার) পানি (জোরে )?স্প্রে|^[^।]{0,6}পানি স্প্রে', neem: 'নিম ?(পাতা|বীজ|ের পাতা|ের নির্যাস|বিসিডিন)|নিমের', soap_water: 'সাবান' };
const LATER = new Set(['clean_seed', 'no_own_seed', 'tolerant', 'spacing', 'early', 'rotate', 'no_ratoon', 'deep_plough', 'residue', 'scout', 'lime', 'solarize']);
const NOWISH = new Set(['cut_parts', 'pull_plants', 'fallen', 'hand_kill', 'hand_net', 'light_trap', 'sticky_trap', 'pheromone_trap', 'ash', 'perches']);
for (const k of [...Object.keys(RULES), ...Object.keys(NATURAL), 'feed_lack']) if (!STEPS[k]) throw new Error(`no words for step ${k}`);
const sentences = (lines) => lines.flatMap((l) => n(l).split('।')).map((x) => x.trim()).filter(Boolean);
const stepsIn = (lines) => { const out = []; for (const l of sentences(lines)) { for (const [k, r] of Object.entries(NATURAL)) if (!out.includes(k) && rx(new RegExp(r)).test(l)) out.push(k); if (CHEM.test(l)) continue; for (const [k, r] of Object.entries(RULES)) if (!out.includes(k) && rx(new RegExp(r)).test(l)) out.push(k); } return out; };
const order = (ks) => { const at = [...Object.keys(RULES), ...Object.keys(NATURAL)]; return [...ks].sort((a, b) => at.indexOf(a) - at.indexOf(b)); };

/** The active ingredients a page names: directly, or by a brand that the guide itself explains elsewhere (BRANDS). */
export function medicinesIn(text) {
  const t = n(text).replace(/য়/g, 'য়').normalize('NFC'), out = [];
  for (const [id, a] of Object.entries(ACTIVES)) if (rx(a.on).test(t) || Object.entries(BRANDS).some(([, b]) => b.is === id && rx(b.on).test(t))) out.push(id);
  return out;
}

const guide = await readGuide(), out = {}, left = [], rest = [];
for (const [crop, ids] of Object.entries(GUIDE_CROPS)) {
  const known = CROP_CLASS_NAMES[crop] ?? {}, mine = out[crop] = {};
  for (const e of guide.filter((x) => ids.includes(x.cropId))) {
    const name = n(e.name);
    const p = problemOf(crop, e.name);
    if (p === null) continue;
    if (!p) { left.push(`${crop}: ${name}`); continue; }
    const { id, en, kind, bn } = p;
    const body = e.remedy.length ? e.remedy : e.other, all = [...body, ...e.after, ...e.dont];
    const a = stepsIn(body), b = stepsIn([...e.after, ...e.dont]);
    const now = order(new Set([...a.filter((k) => !LATER.has(k)), ...b.filter((k) => NOWISH.has(k))])), next = order(new Set([...a.filter((k) => LATER.has(k)), ...b])).filter((k) => !now.includes(k));
    if (kind === 'soil' && /deficiency/.test(en) && rx(/(পটাশ|দস্তা|ইউরিয়া|টিএসপি|ফসফ|বোর[নিণ]|জিপসাম|চুন|ক্যালসিয়াম)/).test(n(body.join(' ')))) now.unshift('feed_lack');
    const rec = { page: e.name, cropId: e.cropId, now, next, medicine: medicinesIn(all.join(' ')), chemical: all.some((l) => CHEM.test(n(l))) };
    const have = mine[id];
    if (have) { for (const k of ['now', 'next', 'medicine']) have[k] = [...new Set([...have[k], ...rec[k]])]; continue; } // the same problem on a sister crop's page
    mine[id] = { ...(known[id] ? { model: true } : { bn, en, kind }), ...rec };
    if (!rec.now.length) rest.push(`${crop}/${id}`);
  }
}
// the other official pages: every step's words must be in the kept text
const squeeze = (x) => x.replace(/\s+/g, ' ');
for (const [crop, g] of Object.entries(EXTRA)) for (const [id, x] of Object.entries(g)) {
  const text = squeeze(fs.readFileSync(new URL(`../../.cache/problem_sources/${x.source}.txt`, import.meta.url), 'utf8'));
  for (const q of [x.title, ...Object.values(x.now), ...Object.values(x.next)]) if (!text.includes(squeeze(q))) { console.log(`${crop}/${id}: "${q}" is not in ${x.source}`); process.exitCode = 1; }
  if ((out[crop] ??= {})[id]) continue;
  out[crop][id] = { bn: x.bn, en: x.en, kind: x.kind, page: x.title, now: Object.keys(x.now), next: Object.keys(x.next), medicine: [], chemical: true, from: { bn: SOURCES[x.source].bn, en: SOURCES[x.source].en, url: SOURCES[x.source].url } };
}
for (const [crop, g] of Object.entries(DAE)) for (const [id, x] of Object.entries(g)) {
  const j = JSON.parse(fs.readFileSync(new URL(`../../src/data/knowledge/${x.file}.json`, import.meta.url), 'utf8')), b = (j.entries ?? j).find((y) => y.id === x.id);
  if (!b || out[crop][id]) throw new Error(`${crop}/${id}: no entry ${x.id}, or already there`);
  out[crop][id] = { bn: x.bn, en: x.en, kind: x.kind, page: b.name, now: [], next: [], medicine: medicinesIn(b.control.map((c) => `${c.text} ${c.trade}`).join(' ')), chemical: true, from: { bn: 'কৃষি সম্প্রসারণ অধিদপ্তর (বামিস)', en: 'Department of Agricultural Extension (BAMIS)', url: b.url } };
}
// A page that says nothing for now (or for the next crop) borrows what at least three other crops' pages of the guide agree on for
// this same problem; `sister` marks it, and the card says so. Trees lend to trees only.
const TREES = new Set(['mango', 'guava', 'lemon', 'papaya', 'banana', 'carambola', 'hogplum', 'tea', 'betel']);
for (const part of ['now', 'next']) {
  const seen = {};
  for (const [crop, g] of Object.entries(out)) for (const [id, x] of Object.entries(g)) if (!x.from && x[part].length) ((seen[`${TREES.has(crop)}|${id}`] ??= [])).push(x[part]);
  for (const [crop, g] of Object.entries(out)) for (const [id, x] of Object.entries(g)) {
    const others = seen[`${TREES.has(crop)}|${id}`] ?? [];
    if (x[part].length >= (part === 'now' ? 2 : 1) || others.length < 3) continue;
    const add = [...new Set(others.flat())].filter((k) => !x[part].includes(k) && !(part === 'next' && x.now.includes(k)) && others.filter((o) => o.includes(k)).length * 2 >= others.length).slice(0, 3);
    if (add.length) x[part === 'now' ? 'sisterNow' : 'sisterNext'] = add;
  }
}
if (left.length) { console.log('no name for:', left.join('; ')); process.exitCode = 1; }
fs.writeFileSync(new URL('../../src/data/knowledge/crop_problems.json', import.meta.url), `{\n${Object.entries(out).map(([c, g]) => `"${c}": {\n${Object.entries(g).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n}`).join(',\n')}\n}\n`);
for (const [c, g] of Object.entries(out)) { const all = Object.values(g), full = (p, q) => all.filter((x) => x[p].length + (x[q]?.length ?? 0) >= (p === 'now' ? 2 : 1)).length; const m = Object.keys(CROP_CLASS_NAMES[c] ?? {}).filter((k) => !isHealthyClass(k)).length, add = Object.values(g).filter((x) => !x.model).length; console.log(c.padEnd(12), `model ${m} + guide ${add} = ${m + add}; two or more steps now ${full('now', 'sisterNow')}, next crop ${full('next', 'sisterNext')}, medicine ${all.filter((x) => x.medicine.length).length} of ${all.length}`); }
console.log('no spray-free step for now:', rest.length, rest.join(' '));
