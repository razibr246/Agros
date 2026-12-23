// The tomato leaf model's output turned into an answer the crop doctor can show. Pure (no ONNX, no DOM), so Node tests
// run it; src/ai/tomatoDoctor.js runs the network itself in the browser. [MODEL]
// The model (public/models/doctor/tomato_doctor.onnx) was trained on PlantVillage lab photos plus PlantDoc field
// photos and scored on PlantDoc's own test photos (notebooks/local/run_doctor.py; scores in
// src/data/models/colab/doctor_colab_results.json). It knows tomato leaves only, and only these ten classes.
// It answers only when its top class reaches CUT; below that it says it is not sure and the photo goes to the officer.

export const CUT = 0.7; // fixed before the field test was scored (one of the cut-offs reported in the results file)

// PlantVillage class -> name shown, and the app's own problem key where one exists (src/data/crop_problems.js).
export const CLASSES = {
  Tomato___Bacterial_spot: { bn: 'ব্যাকটেরিয়াজনিত দাগ', en: 'Bacterial spot' },
  Tomato___Early_blight: { bn: 'আগাম ধসা', en: 'Early blight', key: 'early_blight' },
  Tomato___Late_blight: { bn: 'নাবি ধসা (মড়ক)', en: 'Late blight', key: 'late_blight' },
  Tomato___Leaf_Mold: { bn: 'পাতার ছাতা', en: 'Leaf mould' },
  Tomato___Septoria_leaf_spot: { bn: 'সেপ্টোরিয়া পাতার দাগ', en: 'Septoria leaf spot' },
  'Tomato___Spider_mites Two-spotted_spider_mite': { bn: 'মাকড় (লাল মাকড়)', en: 'Spider mites' },
  Tomato___Target_Spot: { bn: 'টার্গেট দাগ', en: 'Target spot' },
  Tomato___Tomato_Yellow_Leaf_Curl_Virus: { bn: 'পাতা কোঁকড়ানো ভাইরাস', en: 'Yellow leaf curl virus', key: 'leaf_curl' },
  Tomato___Tomato_mosaic_virus: { bn: 'মোজাইক ভাইরাস', en: 'Mosaic virus' },
  Tomato___healthy: { bn: 'সুস্থ পাতা', en: 'Healthy leaf' },
};

export function softmax(logits) {
  const m = Math.max(...logits);
  const e = logits.map((x) => Math.exp(x - m));
  const s = e.reduce((a, x) => a + x, 0);
  return e.map((x) => x / s);
}

/**
 * logits: the network's 10 outputs; classes: labels.json `classes` (same order). Returns the top three with their
 * probabilities, and `sure` only when the top one reaches `cut`.
 */
/** Is this class a healthy plant? "not_healthy" and "unhealthy_fruits" are not, "healthy_leaves" and "rhizome_healthy_root" are. */
export const isHealthyClass = (id) => /(^|[_-])healthy([_-]|$)/i.test(id ?? '') && !/(^|[_-])not[_-]healthy/i.test(id ?? '');

export function readOut(logits, classes, { cut = CUT, names = CLASSES } = {}) {
  if (!logits?.length || logits.length !== classes?.length) return null;
  const p = softmax(Array.from(logits));
  const ranked = p.map((prob, i) => ({ id: classes[i], prob, ...(names[classes[i]] ?? { bn: classes[i], en: classes[i] }) }))
    .sort((a, b) => b.prob - a.prob);
  const top = ranked[0];
  return {
    sure: top.prob >= cut,
    top: top.prob >= cut ? top : null,
    ranked: ranked.slice(0, 3),
    probs: Object.fromEntries(ranked.map((r) => [r.id, r.prob])), // every class, for engine/cropLadder.js
    cut,
    healthy: top.prob >= cut && isHealthyClass(top.id),
    tags: ['MODEL'],
  };
}

/**
 * Resize-and-crop plan for a w × h photo: shorter side to `size`, centre crop `size` × `size` (as in training's test
 * transform). Returns the source rectangle to draw.
 */
export function centreCrop(w, h) {
  const s = Math.min(w, h);
  return { sx: Math.round((w - s) / 2), sy: Math.round((h - s) / 2), sw: s, sh: s };
}

/** RGBA bytes (size × size) -> Float32 CHW tensor data, normalised with the training mean and std. */
export function toTensor(rgba, size, mean, std) {
  const n = size * size, out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
  return out;
}

export const FIELD_TARGET = 0.95; // a named answer must have been right this often on real field photos

/**
 * The lowest confidence cut-off at which the shipped run was right on at least `target` of the field photos it
 * answered, counted exactly (right / answered, never a rounded share). Returns { cut, answered, right } or null when
 * no measured cut-off reached it; then the model must name nothing and only show its closest guesses.
 * `best` is the strictest cut-off measured, so the page can say how close it came.
 */
export function fieldGate(results, run, target = FIELD_TARGET) {
  const sel = results?.results?.[run]?.field?.selective;
  if (!sel?.length) return { pass: null, best: null };
  const rows = sel.map((x) => ({ cut: x.cut, answered: x.answered, right: Math.round(x.accuracy * x.answered) }))
    .sort((a, b) => a.cut - b.cut);
  const pass = rows.find((x) => x.answered > 0 && x.right / x.answered >= target) ?? null;
  return { pass, best: rows[rows.length - 1] };
}

/**
 * The shipped run's measured record on field photos, from doctor_colab_results.json, so the page states what was
 * measured and never a round claim: { run, n, accuracy, answered, right, share, cut, lab }.
 * `run` is labels.json `model` (the run the app ships). Returns null when the run or the cut is missing.
 */
export function fieldRecord(results, run, cut = CUT) {
  const r = results?.results?.[run];
  const sel = r?.field?.selective?.find((x) => x.cut === cut);
  if (!r || !sel) return null;
  return {
    run, cut, n: r.field.n, accuracy: r.field.accuracy,
    answered: sel.answered, right: Math.round(sel.accuracy * sel.answered), share: sel.coverage,
    lab: r.lab?.accuracy ?? null,
  };
}
