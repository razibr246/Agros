// Reads the totals out of `node --test` output. Node 23+ prints the spec style ("ℹ tests 1594", "✖ name (3ms)");
// Node 22, as on GitHub Actions, prints TAP when it is not a terminal ("# tests 1594", "not ok 4 - name"). Reading only
// the first style made the daily bot write "null/null passed" into docs/EVIDENCE.md.
export function testCounts(output) {
  const out = String(output ?? '').replace(/\u001b\[[0-9;]*m/g, '');
  const n = (k) => { const m = out.match(new RegExp(`^(?:ℹ|#) ${k} (\\d+)\\s*$`, 'm')); return m ? Number(m[1]) : null; };
  const names = [...out.matchAll(/^✖ (.+?) \(\d/gm), ...out.matchAll(/^not ok \d+ - (.+?)\s*$/gm)].map((m) => m[1]);
  return { tests: n('tests'), pass: n('pass'), fail: n('fail'), failed: [...new Set(names)].filter((t) => t !== 'failing tests:') };
}
