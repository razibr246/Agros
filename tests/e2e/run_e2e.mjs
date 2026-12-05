#!/usr/bin/env node
// Opaque-box 4-Tier E2E Test Runner for Agros (International AI Builders Congress 2026).
//
// Flags:
//   --strict          Exit 0 ONLY when FAIL === 0 AND PENDING_IMPL === 0 (M5 gate).
//   --tier=1|2|3|4    Run only a single tier.
//   --area=F01..F12   Run only cases matching a feature area.
//   --contracts-only  Skip browser-channel tests (no Vite server or Chromium launched).
//   --browser-only    Run only browser-channel tests.
//   --preview         Serve production `dist/` via `vite preview` instead of `vite` dev server.
//   --json            Emit machine-readable JSON report on stdout.

import { runCases } from './lib/harness.mjs';
import { openBrowser, startAppServer } from './lib/browser.mjs';
import { buildTier1 } from './tier1_features.mjs';
import { buildTier2 } from './tier2_boundaries.mjs';
import { buildTier3 } from './tier3_combinations.mjs';
import { buildTier4 } from './tier4_scenarios.mjs';

function parseArgs(argv) {
  const opts = {
    strict: false,
    tier: null,
    area: null,
    contractsOnly: false,
    browserOnly: false,
    preview: false,
    json: false,
  };
  for (const a of argv) {
    if (a === '--strict') opts.strict = true;
    else if (a === '--contracts-only') opts.contractsOnly = true;
    else if (a === '--browser-only') opts.browserOnly = true;
    else if (a === '--preview') opts.preview = true;
    else if (a === '--json') opts.json = true;
    else if (a.startsWith('--tier=')) {
      const t = Number(a.slice(7));
      if (![1, 2, 3, 4].includes(t)) {
        throw new Error(`Invalid --tier value: ${a}`);
      }
      opts.tier = t;
    } else if (a.startsWith('--area=')) {
      const area = a.slice(7).toUpperCase();
      if (!/^F(0[1-9]|1[0-2])$/.test(area)) {
        throw new Error(`Invalid --area value: ${a}`);
      }
      opts.area = area;
    } else if (a === '--help' || a === '-h') {
      console.log('Usage: node tests/e2e/run_e2e.mjs [--strict] [--tier=1|2|3|4] [--area=F01..F12] [--contracts-only] [--browser-only] [--preview] [--json]');
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI flag: ${a}`);
    }
  }
  if (opts.contractsOnly && opts.browserOnly) {
    throw new Error('Cannot combine --contracts-only and --browser-only');
  }
  return opts;
}

function summarize(results) {
  const counts = { total: results.length, pass: 0, pendingImpl: 0, fail: 0 };
  const byTier = {};
  for (const r of results) {
    if (r.status === 'PASS') counts.pass += 1;
    else if (r.status === 'PENDING_IMPL') counts.pendingImpl += 1;
    else counts.fail += 1;

    const tk = `tier${r.tier}`;
    byTier[tk] ??= { total: 0, pass: 0, pendingImpl: 0, fail: 0 };
    byTier[tk].total += 1;
    if (r.status === 'PASS') byTier[tk].pass += 1;
    else if (r.status === 'PENDING_IMPL') byTier[tk].pendingImpl += 1;
    else byTier[tk].fail += 1;
  }
  return { counts, byTier };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const tStart = performance.now();

  const allCases = [
    ...buildTier1(),
    ...buildTier2(),
    ...buildTier3(),
    ...buildTier4(),
  ].filter((c) => {
    if (opts.tier && c.tier !== opts.tier) return false;
    if (opts.area && c.area !== opts.area) return false;
    if (opts.contractsOnly && c.channel === 'browser') return false;
    if (opts.browserOnly && c.channel !== 'browser') return false;
    return true;
  });

  const needsBrowser = allCases.some((c) => c.channel === 'browser');
  let server = null;
  let browserWrap = null;

  const cleanup = async () => {
    try {
      if (browserWrap) await browserWrap.close();
    } catch {
      // ignore
    }
    try {
      if (server) await server.stop();
    } catch {
      // ignore
    }
  };

  const onSignal = async (sig) => {
    await cleanup();
    process.exit(sig === 'SIGINT' ? 130 : 143);
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);

  let results = [];
  try {
    if (needsBrowser) {
      server = await startAppServer({ preview: opts.preview });
      browserWrap = await openBrowser();
    }
    results = await runCases(allCases, {
      browser: browserWrap?.browser ?? null,
      baseUrl: server?.baseUrl ?? null,
      serverMode: server?.mode ?? null,
    });
  } finally {
    process.removeListener('SIGINT', onSignal);
    process.removeListener('SIGTERM', onSignal);
    await cleanup();
  }

  const durationMs = Math.round(performance.now() - tStart);
  const { counts, byTier } = summarize(results);
  const exitCode = opts.strict
    ? (counts.fail === 0 && counts.pendingImpl === 0 ? 0 : 1)
    : (counts.fail === 0 ? 0 : 1);

  if (opts.json) {
    console.log(JSON.stringify({
      mode: opts.strict ? 'strict' : 'baseline',
      serverMode: server?.mode ?? 'none',
      durationMs,
      counts,
      byTier,
      exitCode,
      results,
    }, null, 2));
  } else {
    console.log(`\nAgros 4-Tier E2E Suite (${opts.strict ? 'STRICT' : 'BASELINE'} mode, ${durationMs} ms)`);
    console.log('─'.repeat(72));
    for (const r of results) {
      const badge = r.status === 'PASS' ? 'PASS        ' : r.status === 'PENDING_IMPL' ? 'PENDING_IMPL' : 'FAIL        ';
      console.log(`[${badge}] ${r.id} (T${r.tier}/${r.area}/${r.channel}) ${r.title} (${r.durationMs}ms)`);
      if (r.status !== 'PASS') {
        const firstLine = String(r.detail || '').split('\n')[0];
        console.log(`               -> ${firstLine}`);
      }
    }
    console.log('─'.repeat(72));
    for (const [k, v] of Object.entries(byTier)) {
      console.log(`  ${k}: total=${v.total}, PASS=${v.pass}, PENDING_IMPL=${v.pendingImpl}, FAIL=${v.fail}`);
    }
    console.log(`TOTAL: ${counts.total} | PASS: ${counts.pass} | PENDING_IMPL: ${counts.pendingImpl} | FAIL: ${counts.fail}`);
    console.log(`Exit code: ${exitCode}\n`);
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error('Fatal runner error:', err);
  process.exit(1);
});
