import { existsSync, readdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, normalize, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geminiKeys, poolCall } from '../../api/_keypool.js';

export const BOT_IDENTITY = {
  name: 'Agros Bot',
  bnName: 'অ্যাগ্রোস বট',
  email: 'agros-bot@users.noreply.github.com',
  repo: 'https://github.com/razibr246/Agros',
};

const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta/models';
const BOT_MODEL = process.env.AGROS_BOT_MODEL || 'gemini-4-hydrogen';
const ALLOWED_API_FILE_RE = /^(?:api\/[a-zA-Z0-9_-]+(?:\.test)?\.js|src\/engine\/(?:cropDoctor|replyCheck|chakra|landApplication|callnote)(?:\.test)?\.js)$/;

/**
 * Strict path allowlist: Agros Bot may only modify `api/*.js`, `api/*.test.js`,
 * and backend-coupled safety/guardrail engines in `src/engine/`.
 */
export function isAllowedBotPath(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) return false;
  const norm = normalize(relPath).replace(/\\/g, '/').replace(/^\.\//, '');
  if (norm.includes('..') || norm.startsWith('/')) return false;
  return ALLOWED_API_FILE_RE.test(norm);
}

/**
 * Static high-scale & stability audit of `api/*.js` handlers.
 */
export function auditBackendFiles(apiDir) {
  if (!existsSync(apiDir)) return { filesChecked: 0, findings: [], score: 100 };
  const all = readdirSync(apiDir).filter((f) => f.endsWith('.js'));
  const testSet = new Set(all.filter((f) => f.endsWith('.test.js')));
  const handlers = all.filter((f) => !f.endsWith('.test.js') && !f.startsWith('_') && !['_body.js', '_runtime.js'].includes(f));
  const findings = [];

  for (const file of handlers) {
    const src = readFileSync(join(apiDir, file), 'utf8');
    const rel = `api/${file}`;

    if (/export\s+default\s+(?:async\s+)?function/.test(src)) {
      if (!/Cache-Control|no-store/i.test(src)) {
        findings.push({ file: rel, severity: 'medium', rule: 'B1_CACHE_HEADER', detail: 'Handler missing Cache-Control: no-store header.' });
      }
      if (!/req\.method/.test(src) || !/405/.test(src)) {
        findings.push({ file: rel, severity: 'medium', rule: 'B2_METHOD_GUARD', detail: 'Handler missing explicit HTTP method check with 405 response.' });
      }
    }

    if (/\bfetch\s*\(/.test(src) && !/AbortSignal\.timeout|signal\s*[:,}]/.test(src)) {
      findings.push({ file: rel, severity: 'high', rule: 'B3_FETCH_TIMEOUT', detail: 'External fetch() call missing AbortSignal.timeout / AbortController signal.' });
    }

    if (/gemini-(?:1\.5|2\.0|2\.5)-|gemini-3\.8-flash(?=["'`])/.test(src)) {
      findings.push({ file: rel, severity: 'medium', rule: 'B4_LEGACY_GEMINI_MODEL', detail: 'Uses legacy Gemini model identifier instead of Gemini 4.' });
    }

    const expectedTest = file.replace(/\.js$/, '.test.js');
    if (!testSet.has(expectedTest) && !['messages.js', 'plans.js'].includes(file)) {
      findings.push({ file: rel, severity: 'low', rule: 'B5_MISSING_TEST', detail: `No dedicated unit test file api/${expectedTest} found.` });
    }
  }

  const penalty = findings.reduce((sum, f) => sum + (f.severity === 'high' ? 15 : f.severity === 'medium' ? 8 : 3), 0);
  return {
    filesChecked: handlers.length,
    findings,
    score: Math.max(0, 100 - penalty),
  };
}

/**
 * Safely apply validated edits inside `api/`, run verification (`npm test && npm run build`),
 * and automatically roll back every changed file if verification fails.
 */
export function applyBotEdits(rootDir, edits, verifyFn) {
  const validEdits = Array.isArray(edits) ? edits.filter((e) => e && isAllowedBotPath(e.file)) : [];
  if (!validEdits.length) return { applied: false, reason: 'no_valid_edits', files: [] };

  const backups = new Map();
  const rootAbs = resolve(rootDir);

  try {
    for (const edit of validEdits) {
      const abs = resolve(rootAbs, edit.file);
      if (relative(rootAbs, abs).startsWith('..')) {
        throw new Error(`Unsafe path escape rejected: ${edit.file}`);
      }
      const existed = existsSync(abs);
      const prev = existed ? readFileSync(abs, 'utf8') : null;
      if (!backups.has(abs)) backups.set(abs, { existed, prev });

      if (edit.mode === 'write') {
        writeFileSync(abs, String(edit.content ?? ''), 'utf8');
      } else {
        if (!existed) throw new Error(`Target file not found: ${edit.file}`);
        if (!edit.search || !prev.includes(edit.search)) {
          throw new Error(`Search snippet not found in ${edit.file}`);
        }
        const next = prev.replace(edit.search, String(edit.replace ?? ''));
        writeFileSync(abs, next, 'utf8');
      }
    }

    const ok = verifyFn ? verifyFn(rootAbs) : true;
    if (!ok) throw new Error('Verification gate failed');
    return { applied: true, files: validEdits.map((e) => e.file) };
  } catch (err) {
    for (const [abs, snap] of backups.entries()) {
      if (snap.existed) writeFileSync(abs, snap.prev, 'utf8');
      else if (existsSync(abs)) unlinkSync(abs);
    }
    return { applied: false, reason: err.message, files: [] };
  }
}

async function proposeImprovementWithGemini({ audit, apiDir }) {
  const focusFiles = audit.findings.length
    ? [...new Set(audit.findings.map((f) => f.file))].slice(0, 2)
    : ['api/_rateLimit.js', 'api/_keypool.js', 'api/health.js'];

  const contextSnippets = focusFiles
    .filter((f) => existsSync(resolve(apiDir, '..', f)))
    .map((f) => `--- ${f} ---\n${readFileSync(resolve(apiDir, '..', f), 'utf8').slice(0, 3500)}`)
    .join('\n\n');

  const prompt = [
    `You are ${BOT_IDENTITY.name} (${BOT_IDENTITY.bnName}), an autonomous backend reliability engineer for Agros (${BOT_IDENTITY.repo}).`,
    'Goal: Make the Node/Vercel serverless backend (api/*.js) rock-solid for up to 1,000,000 users: bounded timeouts, graceful 429/503 degradation, strict input validation, zero secret leaks, and strong unit test coverage.',
    `Current static audit score: ${audit.score}/100. Findings:\n${JSON.stringify(audit.findings, null, 2)}`,
    'Propose ONE small, high-value, backwards-compatible improvement to an existing api/*.js file.',
    'Never break existing exports or tests. Return strict JSON: { "summary": string, "edits": [{ "file": "api/...", "search": "exact existing snippet", "replace": "improved snippet" }] }.',
    contextSnippets,
  ].join('\n\n');

  const models = [...new Set([BOT_MODEL, 'gemini-3.5-flash-lite'])];
  let lastErr = 'Gemini unavailable';
  for (const model of models) {
    const r = await poolCall(`bot:${model}`, async (key, _idx, signal) => {
      const resp = await fetch(`${GEMINI_API}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            thinkingConfig: { thinkingLevel: 'low' },
          },
        }),
        signal,
      });
      if (!resp.ok) return { status: resp.status, body: await resp.text().catch(() => '') };
      const js = await resp.json();
      const text = (js?.candidates?.[0]?.content?.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join('');
      return { status: 200, value: JSON.parse(text) };
    }, { keys: geminiKeys(), timeoutMs: 25_000, hedgeMs: 3_000 });
    if (r.ok) return r.value;
    lastErr = `Gemini ${model} failed (${r.status}: ${r.error ?? 'error'})`;
  }
  throw new Error(lastErr);
}

function runVerification(rootDir) {
  const cleanEnv = { ...process.env };
  for (const k of ['GEMINI_API_KEY', 'GEMINI_API_KEYS', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'GROQ_API_KEY', 'HF_TOKEN', 'META_API_KEYS']) {
    delete cleanEnv[k];
  }
  execSync('npm test && npm run build', { cwd: rootDir, env: cleanEnv, stdio: 'inherit' });
  return true;
}

export async function runBotOnce(rootDir, { dryRun = false, auditOnly = false } = {}) {
  const apiDir = join(rootDir, 'api');
  const audit = auditBackendFiles(apiDir);
  console.log(`[${BOT_IDENTITY.name}] Audit complete: ${audit.filesChecked} handlers checked, score ${audit.score}/100, ${audit.findings.length} finding(s).`);
  if (auditOnly) return { audit, applied: false, dryRun };

  if (!geminiKeys().length) {
    console.log(`[${BOT_IDENTITY.name}] GEMINI_API_KEY not set — skipping AI patch generation (audit-only).`);
    return { audit, applied: false, reason: 'no_api_key' };
  }

  const proposal = await proposeImprovementWithGemini({ audit, apiDir });
  if (dryRun) {
    console.log(`[${BOT_IDENTITY.name}] Dry-run proposal:`, JSON.stringify(proposal, null, 2));
    return { audit, proposal, applied: false, dryRun: true };
  }

  const res = applyBotEdits(rootDir, proposal?.edits ?? [], runVerification);
  console.log(`[${BOT_IDENTITY.name}] Apply result:`, JSON.stringify(res));
  return { audit, proposal, ...res };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootDir = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');
  const auditOnly = args.has('--audit-only');
  const continuous = args.has('--continuous');
  const intervalArg = process.argv.find((a) => a.startsWith('--interval-ms='));
  const intervalMs = Math.max(60_000, Number(intervalArg?.split('=')[1]) || 30 * 60_000);

  if (continuous) {
    // 24/7 local/daemon loop (Ctrl+C to stop)
    for (;;) {
      await runBotOnce(rootDir, { dryRun, auditOnly }).catch((e) => console.error(`[${BOT_IDENTITY.name}] Cycle error:`, e.message));
      await new Promise((r) => setTimeout(r, intervalMs));
    }
  } else {
    await runBotOnce(rootDir, { dryRun, auditOnly });
  }
}
