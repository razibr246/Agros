// Zero-dependency Neon PostgreSQL migration runner (uses Neon's HTTP /sql endpoint, no psql needed).
// Supports:
//   - SHA-256 migration checksum tracking in agros_schema_migrations (detects drift)
//   - --dry-run mode (prints plan without touching database)
//   - Safe SQL splitting preserving $$ ... $$ PL/pgSQL blocks, single-quoted strings, and comments
// Usage: DATABASE_URL="postgresql://..." node scripts/db/migrate_neon.mjs [--dry-run]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const DRY_RUN = process.argv.includes('--dry-run');
const url = process.env.DATABASE_URL;

export const MIGRATION_FILES = [
  'db/postgres/land.sql',
  'db/postgres/agros_platform.sql',
  'db/postgres/accounts.sql',
  'db/postgres/agros_vector_rag.sql',
  'db/postgres/enterprise_hardening.sql',
];

export function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

export function splitSqlStatements(sqlText) {
  const out = [];
  let cur = '';
  let inDollar = false;
  let inSingle = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    if (inLineComment) {
      cur += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      cur += ch;
      if (ch === '*' && next === '/') {
        cur += next;
        i += 1;
        inBlockComment = false;
      }
      continue;
    }
    if (!inSingle && !inDollar && ch === '-' && next === '-') {
      inLineComment = true;
      cur += '--';
      i += 1;
      continue;
    }
    if (!inSingle && !inDollar && ch === '/' && next === '*') {
      inBlockComment = true;
      cur += '/*';
      i += 1;
      continue;
    }
    if (!inDollar && ch === "'") {
      cur += ch;
      if (inSingle && next === "'") {
        cur += next;
        i += 1;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }
    if (!inSingle && ch === '$' && next === '$') {
      inDollar = !inDollar;
      cur += '$$';
      i += 1;
      continue;
    }
    if (ch === ';' && !inDollar && !inSingle) {
      const s = cur.trim();
      if (s && !s.split('\n').every((l) => !l.trim() || l.trim().startsWith('--'))) {
        out.push(s);
      }
      cur = '';
      continue;
    }
    cur += ch;
  }
  const tail = cur.trim();
  if (tail && !tail.split('\n').every((l) => !l.trim() || l.trim().startsWith('--'))) {
    out.push(tail);
  }
  return out;
}

async function run() {
  if (DRY_RUN) {
    for (const file of MIGRATION_FILES) {
      const raw = readFileSync(file, 'utf8');
      const stmts = splitSqlStatements(raw);
      console.log(`[dry-run] ${file}: ${stmts.length} statements · sha256=${sha256(raw).slice(0, 12)}`);
    }
    console.log('Dry run complete.');
    return;
  }

  if (!url) {
    console.error('Missing DATABASE_URL environment variable.');
    process.exit(1);
  }

  const host = new URL(url).host;

  async function runStatement(query, params = []) {
    const r = await fetch(`https://${host}/sql`, {
      method: 'POST',
      headers: { 'Neon-Connection-String': url, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, params }),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`SQL error (${r.status}): ${JSON.stringify(j)}`);
    return j;
  }

  await runStatement(
    'CREATE TABLE IF NOT EXISTS agros_schema_migrations (filename TEXT PRIMARY KEY, sha256 TEXT NOT NULL, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())',
  );
  const appliedRes = await runStatement('SELECT filename, sha256 FROM agros_schema_migrations');
  const appliedRows = (appliedRes.rows ?? []).map((row) =>
    Array.isArray(row)
      ? Object.fromEntries((appliedRes.fields ?? []).map((f, i) => [f.name, row[i]]))
      : row,
  );
  const appliedMap = new Map(appliedRows.map((r) => [r.filename, r.sha256]));

  for (const file of MIGRATION_FILES) {
    const raw = readFileSync(file, 'utf8');
    const digest = sha256(raw);
    const prev = appliedMap.get(file);
    if (prev === digest) {
      console.log(`Skipping ${file} (already applied, checksum matches).`);
      continue;
    }
    if (prev && prev !== digest) {
      console.log(`Re-applying idempotent migration ${file} (checksum changed ${prev.slice(0, 8)} -> ${digest.slice(0, 8)})...`);
    } else {
      console.log(`Applying ${file}...`);
    }
    const stmts = splitSqlStatements(raw);
    for (const stmt of stmts) {
      await runStatement(stmt);
    }
    await runStatement(
      `INSERT INTO agros_schema_migrations (filename, sha256, applied_at)
       VALUES ($1, $2, now())
       ON CONFLICT (filename) DO UPDATE SET sha256 = EXCLUDED.sha256, applied_at = now()`,
      [file, digest],
    );
  }
  console.log('All Neon PostgreSQL migrations applied and checksum-verified.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
