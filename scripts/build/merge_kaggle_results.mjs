// Merge crop-doctor results files written by separate Kaggle or Colab runs (each scores a few crops) into the one file
// the app and tests read, e.g. src/data/models/colab/crop_ft_results_97.json. Nothing is re-scored or rounded here:
// each crop's block is copied as the run wrote it, the newer run winning when two runs scored the same crop.
// Runs scored at different bars (settings.target / target) are refused, so a 95% number never lands in a 97% file.
//   node scripts/build/merge_kaggle_results.mjs [--bar=0.95] <target.json> <run1.json> [run2.json ...]
// The target file, if it exists, counts as the oldest input. --bar states the bar of a file that does not record one
// (older results files); without it such a file is refused.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const barArg = args.find((a) => a.startsWith('--bar='));
const statedBar = barArg ? Number(barArg.slice(6)) : null;
const [target, ...inputs] = args.filter((a) => a !== barArg);
if (!target || !inputs.length) {
  console.error('usage: node scripts/build/merge_kaggle_results.mjs <target.json> <run1.json> [run2.json ...]');
  process.exit(1);
}
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const barOf = (d) => d.settings?.target ?? d.target ?? statedBar;

const runs = [...(existsSync(target) ? [read(target)] : []), ...inputs.map(read)]
  .sort((a, b) => String(a.generated).localeCompare(String(b.generated)));
const bars = new Set(runs.map(barOf));
if (bars.has(null) || bars.has(undefined) || bars.has(NaN)) {
  console.error('refused: a file does not record its bar; state it with --bar=0.95');
  process.exit(1);
}
if (bars.size > 1) {
  console.error(`refused: runs were scored at different bars (${[...bars].join(', ')})`);
  process.exit(1);
}

const crops = {};
const origin = {};
const history = [];
for (const r of runs) {
  // a merged file keeps its own run history; a single run becomes one entry
  for (const h of r.runs ?? [{ generated: r.generated, ran_on: r.ran_on, crops: Object.keys(r.crops ?? {}) }]) {
    if (!history.some((x) => x.generated === h.generated)) history.push(h);
  }
  for (const [key, c] of Object.entries(r.crops ?? {})) {
    crops[key] = c;
    origin[key] = r.generated;
  }
}
const newest = runs[runs.length - 1];
const { crops: _c, runs: _r, ...head } = newest;
const out = {
  ...head,
  ...(head.settings || head.target != null ? {} : { target: statedBar }),
  runs: history.sort((a, b) => String(a.generated).localeCompare(String(b.generated))),
  crops: Object.fromEntries(Object.entries(crops).map(([k, c]) => [k, { ...c, scoredIn: origin[k] }])),
};
writeFileSync(target, JSON.stringify(out, null, 1) + '\n');
console.log(`${target}: ${Object.keys(crops).length} crops from ${history.length} run(s): ${Object.keys(crops).join(', ')}`);
