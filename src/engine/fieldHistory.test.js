import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PAST_Q, askedYears, greenYears, weatherYears, fertiliserPlan, fertiliserSay, fieldMemory, historySay, cropsSaid } from './fieldHistory.js';
import { calculateBarcFrg2024 } from './barcFrg2024.js';
import { makeClimate } from './climate.js';
import { searchRAG, mayRead } from './chakraLLM.js';

const clim = JSON.parse(readFileSync(new URL('../data/climate/climate_dhamrai.json', import.meta.url), 'utf8')), id = 'DHM-CH-0142';
const f = { id, name: { bn: 'পূবের জমি', en: 'East field' }, dec: 54, tested: false, lastCrop: { bn: 'সরিষা', en: 'Mustard' } };

test('the years and the crops a person names are understood in both languages', () => {
  assert.deepEqual(askedYears('দুই বছর আগে এই জমিতে কী ছিল', 2026), [2024]);
  assert.deepEqual(askedYears('২০১৯ সালে আর গত বছর', 2026), [2019, 2025]);
  assert.deepEqual(askedYears('what grew here 25 years ago', 2026), [2001]);
  assert.deepEqual(askedYears('৫৪ শতাংশ জমি', 2026), []);
  assert.ok(PAST_Q.test('২৫ বছরের রেকর্ড কী বলে') && PAST_Q.test('what was here last year') && !PAST_Q.test('আজ বৃষ্টি হবে?'));
  assert.deepEqual(cropsSaid('বোরো ধানে কত সার লাগবে'), ['boro']);
});

test('a field has every winter since 2001, and nothing in them names a crop', () => {
  const g = greenYears(id, 'dhamrai', { full: true });
  assert.ok(g.from === 2001 && g.winters.length === g.to - g.from + 1);
  assert.ok(greenYears(id, 'dhamrai', { years: [2004] }).winters.some((w) => w.year === 2004));
  assert.ok(g.a_generation_ago.winters.length);
  assert.doesNotMatch(JSON.stringify(g), /boro|mustard|wheat|ধান|সরিষা/i);
  assert.equal(greenYears('NO-SUCH', 'dhamrai'), null);
});

test('hot days are compared with years on the same side of the 2017 change, rain comes from the steady satellite record', () => {
  const w = weatherYears(clim, { full: true });
  assert.ok(w.years.length >= 24 && w.years.every((y) => y.rain_mm > 500 && y.rain_mm < 4500));
  const a = w.years.find((y) => y.year === 2010).usual_hot_days_then, b = w.years.find((y) => y.year === 2020).usual_hot_days_then;
  assert.notEqual(a, b);
  const y = w.years.find((x) => x.year === 2017), sum = clim.prec_imerg.reduce((t, p, i) => (new Date(Date.parse(clim.start) + i * 864e5).getUTCFullYear() === 2017 ? t + p : t), 0);
  assert.equal(y.rain_mm, Math.round(sum));
  assert.equal(weatherYears({ start: '2001-01-01', tmax: [1], tmin: [1], prec: [1] }), null);
});

test('the fertiliser is the BARC guide for the field’s own size, its splits add up and carry dates only with a planting day', () => {
  const p = fertiliserPlan({ crop: 'boro', areaDec: 54, plant: Date.UTC(2027, 0, 10) }), k = calculateBarcFrg2024({ cropId: 'boro', area: 54, unit: 'decimal' }).fertilizersKg;
  assert.ok(Math.abs(p.whole_season_kg.urea - k.urea) < 0.06);
  assert.ok(Math.abs(p.urea_top_dressing.reduce((a, x) => a + x.kg, 0) - k.urea) < 0.3);
  assert.deepEqual([p.urea_top_dressing[0].from, p.urea_top_dressing[0].to], ['2027-01-25', '2027-01-30']);
  assert.equal(fertiliserPlan({ crop: 'boro', areaDec: 54 }).urea_top_dressing[0].from, undefined);
  assert.equal(fertiliserPlan({ crop: 'potato', areaDec: 54 }), null, 'no norm, no number');
});

