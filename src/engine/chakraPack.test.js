import test from 'node:test';
import assert from 'node:assert/strict';
import { lighten, shrink, sectionOrder, packData, digest, isTold, leanSystem, packMessages } from './chakraPack.js';
import { APP_DATA_MARK } from './chakraLimits.js';
import { chatMemory } from './chatMemory.js';

const RULE = '\n\nশুধু প্রমিত বাংলাদেশি বাংলায় উত্তর দিন';
const data = { farmer: { name: { bn: 'করিম', en: 'Karim' } }, plan: { crop: { bn: 'বোরো', en: 'Boro' } }, today: { water: { color: 'GREEN' }, weather: { rainNext3: 12.3456 } }, requests: [],
  crop_problems: { boro: Array.from({ length: 40 }, (_, i) => ({ key: `p${i}`, name: { bn: `রোগ ${i}`, en: `Problem ${i}` }, looksLike: 'পাতায় দাগ '.repeat(8) })) }, price_seasons: { potato: { low: 'Mar', high: 'Nov' } },
  rag_context: Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, bn: 'ক'.repeat(900), en: 'k'.repeat(900) })) };
const chat = (n) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: i === 0 ? 'উত্তরের জমিটা আমি বর্গা নিয়েছি, মালিক ঢাকায় থাকেন' : i % 2 ? `উত্তর ${i}` : `প্রশ্ন ${i} কী?` }));
const turn = (q) => ({ role: 'user', content: `${q}${APP_DATA_MARK}${JSON.stringify(data)}${RULE}` });
const dataOf = (m) => JSON.parse(m.content.split(APP_DATA_MARK)[1].split('\n\n')[0]);

test('the data goes in one language, short and still true', () => {
  const d = lighten(data, 'bn');
  assert.deepEqual([d.farmer.name, d.today.weather.rainNext3, 'requests' in d, 'en' in d.rag_context[0]], ['করিম', 12.35, false, false]);
  assert.equal(lighten({ bn: '', en: 'x' }, 'bn'), 'x');
  assert.equal(lighten(0, 'bn'), 0); assert.equal(lighten(false, 'bn'), false); // "no rain" and "not live" are facts, not gaps
});

test('a value is cut at its own edges and never passes its room', () => {
  for (const room of [30, 60, 200, 900, 3000]) { const v = shrink(data, room); if (v !== undefined) assert.ok(JSON.stringify(v).length <= room, `${room}`); }
  assert.deepEqual(shrink([1, 2, 3], 6), [1, 2]);
  assert.ok(JSON.stringify(shrink('"\n'.repeat(200), 100)).length <= 100, 'escapes are counted');
});

test('what the question is about comes first', () => {
  assert.equal(sectionOrder(data, 'আলুর দাম কবে বাড়ে?')[0], 'today');
  assert.ok(sectionOrder(data, 'আলুর দাম কবে বাড়ে?').indexOf('price_seasons') < sectionOrder(data, 'আলুর দাম কবে বাড়ে?').indexOf('crop_problems'));
  assert.ok(sectionOrder(data, 'পাতায় দাগ কেন?').indexOf('crop_problems') < sectionOrder(data, 'পাতায় দাগ কেন?').indexOf('price_seasons'));
  const small = packData(data, 'আজ সেচ দেব?', 1500, 'bn');
  assert.ok(small.today && small.farmer && JSON.stringify(small).length <= 1500);
  assert.ok(small.not_shown_for_lack_of_room?.length || Object.keys(small).length >= 6);
});

