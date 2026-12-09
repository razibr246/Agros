import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { controlFor, entriesFor, imageOnly } from './diseaseControl.js';

const BAMIS = JSON.parse(readFileSync(new URL('../data/knowledge/bamis_diseases.json', import.meta.url)));
const src = readFileSync(new URL('./diseaseControl.js', import.meta.url), 'utf8');

test('every entry is the DAE page\'s text with its URL, unreviewed until a person checks it', () => {
  assert.ok(BAMIS.entries.length >= 50);
  for (const e of BAMIS.entries) {
    assert.match(e.url, /^https:\/\/www\.bamis\.gov\.bd\/diseases\/1\/all\/\d+$/);
    assert.equal(e.reviewedBy, null);
    assert.ok(e.name && (e.weather || e.control.length || e.stage), e.id);
    for (const c of e.control) assert.doesNotMatch(c.text, /সাধার[ণন] নাম|\(ট্রেড\)/, `${e.id}: a table header leaked in`);
  }
});

test('a model label maps to the DAE entry and returns its words untouched', () => {
  const a = controlFor('rice', 'sheath_blight', { season: 'aman' });
  assert.equal(a.crop, 'rice_aman');
  assert.equal(a.name, 'খোল পোড়া');
  const page = BAMIS.entries.find((e) => e.id === a.id);
  assert.deepEqual(a.control, page.control);
  assert.equal(a.quoted, true);
  assert.deepEqual(a.tags, ['RECORD']);
  // case, spaces and the Bangla name all find the same entry
  assert.equal(controlFor('rice', 'Sheath Blight', { season: 'aman' }).id, a.id);
  assert.equal(controlFor('rice', 'খোল পোড়া', { season: 'aman' }).id, a.id);
});

test('rice without a season uses the general rice page; black gram shares the mung bean page', () => {
  assert.equal(controlFor('rice', 'brown_spot').crop, 'rice');
  assert.equal(controlFor('rice', 'brown_spot', { season: 'boro' }).crop, 'rice_boro');
  assert.equal(controlFor('blackgram', 'powdery_mildew').crop, 'mungbean');
  assert.equal(entriesFor('rice', { season: 'monsoon' })[0].crop, 'rice');
});

test('no DAE text means null, never invented advice', () => {
  assert.equal(controlFor('potato', 'Virus'), null);         // a broad class, no single DAE entry
  assert.equal(controlFor('tomato', 'late_blight'), null);   // the tomato page is pictures only
  assert.ok(imageOnly('tomato').some((x) => x.name === 'লেট ব্লাইট'));
  assert.equal(controlFor('wheat', 'healthy'), null);
});

test('every alias points at a disease DAE lists for that crop', () => {
  const names = new Set([...BAMIS.entries, ...BAMIS.imageOnly].map((e) => `${e.crop.replace(/_(aus|aman|boro)$/, '')}|${e.name}`));
  for (const m of src.matchAll(/^\s{2}(\w+): \{([\s\S]*?)\n?\s*\},?$/gm)) {
    for (const [, bn] of m[2].matchAll(/'([^']+)'/g)) {
      if (/[ঀ-৿]/.test(bn)) assert.ok(names.has(`${m[1]}|${bn}`), `${m[1]}: ${bn}`);
    }
  }
});
