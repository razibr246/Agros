// The 95% rule (উত্তর দেওয়ার শর্ত): a trained model may give its own answer only when it has been measured to be
// right at least 95% of the time on the cases it answers, on data it never trained on; every other case goes to a
// person (the upazila officer). A model that has not reached that bar answers nothing on its own: it can only say
// "this needs the officer". Pure; the measured numbers come from the results files in src/data/models/colab/,
// written by the scripts in notebooks/local/ (cut-offs chosen inside training folds, never on the test photos).
//
//   gateOf(whenSure)          -> { mayAnswer, cutoff, accuracy, ciLow, share, reason }
//   decide(gate, confidence)  -> { answer: bool, route: 'model' | 'officer', why: { bn, en } }
export const TARGET = 0.95;
// The stricter tier: crops re-scored with AGROS_TARGET=0.97 (crop_disease_results_97.json) answer on their own at 97%.
export const STRICT = 0.97;

/** whenSure: { accuracy, cutoff | cutoffs[], ci | ci95, share | answeredShare } as the results files write it. */
export function gateOf(whenSure, target = TARGET) {
  const pct = `${Math.round(target * 100)}%`;
  // measured, but no fold found a confidence that reached the bar: it answers no photo (e.g. brinjal leaf at 99%)
  if (whenSure && whenSure.answered === 0 && whenSure.correct === 0) return { mayAnswer: false, cutoff: null, accuracy: null, ciLow: null, share: 0, reason: `no cut-off reached ${pct} in training` };
  if (!whenSure || whenSure.accuracy == null) return { mayAnswer: false, cutoff: null, accuracy: null, ciLow: null, share: 0, reason: 'not measured' };
  const cuts = whenSure.cutoffs ?? (whenSure.cutoff != null ? [whenSure.cutoff] : whenSure.thresholds ?? []);
  // the strictest cut-off any fold needed, so no fold's bar is lowered
  const cutoff = cuts.length ? Math.max(...cuts) : null;
  const ci = whenSure.ci ?? whenSure.ci95 ?? [null, null];
  // exact when the results file keeps the counts; a share rounded to exactly 95.0% without them is not proof of 95%
  const exact = whenSure.correct != null && whenSure.answered > 0;
  const accuracy = exact ? whenSure.correct / whenSure.answered : whenSure.accuracy;
  const roundedAtBar = !exact && Math.abs(accuracy - target) < 0.0005;
  const ok = cutoff != null && accuracy >= target && !roundedAtBar;
  return {
    mayAnswer: ok, cutoff, accuracy, exact, ciLow: ci[0], share: whenSure.share ?? whenSure.answeredShare ?? null,
    reason: ok ? `meets ${pct}` : cutoff == null ? `no cut-off reached ${pct} in training`
      : roundedAtBar ? `rounded to ${pct} without exact counts; re-score to decide`
      : `measured ${Math.floor(accuracy * 1000) / 10}% when sure, below ${pct}`,
  };
}

/** One prediction: answer only if the model meets the bar and this case is at least as sure as the cut-off. */
export function decide(gate, confidence) {
  if (gate?.mayAnswer && confidence != null && confidence >= gate.cutoff)
    return { answer: true, route: 'model', why: { bn: 'মডেল এই ধরনের ছবিতে মাপা পরীক্ষায় ৯৫%-এর বেশি ঠিক।', en: 'On photos like this the model was measured right over 95% of the time.' } };
  return {
    answer: false, route: 'officer',
    why: gate?.mayAnswer
      ? { bn: 'মডেল এই ছবিতে যথেষ্ট নিশ্চিত নয়; উপজেলা কৃষি অফিসারকে দেখান।', en: 'The model is not sure enough about this photo; show it to the upazila agriculture officer.' }
      : { bn: 'এই কাজে মডেল এখনো ৯৫% নির্ভুল হয়নি; উপজেলা কৃষি অফিসারকে দেখান।', en: 'The model has not yet reached 95% on this task; show it to the upazila agriculture officer.' },
  };
}
