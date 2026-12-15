// The facts behind a weekly upazila brief, worked out in the browser before (or without) the AI. Pure.
//
// It reads the same committed sources as the four Agros tools the brief agent uses (agrosTools.js: list_dae_problems,
// get_dhaka_market_prices, get_harvest_record, find_support_programmes) and words them through the same factsFor(), so
// a fact here is word for word the fact the agent is given (a test holds them equal). It does not import agrosTools.js
// itself: that would pull the 507-upazila map file into the officer page for a tool the brief never uses.
//
// factSheet() lays the facts out as a brief with no AI wording at all: the same five sections and [n] sources as the
// agent's draft, so the officer has something sound to check and approve when the AI is off or fails.
import MARKET from '../data/market/market_dhaka.json' with { type: 'json' };
import HARVEST from '../data/models/harvest_model.json' with { type: 'json' };
import { BD_SUPPORT, CHECKED as SUPPORT_CHECKED } from '../data/support/bd_support.js';
import { entriesFor, imageOnly, BAMIS_FETCHED } from './diseaseControl.js';
import { harvestBrief } from './harvestRecords.js';
import { askSupport } from './support.js';
import { factsFor, briefCropName } from './weeklyBrief.js';

const DAY = 864e5;
// Which DAM Dhaka items stand for a crop. Crops DAM does not price in that report (jute, maize ...) have none.
export const PRICE_ITEMS = { rice: ['rice_coarse', 'rice_medium', 'rice_fine'], wheat: ['atta_loose'], lentil: ['lentil_coarse', 'lentil_fine'], mungbean: ['mung'], potato: ['potato'] };

/** The tool answers for one crop, shaped as agrosTools.js returns them. */
export function toolResults(crop, { now = Date.now() } = {}) {
  const dae = { crop, withText: entriesFor(crop).map((e) => ({ id: e.id, kind: e.kind, name: e.name, url: e.url })), pictureOnly: imageOnly(crop).map((x) => ({ name: x.name, url: x.url })), source: 'DAE BAMIS', fetched: BAMIS_FETCHED };
  const keys = PRICE_ITEMS[crop] ?? [];
  const ageDays = Math.floor((now - Date.parse(MARKET.week)) / DAY);
  const prices = { week: MARKET.week, ageDays, current: ageDays <= 14, market: 'Dhaka city retail (four markets)', currency: 'BDT', items: MARKET.items.filter((x) => keys.includes(x.key)), provenance: MARKET.provenance };
  const h = harvestBrief(HARVEST, crop);
  const harvest = h ? { found: true, ...h, scope: 'Bangladesh, national', source: HARVEST.provenance } : { found: false, crop };
  const support = { checked: SUPPORT_CHECKED, matches: askSupport(briefCropName(crop, 'en'), BD_SUPPORT, 3).map((m) => m.p ?? m) };
  return { dae, prices, harvest, support };
}

/** Per crop: the facts in each section, plus the few numbers the page shows on its own. */
export function briefFacts(crops, { lang = 'en', now = Date.now() } = {}) {
  return crops.map((crop) => {
    const r = toolResults(crop, { now });
    const sec = {
      protection: factsFor('list_dae_problems', { crop }, r.dae, { lang }),
      prices: r.prices.items.length ? factsFor('get_dhaka_market_prices', { item: crop }, r.prices, { lang }) : [],
      harvest: r.harvest.found ? factsFor('get_harvest_record', { crop }, r.harvest, { lang }) : [],
      support: r.support.matches.length ? factsFor('find_support_programmes', { query: briefCropName(crop, 'en') }, r.support, { lang }) : [],
    };
    const priceItem = (PRICE_ITEMS[crop] ?? []).map((k) => r.prices.items.find((x) => x.key === k)).find(Boolean);
    return {
      crop, sections: sec,
      glance: {
        problems: r.dae.withText.length, pictureOnly: r.dae.pictureOnly.length,
        price: priceItem ? { tk: priceItem.price, unit: priceItem.unit, pctWeek: priceItem.pctWeek, en: priceItem.en, bn: priceItem.bn } : null,
        priceWeek: r.prices.week, priceAgeDays: r.prices.ageDays, priceCurrent: r.prices.current,
        harvest: r.harvest.found ? { yieldTHa: r.harvest.latest?.yieldTHa, year: r.harvest.latest?.year, good: r.harvest.good, bad: r.harvest.bad, years: r.harvest.years } : null,
        support: r.support.matches.length,
        supportNotRunning: r.support.matches.filter((p) => p.status && p.status !== 'running').length,
      },
    };
  });
}

const HEAD = {
  en: ['Crop protection', 'Market prices', 'Harvest record', 'Support programmes', 'What the office should check by hand'],
  bn: ['ফসল সুরক্ষা', 'বাজারদর', 'ফলনের রেকর্ড', 'সরকারি সহায়তা', 'অফিসে হাতে যা যাচাই করতে হবে'],
};
const CHECKS = {
  en: ['Check today\'s price in the local market before advising a sale.', 'Read the DAE page and the product label before any spray advice.', 'Confirm a programme\'s status with the upazila office before telling farmers about it.'],
  bn: ['বিক্রির পরামর্শের আগে স্থানীয় বাজারে আজকের দাম দেখে নিন।', 'স্প্রে পরামর্শের আগে ডিএই-র পাতা আর বোতলের লেবেল পড়ে নিন।', 'কৃষকদের জানানোর আগে উপজেলা অফিসে কর্মসূচির অবস্থা নিশ্চিত করুন।'],
};

/** A brief made only of the facts (no AI): { text, notes } in the same shape as the API's display, sources numbered
 *  in order of first use. The same fact used for two crops (the price-age warning) is listed once. */
export function factSheet(groups, lang = 'en') {
  const L = lang === 'bn' ? 'bn' : 'en';
  const notes = [];
  const n = (f) => { let x = notes.find((m) => m.id === f.id); if (!x) { x = { n: notes.length + 1, id: f.id, text: f.text, url: f.url }; notes.push(x); } return x.n; };
  const lines = [];
  ['protection', 'prices', 'harvest', 'support'].forEach((k, i) => {
    const facts = groups.flatMap((g) => g.sections[k]);
    lines.push(HEAD[L][i]);
    if (!facts.length) lines.push(L === 'bn' ? '- এই ফসলগুলোর জন্য এই উৎসে কিছু নেই।' : '- Nothing in this source for these crops.');
    const seen = new Set();
    for (const f of facts) { if (seen.has(f.id)) continue; seen.add(f.id); lines.push(`- ${f.text} [${n(f)}]`); }
    lines.push('');
  });
  lines.push(HEAD[L][4]);
  for (const c of CHECKS[L]) lines.push(`- ${c}`);
  return { text: lines.join('\n').trim(), notes };
}

/** Plain text of a brief with its sources, for copying, downloading or printing. */
export function briefAsText({ title, text, notes = [] }, lang = 'en') {
  const src = notes.map((x) => `[${x.n}] ${x.text}${x.url ? ` ${x.url}` : ''}`).join('\n');
  return `${title}\n\n${text}\n\n${lang === 'bn' ? 'উৎস' : 'Sources'}\n${src}\n`;
}
