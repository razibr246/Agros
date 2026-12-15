// The browser's brief facts must be word for word the facts the brief agent gets from the Agros tools.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS } from './agrosTools.js';
import { factsFor, briefCrops, briefCropName, checkBrief } from './weeklyBrief.js';
import { briefFacts, factSheet, toolResults, briefAsText, PRICE_ITEMS } from './briefPreview.js';

const NOW = Date.parse('2026-12-14T06:00:00Z');
const run = (name, args) => TOOLS.find((t) => t.name === name).run(args, { now: NOW });

test('each section is the same fact the agent tool gives, in both languages', () => {
  for (const lang of ['en', 'bn']) {
    for (const crop of ['rice', 'potato', 'jute', 'lentil']) {
      const [g] = briefFacts([crop], { lang, now: NOW });
      assert.deepEqual(g.sections.protection, factsFor('list_dae_problems', { crop }, run('list_dae_problems', { crop }), { lang }), `${crop} DAE`);
      const h = run('get_harvest_record', { crop });
      if (h.found) assert.deepEqual(g.sections.harvest, factsFor('get_harvest_record', { crop }, h, { lang }), `${crop} harvest`);
      const q = briefCropName(crop, 'en');
      const sup = run('find_support_programmes', { query: q });
      assert.deepEqual(g.sections.support, sup.matches.length ? factsFor('find_support_programmes', { query: q }, sup, { lang }) : [], `${crop} support`);
      // prices: the tool filtered to this crop's DAM items gives the same facts
      const all = run('get_dhaka_market_prices', {});
      const mine = { ...all, items: all.items.filter((x) => (PRICE_ITEMS[crop] ?? []).includes(x.key)) };
      assert.deepEqual(g.sections.prices, mine.items.length ? factsFor('get_dhaka_market_prices', { item: crop }, mine, { lang }) : [], `${crop} prices`);
    }
  }
});

test('every crop the page offers has DAE facts, and old prices carry their warning', () => {
  for (const { crop, problems } of briefCrops()) {
    const [g] = briefFacts([crop], { now: NOW });
    assert.ok(g.sections.protection.length >= 1, crop);
    assert.ok(g.glance.problems + g.glance.pictureOnly >= 1 || problems >= 1, crop);
  }
  const r = toolResults('rice', { now: NOW });
  assert.equal(r.prices.current, false);
  assert.ok(briefFacts(['rice'], { now: NOW })[0].sections.prices.some((f) => f.id === 'price-age'));
});

test('the fact sheet passes the brief checks: every number sourced on its line, prices with their age', () => {
  for (const lang of ['en', 'bn']) {
    const groups = briefFacts(['rice', 'potato', 'wheat'], { lang, now: NOW });
    const sheet = factSheet(groups, lang);
    // turn [n] back into [f:id] and run the agent's own checker on it
    const byN = new Map(sheet.notes.map((x) => [x.n, x.id]));
    const brief = sheet.text.replace(/\[(\d+)\]/g, (_m, n) => `[f:${byN.get(Number(n))}]`);
    const facts = groups.flatMap((g) => Object.values(g.sections).flat());
    const res = checkBrief({ brief, facts, toolCalls: 4, lang });
    assert.deepEqual(res.problems.filter((p) => p.level !== 'note'), [], `${lang}: ${JSON.stringify(res.problems)}`);
    assert.equal(new Set(sheet.notes.map((x) => x.id)).size, sheet.notes.length, 'each source once');
  }
});

test('the copy text keeps every source with its link', () => {
  const sheet = factSheet(briefFacts(['rice'], { now: NOW }), 'en');
  const t = briefAsText({ title: 'Weekly brief', ...sheet }, 'en');
  for (const x of sheet.notes) assert.ok(t.includes(`[${x.n}] ${x.text}`));
});
