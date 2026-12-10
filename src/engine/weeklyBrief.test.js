// The weekly brief's facts and source rules (src/engine/weeklyBrief.js), on the Agros tools' real results.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numbersIn, factsFor, checkBrief, briefRetryNote, footnotes, toAscii } from './weeklyBrief.js';
import { TOOLS } from './agrosTools.js';

const T = Object.fromEntries(TOOLS.map((t) => [t.name, t]));
const NOW = Date.parse('2026-12-10T06:00:00Z');
const rice = T.list_dae_problems.run({ crop: 'rice' });
const prices = T.get_dhaka_market_prices.run({ item: 'potato' }, { now: NOW });
const facts = [
  ...factsFor('list_dae_problems', { crop: 'rice' }, rice),
  ...factsFor('get_dhaka_market_prices', { item: 'potato' }, prices),
  ...factsFor('get_dae_control', { crop: 'rice', name: 'blast' }, T.get_dae_control.run({ crop: 'rice', name: 'ব্লাস্ট' })),
];
const fact = (id) => facts.find((f) => f.id === id);

test('numbers: English and Bangla digits, thousands, decimals; list numbering, ids and citations left out', () => {
  assert.equal(toAscii('৪৭.৫'), '47.5');
  assert.deepEqual(numbersIn('Onion ৪৭.৫ Tk, rice 1,250 kg').map((n) => n.value), [47.5, 1250]);
  assert.deepEqual(numbersIn('1. Onion is 51 [f:price-onion-2]\n2) Rice').map((n) => n.value), [51]);
  assert.deepEqual(numbersIn('rule R1_RAIN_OFFSET and BRRI dhan29').map((n) => n.value), []);
});

test('facts carry the tool\'s exact count, unit, scope and the price-age warning', () => {
  const n = rice.withText.length;
  assert.match(fact('dae-rice').text, new RegExp(`text advice for ${n} diseases`));
  assert.match(fact('price-potato').text, /Tk\/kg, Dhaka city retail/);
  if (prices.current === false) assert.match(fact('price-age').text, new RegExp(`${prices.ageDays} days old`));
  assert.ok(fact(facts.find((f) => f.id.startsWith('ctl-')).id).url.startsWith('https://www.bamis.gov.bd/'));
  assert.equal(factsFor('get_harvest_record', { crop: 'nothing' }, { found: false })[0].id, 'none-get-harvest-record-0');
});

test('a correct, cited brief passes', () => {
  const n = rice.withText.length, p = prices.items[0];
  const age = prices.current === false ? ' [f:price-age]' : '';
  const c = checkBrief({ brief: `Rice: DAE gives text advice for ${n} problems [f:dae-rice].\nPotato ${p.price} Tk/kg in Dhaka, ${p.pctWeek}% on the week [f:price-potato]${age}.`, facts });
  assert.deepEqual(c.problems, []);
});

test('the live failure: a wrong count that appears elsewhere in the results is caught', () => {
  // the first live draft said 15 where the tool said 22; 15 sits elsewhere in the results, so a whole-results check missed it
  const wrong = rice.withText.length - 7;
  const c = checkBrief({ brief: `Rice: DAE gives text advice for ${wrong} problems [f:dae-rice].`, facts });
  assert.deepEqual(c.problems.map((p) => [p.id, p.value]), [['WB1_UNSOURCED_NUMBER', String(wrong)]]);
  assert.match(briefRetryNote(c.problems), new RegExp(`"${wrong}"`));
});

test('a number with no citation, an invented id, an invented dose and missing price age are all caught', () => {
  assert.deepEqual(checkBrief({ brief: 'Potato is 26 Tk.', facts }).problems.map((p) => p.id), ['WB1_UNSOURCED_NUMBER']);
  assert.deepEqual(checkBrief({ brief: 'See [f:made-up].', facts }).problems.map((p) => p.id), ['WB4_UNKNOWN_FACT']);
  const ctl = facts.find((f) => f.id.startsWith('ctl-')).id;
  assert.ok(checkBrief({ brief: `Spray 2 ml per litre [f:${ctl}].`, facts }).problems.some((p) => p.value === '2'), 'DAE says 0.6 g or 1 ml, not 2');
  if (prices.current === false) assert.deepEqual(checkBrief({ brief: `Potato ${prices.items[0].price} Tk/kg [f:price-potato].`, facts }).problems.map((p) => p.id), ['WB5_PRICE_AGE']);
});

test('no tools, or no text, never passes', () => {
  assert.deepEqual(checkBrief({ brief: 'All is well this week.', facts: [], toolCalls: 0 }).problems.map((p) => p.id), ['WB2_NO_TOOLS']);
  assert.deepEqual(checkBrief({ brief: '  ', facts }).problems.map((p) => p.id), ['WB3_EMPTY']);
});

test('footnotes: citations become numbers in order, each with its fact and link', () => {
  const f = footnotes('A [f:dae-rice]. B [f:price-potato] and again [f:dae-rice]. C [f:nope].', facts);
  assert.equal(f.text, 'A [1]. B [2] and again [1]. C .');
  assert.deepEqual(f.notes.map((x) => x.id), ['dae-rice', 'price-potato']);
});

test('citations as a model writes them in Bangla: [ফ:id] and grouped ids still count, unknown ids still fail', () => {
  const p = prices.items[0], n = rice.withText.length;
  const age = prices.current === false ? ', f:price-age' : '';
  const c = checkBrief({ brief: `চাল: ${n}টি রোগ ও পোকার লিখিত পরামর্শ [ফ:dae-rice]।\nআলু ${p.price} টাকা/কেজি [ফ:price-potato${age}]।`, facts });
  assert.deepEqual(c.problems, []);
  assert.deepEqual(checkBrief({ brief: 'দেখুন [ফ:dae-rice, f:made-up]।', facts }).problems.map((x) => x.id), ['WB4_UNKNOWN_FACT']);
  assert.equal(footnotes('ক [ফ:dae-rice, f:price-potato]।', facts).text, 'ক [1][2]।');
});