test('a small copy keeps the question, today, the newest turns and what the person told at the start', () => {
  const sys = { role: 'system', content: 'S'.repeat(500) }, list = [sys, ...chat(40), turn('আজ সেচ দেব?')];
  for (const max of [3000, 5000, 9000]) {
    const p = packMessages(list, max), last = p.at(-1).content;
    assert.ok(p.reduce((s, m) => s + m.content.length, 0) <= max, `${max}`);
    assert.ok(last.includes('আজ সেচ দেব?') && last.endsWith(RULE));
    assert.equal(dataOf(p.at(-1)).today.water.color, 'GREEN');
    assert.ok(last.includes('বর্গা'), 'the first thing they told is in the digest');
    assert.equal(p.at(-2).content, 'উত্তর 39');
    assert.equal(p[1].role, 'user');
  }
  const big = packMessages(list, 1e6); assert.deepEqual(big, list); assert.notEqual(big, list);
});

test('a retry keeps the data and the note, and a chat without app data is left to the plain cut', () => {
  const p = packMessages([{ role: 'system', content: 'S' }, ...chat(10), turn('আজ সেচ দেব?'), { role: 'assistant', content: '{"reply":"x"}' }, { role: 'user', content: 'Your answer failed the checks' }], 4000);
  assert.equal(p.at(-1).content, 'Your answer failed the checks');
  assert.equal(dataOf(p.at(-3)).today.water.color, 'GREEN');
  assert.equal(packMessages([{ role: 'user', content: 'x'.repeat(900) }], 100), null);
});

test('told facts are told apart from questions, and go with another chat too', () => {
  assert.ok(isTold('আমার উত্তরের জমিটা বর্গা নেওয়া') && isTold('I planted my potatoes on 5 December'));
  assert.ok(!isTold('আমার জমিতে সেচ লাগবে কি') && !isTold('ঠিক আছে') && !isTold('Should I water my field'));
  const h = [{ id: '1', who: 'user', text: 'আমার উত্তরের জমিটা বর্গা নেওয়া' }, { id: '2', who: 'bot', text: 'ঠিক আছে' }, { id: '3', who: 'user', text: 'আজ বৃষ্টি হবে কি?' }];
  assert.deepEqual(chatMemory(h).told, ['আমার উত্তরের জমিটা বর্গা নেওয়া']);
  assert.ok(digest(chat(60), 'x', 300).includes('বর্গা'));
});

test('no safety rule leaves the short instructions', () => {
  const t = ['- In English, speak British', '- In Bangla, speak warmly', '- For a disease or pest, say only field steps', '- Farmer problems: never a dose of your own', '- For an officer: asked_farmer', '- Crop photos: level'].join('\n');
  const l = leanSystem(t, { lang: 'bn', data: { today: 1 } });
  assert.match(l, /only field steps/); assert.match(l, /never a dose/); assert.match(l, /In Bangla/);
  assert.doesNotMatch(l, /In English|For an officer|Crop photos/);
  assert.match(leanSystem(t, { lang: 'en', data: { area: {}, crop_doctor_last: {} } }), /For an officer[\s\S]*Crop photos/);
});

test('a chat too long for a free key keeps the question, the newest turns, and what was told at the start', async () => {
  const { longChat } = await import('./chakraPack.js'), { APP_DATA_MARK, estTokens } = await import('./chakraLimits.js');
  const u = (t) => ({ role: 'user', parts: [{ text: t }] }), b = (t) => ({ role: 'model', parts: [{ text: t }] });
  const c = [u('আমার উত্তরের জমির নাম শাপলা ভিটা'), b('ঠিক আছে'), ...Array.from({ length: 600 }, (_, i) => (i % 2 ? b : u)(`${i} ${'গাছ সবুজ আছে '.repeat(60)}`)), u(`উত্তরের জমির নাম কী?${APP_DATA_MARK}{"today":1}\n\nrule`)];
  const out = longChat(c, 60_000), text = out.at(-1).parts[0].text;
  assert.ok(out.reduce((n, x) => n + estTokens(x.parts[0].text), 0) <= 60_000);
  assert.match(text, /শাপলা ভিটা/); assert.ok(text.endsWith('\n\nrule') && text.includes('{"today":1}'));
  assert.equal(out[0].role, 'user'); assert.equal(out.at(-2), c.at(-2));
  assert.equal(longChat(c, 10_000_000), c, 'a chat that fits goes as it is');
});
