// Which crops the photo models were measured on, from the scoring runs (src/data/models/colab/crop_disease_results*.json:
// frozen DINOv2 features + logistic regression, 5 near-duplicate-grouped folds, one published dataset per set). Pure.
// These were scored, not shipped: only their results were kept, so no page can run them. The one photo model the app
// runs is the tomato leaf model (src/ai/tomatoDoctor.js). Scores are within each dataset and are expected to be lower
// on other fields' photos. A set "may answer" at a bar only by answerGate.gateOf on its exact counts.
import { gateOf } from './answerGate.js';

// A set's crop is its English name without "(second set)" and the like; mixed sets are their own group.
// Groups are keyed by the Bangla crop name, so one crop shows once.
export const cropOfSet = (en) => String(en ?? '').replace(/\s*\(.*\)\s*$/, '').trim();

/**
 * results: { 95: json, 97: json?, 99: json? } as in the results files. Returns
 * { sets, photos, crops, pass: { 95, 97, 99 }, scored: { 95, 97, 99 }, groups: [{ crop, bn, sets: [...] }] }
 * where each set is { key, en, bn, classes, n, accuracy, pass95, pass97, pass99 } (pass is null when not scored at
 * that bar). Groups are sorted by name; a group passes when any of its sets passes.
 */
export function photoCoverage(results) {
  const r = results?.[95]?.crops ?? {};
  const at = (bar, key) => {
    const c = results?.[bar]?.crops?.[key];
    return c && !c.error ? gateOf(c.whenSure, bar / 100).mayAnswer : null;
  };
  const sets = Object.entries(r).filter(([, c]) => !c.error).map(([key, c]) => ({
    key, en: c.en, bn: c.bn, classes: c.classes?.length ?? 0, n: c.n, accuracy: c.accuracy,
    pass95: gateOf(c.whenSure).mayAnswer, pass97: at(97, key), pass99: at(99, key),
  }));
  const byCrop = new Map();
  for (const s of sets) {
    // the Bangla name loses its bracket only where the English one did ("বেগুন (পাতা)" is Brinjal leaf, kept whole);
    // sets whose crop has the same Bangla name are one crop to a farmer (Betel and Betel leaf are both পান)
    const bn = /\(/.test(s.en) ? cropOfSet(s.bn) : s.bn;
    if (!byCrop.has(bn)) byCrop.set(bn, { crop: cropOfSet(s.en), bn, sets: [] });
    byCrop.get(bn).sets.push(s);
  }
  // a merged group names every English crop it holds ("Citrus / Lemon"), so no two groups read the same in English
  for (const g of byCrop.values()) g.crop = [...new Set(g.sets.map((x) => cropOfSet(x.en)))].sort().join(' / ');
  const groups = [...byCrop.values()].sort((a, b) => a.crop.localeCompare(b.crop));
  const count = (bar) => sets.filter((s) => s[`pass${bar}`] === true).length;
  const scored = (bar) => sets.filter((s) => s[`pass${bar}`] != null).length;
  return {
    sets: sets.length, photos: sets.reduce((a, s) => a + (s.n ?? 0), 0), crops: groups.length,
    pass: { 95: count(95), 97: count(97), 99: count(99) }, scored: { 95: scored(95), 97: scored(97), 99: scored(99) },
    cropsPassing95: groups.filter((g) => g.sets.some((s) => s.pass95)).length,
    groups,
  };
}
