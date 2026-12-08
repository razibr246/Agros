import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { BOT_IDENTITY, isAllowedBotPath, auditBackendFiles, applyBotEdits, collectSafeAutoFixes, runBotOnce } from './agros_bot.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

test('BOT_IDENTITY and isAllowedBotPath enforce strict backend + guardrail boundaries', () => {
  assert.equal(BOT_IDENTITY.name, 'Agros Bot');
  assert.equal(isAllowedBotPath('api/health.js'), true);
  assert.equal(isAllowedBotPath('api/health.test.js'), true);
  assert.equal(isAllowedBotPath('src/engine/replyCheck.js'), true);
  assert.equal(isAllowedBotPath('src/App.jsx'), false);
  assert.equal(isAllowedBotPath('.github/workflows/agros-bot.yml'), false);
  assert.equal(isAllowedBotPath('api/../package.json'), false);
  assert.equal(isAllowedBotPath('/etc/passwd'), false);
});

test('auditBackendFiles inspects real api/ handlers cleanly and achieves 100/100', () => {
  const report = auditBackendFiles(join(ROOT, 'api'));
  assert.ok(report.filesChecked >= 5);
  assert.equal(report.score, 100);
  assert.equal(report.findings.length, 0);
});

test('collectSafeAutoFixes deterministically adds AbortSignal.timeout to unsafe fetch calls', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agros-bot-fix-'));
  try {
    mkdirSync(join(dir, 'api'), { recursive: true });
    writeFileSync(
      join(dir, 'api/unsafe.js'),
      "export default async function h(req, res) {\n  res.setHeader('Cache-Control', 'no-store');\n  if (req.method !== 'GET') return res.status(405).end();\n  return fetch('https://example.com', { method: 'GET' });\n}\n",
      'utf8',
    );
    const audit = auditBackendFiles(join(dir, 'api'));
    assert.ok(audit.findings.some((f) => f.rule === 'B3_FETCH_TIMEOUT'));
    const edits = collectSafeAutoFixes(dir, audit);
    assert.equal(edits.length, 1);
    const applied = applyBotEdits(dir, edits, () => true);
    assert.equal(applied.applied, true);
    assert.match(readFileSync(join(dir, 'api/unsafe.js'), 'utf8'), /AbortSignal\.timeout\(8000\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('applyBotEdits applies valid edits on pass and rolls back automatically on test failure', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agros-bot-'));
  try {
    mkdirSync(join(dir, 'api'), { recursive: true });
    writeFileSync(join(dir, 'api/sample.js'), 'export const X = 1;\n', 'utf8');

    const failed = applyBotEdits(dir, [{ file: 'api/sample.js', search: 'X = 1', replace: 'X = 2' }], () => false);
    assert.equal(failed.applied, false);
    assert.equal(readFileSync(join(dir, 'api/sample.js'), 'utf8'), 'export const X = 1;\n');

    const passed = applyBotEdits(dir, [{ file: 'api/sample.js', search: 'X = 1', replace: 'X = 2' }], () => true);
    assert.equal(passed.applied, true);
    assert.equal(readFileSync(join(dir, 'api/sample.js'), 'utf8'), 'export const X = 2;\n');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runBotOnce --audit-only runs cleanly against the repository', async () => {
  const res = await runBotOnce(ROOT, { auditOnly: true });
  assert.equal(res.applied, false);
  assert.ok(res.audit.filesChecked >= 5);
});
