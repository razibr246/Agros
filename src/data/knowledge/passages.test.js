// The cited passages are well formed, and each one reaches the agent's knowledge base with its citation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PASSAGES, CHECKED, citeLabel } from './passages.js';

const kb = JSON.parse(readFileSync(new URL('../models/chakra_knowledge_base.json', import.meta.url)));

test('every passage names its source, where in it, and how it was read', () => {
  assert.match(CHECKED, /^\d{4}-\d{2}-\d{2}$/);
  const ids = new Set();
  for (const p of PASSAGES) {
    assert.match(p.id, /^[a-z0-9][a-z0-9-]*$/, p.id);
    assert.ok(!ids.has(p.id), `duplicate ${p.id}`); ids.add(p.id);
    for (const k of ['topic', 'org', 'title', 'authors', 'year', 'url', 'quote', 'via']) assert.ok(p[k], `${p.id}: ${k}`);
    assert.ok(p.page != null || p.section, `${p.id}: a page or a section`);
    assert.ok(['html', 'pdf text', 'scanned page read by eye'].includes(p.via), `${p.id}: via`);
    assert.ok(p.crops.length && p.hazards.length, `${p.id}: tags`);
    assert.equal(p.reviewedBy ?? null, null, `${p.id}: set reviewedBy only after a person checks the source`);
    assert.doesNotMatch(p.quote, /\d+(\.\d+)?\s*(ml|g)\s*(per|\/)\s*(litre|liter|l)\b/i, `${p.id}: no pesticide doses`);
    assert.ok(citeLabel(p).startsWith(`${p.org} ${p.year}, `));
  }
});

test('the knowledge base holds every passage, cited, with the quote word for word', () => {
  // DAE's BAMIS pages are cited too (ids bamis-…, src/engine/diseaseControl.js); this test is about passages.js
  const cited = kb.rag.chunks.filter((c) => c.type === 'cited' && !String(c.meta?.cite?.id).startsWith('bamis'));
  assert.equal(cited.length, PASSAGES.length, 'rerun npm run train:chakra');
  for (const p of PASSAGES) {
    const c = cited.find((x) => x.meta?.cite?.id === p.id);
    assert.ok(c, `${p.id} missing; rerun npm run train:chakra`);
    assert.equal(c.en, p.quote.trim());
    assert.equal(c.meta.cite.page, p.page);
  }
});
