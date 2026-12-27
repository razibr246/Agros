// The cited passages are well formed, and each one reaches the agent's knowledge base with its citation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PASSAGES, CHECKED, citeLabel } from './passages.js';
import { ACTIVES, BRANDS, NEVER } from './medicines.js';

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

test('pathogen_structures.json maps every RCSB PDB entry to a real tnau_diseases.json entry', () => {
  const struct = JSON.parse(readFileSync(new URL('./pathogen_structures.json', import.meta.url)));
  const tnau = JSON.parse(readFileSync(new URL('./tnau_diseases.json', import.meta.url)));
  const validIds = new Set(tnau.entries.map((e) => e.id));
  assert.ok(struct.entries.length >= 3);
  for (const e of struct.entries) {
    assert.match(e.pdbId, /^[0-9][A-Z0-9]{3}$/);
    assert.ok(validIds.has(e.diseaseKey), `unknown diseaseKey ${e.diseaseKey}`);
    assert.ok(e.resolutionAngstrom > 0 && e.resolutionAngstrom < 10);
    assert.equal(e.url, `https://www.rcsb.org/structure/${e.pdbId}`);
    assert.ok(e.citation?.doi);
  }
});

test('docs/SCIENCE_OVERVIEW.md counts match live repository data', () => {
  const md = readFileSync(new URL('../../../docs/SCIENCE_OVERVIEW.md', import.meta.url), 'utf8');
  const struct = JSON.parse(readFileSync(new URL('./pathogen_structures.json', import.meta.url)));
  const tnau = JSON.parse(readFileSync(new URL('./tnau_diseases.json', import.meta.url)));
  const fungicides = Object.values(ACTIVES).filter((a) => a.kind === 'fungicide').length;
  const insecticides = Object.values(ACTIVES).filter((a) => a.kind === 'insecticide').length;
  const reviewed = PASSAGES.filter((p) => p.reviewedBy != null).length;

  assert.ok(md.includes(`**${PASSAGES.length}** verbatim passages (\`${reviewed}\` human-reviewed)`), 'passages count drift');
  assert.ok(md.includes(`**${struct.entries.length}** RCSB PDB X-ray structures (\`${tnau.entries.length}\` TNAU disease entries)`), 'PDB/TNAU count drift');
  assert.ok(md.includes(`**${Object.keys(ACTIVES).length}** allowed active ingredients (\`${fungicides}\` fungicides, \`${insecticides}\` insecticides)`), 'actives count drift');
  assert.ok(md.includes(`**${BRANDS.length}** brand regexes`), 'brands count drift');
  assert.ok(md.includes(`**${NEVER.length}** \`NEVER\` excluded chemicals`), 'NEVER count drift');
});
