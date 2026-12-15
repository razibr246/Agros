import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPdf14Document } from './pdfReport.js';

test('buildPdf14Document produces valid PDF 1.4 binary structure', () => {
  const pdf = buildPdf14Document({
    title: 'Agros Seed-to-Sale Brief',
    lines: ['Upazila: Godagari', 'Crop: Tomato (Grade A)', 'Shelf Life: 48h'],
  });
  assert.ok(pdf.startsWith('%PDF-1.4\n'));
  assert.match(pdf, /\/Type \/Catalog/);
  assert.match(pdf, /xref\n0 6/);
  assert.ok(pdf.endsWith('%%EOF\n'));
});
