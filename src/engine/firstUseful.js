// Two opinions asked at the same time, for a person who is waiting: both when they come close together, else the first useful one
// after a short wait, with the other to follow. Pure and tested (firstUseful.test.js); used by ai/askDoctor.js.
/**
 * The online look alone, on a crop nobody has confirmed (the farmer left it open and the phone's crop check is not in yet), may hint
 * at a problem but not name one: it was asked with the field's crop, and called a tomato leaf rice (25 Dec 2026).
 */
export const earlyVote = (vote) => (vote ? { ...vote, clear: false, crop_ok: vote.crop_ok === false ? false : null } : vote);
/** Nobody confirmed the crop: the farmer did not name it and the phone's crop check has not recognised it. */
export const cropGuessed = (open, crop, out, checkedAs = null) => Boolean(open) && checkedAs !== crop && !(out?.gate?.checked && out.gate.ok && !out.gate.unsure);

/**
 * a, b: promises that resolve to an answer or null (never reject). waitA: how long to wait for a once b has answered (ms, or a function of b's answer); waitB the other way.
 * -> { a, b, late }: late is null when both are in, else a promise of { a, b }, or of null when the missing one had nothing to say.
 */
export async function firstUseful(a, b, { waitA, waitB }) {
  const got = {}, all = Promise.all([a.then((v) => { got.a = v; return v; }), b.then((v) => { got.b = v; return v; })]);
  let timers = [];
  const after = (p, ms) => p.then((v) => (v ? new Promise((r) => { timers.push(setTimeout(r, typeof ms === 'function' ? ms(v) : ms)); }) : all));
  await Promise.race([all, after(a, waitB), after(b, waitA)]);
  timers.forEach(clearTimeout);
  const missing = !('a' in got) ? 'a' : !('b' in got) ? 'b' : null;
  return { a: got.a ?? null, b: got.b ?? null, late: missing ? all.then(([x, y]) => ((missing === 'a' ? x : y) ? { a: x, b: y } : null)) : null };
}
