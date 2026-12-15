// Zero-dependency Neon PostgreSQL migration runner (uses Neon's HTTP /sql endpoint, no psql needed).
// Usage: DATABASE_URL="postgresql://..." node scripts/db/migrate_neon.mjs
import { readFileSync } from 'node:fs';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Missing DATABASE_URL environment variable.');
  process.exit(1);
}

const host = new URL(url).host;

async function runStatement(query) {
  const r = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'Neon-Connection-String': url, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, params: [] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`SQL error (${r.status}): ${JSON.stringify(j)}`);
  return j;
}

function splitSqlStatements(sqlText) {
  // Preserve $$ ... $$ PL/pgSQL blocks while splitting on ;
  const out = [];
  let cur = '';
  let inDollar = false;
  for (let i = 0; i < sqlText.length; i++) {
    if (sqlText[i] === '$' && sqlText[i + 1] === '$') {
      inDollar = !inDollar;
      cur += '$$';
      i += 1;
      continue;
    }
    if (sqlText[i] === ';' && !inDollar) {
      const s = cur.trim();
      if (s && !s.split('\n').every((l) => !l.trim() || l.trim().startsWith('--'))) out.push(s);
      cur = '';
    } else {
      cur += sqlText[i];
    }
  }
  const tail = cur.trim();
  if (tail && !tail.split('\n').every((l) => !l.trim() || l.trim().startsWith('--'))) out.push(tail);
  return out;
}

const files = ['db/postgres/land.sql', 'db/postgres/agros_platform.sql', 'db/postgres/agros_vector_rag.sql'];
for (const file of files) {
  const stmts = splitSqlStatements(readFileSync(file, 'utf8'));
  console.log(`Applying ${file} (${stmts.length} statements)...`);
  for (const stmt of stmts) {
    await runStatement(stmt);
  }
}
console.log('All Neon PostgreSQL migrations applied successfully.');