test('what a turn carries stays small unless the past is asked for, and says what nobody wrote down', () => {
  const x = { f, upazilaId: 'dhamrai', clim, plan: { crop: 'mustard', plant: Date.UTC(2026, 10, 5) }, thisYear: 2026, lang: 'bn' };
  const short = fieldMemory('সার কত দেব', x), long = fieldMemory('২৫ বছরের ইতিহাস বলো', x);
  assert.ok(JSON.stringify(short).length < 6500 && JSON.stringify(long).length < 14_000);
  assert.ok(long.weather_years.years.length > 20 && short.weather_years.years.length <= 4);
  assert.match(short.not_known, /never written down/);
  assert.equal(short.fertiliser.length, 1);
  assert.equal(fieldMemory('x', { ...x, f: null }), null);
  const say = historySay({ name: f.name, green: greenYears(id, 'dhamrai', { years: [2024] }), weather: weatherYears(clim, { years: [2024] }), lastCrop: f.lastCrop, years: [2024] });
  assert.match(say.bn, /২০২৪ সালের শীতে/); assert.match(say.bn, /লেখা নেই/); assert.doesNotMatch(say.bn, /[0-9]/);
});

test('the app’s climate object reads the same as the file, and the ready sentence names the driest year with its rain', () => {
  const w = weatherYears(makeClimate(clim), { full: true });
  assert.deepEqual(w, weatherYears(clim, { full: true }));
  assert.ok(w.in_words.en.includes(`${w.driest.year}, with ${w.driest.rain_mm.toLocaleString('en-US')} mm`));
  assert.doesNotMatch(w.in_words.bn, /[0-9]/);
  assert.match(fertiliserPlan({ crop: 'boro', areaDec: 54 }).in_words.bn, /বিএআরসি/);
});

test('a registered field is found only by its own farmer or an officer of its upazila', () => {
  const seen = (who) => searchRAG('রাজিব মিয়ার জমি', { topK: 20, threshold: 0, allow: mayRead(who) }).filter((h) => h.type === 'parcel');
  assert.ok(seen({ farmerId: 'RAZIB' }).length && seen({ farmerId: 'RAZIB' }).every((h) => h.metadata.owner === 'RAZIB'));
  assert.ok(seen({ upazilaId: 'godagari' }).every((h) => h.metadata.upazila === 'godagari'));
  assert.equal(seen({}).length, 0);
  assert.equal(seen(undefined).length, 0);
});

test('a question on one year carries that year alone, a span every year of it, and no year at all the whole record', () => {
  const x = { f, upazilaId: 'dhamrai', clim, thisYear: 2026, lang: 'bn' }, of = (q) => { const m = fieldMemory(q, x); return [m.weather_years.years.map((y) => y.year), m.green_years.winters.map((y) => y.year)]; };
  assert.deepEqual(of('দুই বছর আগে কী অবস্থা ছিল'), [[2024], [2024]]);
  assert.deepEqual(of('২০১০ থেকে ২০১২ সালে কেমন ছিল')[0], [2010, 2011, 2012]);
  assert.ok(of('২৫ বছরের ইতিহাস বলো')[0].length > 20);
});

test('the fertiliser is said without any AI only when it is asked for and the guide has a figure', () => {
  const x = { f, upazilaId: 'dhamrai', clim, thisYear: 2026, lang: 'bn' }, say = (q) => fertiliserSay(q, fieldMemory(q, x));
  assert.match(say('বোরো করলে কত সার লাগবে, কখন দেব?'), /পূবের জমি.*বিএআরসি.*মাটি পরীক্ষা নয়/);
  assert.equal(say('বোরো কবে লাগাব?'), null);
  assert.equal(say('আলুতে কত সার লাগবে?'), null);
});
