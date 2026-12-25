// The harvest itself: who has cut what by when. Pure, and tested in motion.test.js. A gang works across its field side by
// side, each in a lane, the nearer ones ahead, and the crop ends in steps where they stand. Every round of a cutter's loop
// (crew.json, from scripts/build/paddy_crew.py) takes two hills, lays the bunch down and steps on, so the hill that goes
// here is the hill the sickle is on. The first sweep starts in mid field; when the last of them has left the strip a new
// crop comes up behind and they come in again from the left.
import { clamp, smooth } from '../../../engine/motion.js';

const GATHER = 22, SPROUT = 6; // seconds a bunch lies before it is stood up in a stook; seconds a new crop takes to rise

// lanes: far to near, [{ who, y, m, lead: units behind the first, late: seconds into the round at the start }]; m: scene units
// to a metre in that lane (nearer people are larger, so their steps are too; the gang's own m stands in where a lane has none); from: where the field starts; at: where the first cutter stands at time 0; reap: the cutters' sheets.
export function makeGang({ W, m, lanes, from, at, reap }) {
  const { T, step } = Object.values(reap)[0], all = lanes.map((l) => ({ ...l, m: l.m ?? m, d: step * (l.m ?? m) })), d = Math.min(...all.map((l) => l.d)), back = Math.max(...lanes.map((l) => l.lead));
  const rounds = (x) => (Math.ceil(x / d) + 1) * T, in0 = at - Math.ceil((at + 100) / d) * d; // whole steps, so the hills stay where they are
  return { W, m, T, d, from, at, in0, first: rounds(W + 120 - at + back), next: rounds(W + 120 - in0 + back), lanes: all.map((l) => ({ ...l, cuts: reap[l.who].cuts, free: reap[l.who].free })) };
}

// The sweep going on at t: its number, the seconds since it began, where the field starts and where the first cutter did.
export function sweep(G, t) {
  if (t < G.first) return { n: 0, s: t, a: G.from, x0: G.at };
  const u = t - G.first, n = Math.floor(u / G.next);
  return { n: n + 1, s: u - n * G.next, a: -1e9, x0: G.in0 };
}

// A cutter now: x at the start of this round, and u, how far through it they are.
export function cutterAt(G, w, l) { const p = (w.s + l.late) / G.T, n = Math.floor(p); return { x: w.x0 - l.lead + n * l.d, u: p - n, n }; }

// The hills stand half a step apart; the i-th is at hillX, and cut at this second of the sweep (minus: before it began).
export const hillX = (G, x0, l, i) => x0 - l.lead + l.cuts[0][1] * l.m + (i * l.d) / 2;
export function cutTime(G, w, l, x) {
  const i = Math.ceil((x - hillX(G, w.x0, l, 0)) / (l.d / 2) - 0.5), n = Math.floor(i / 2);
  return (n + l.cuts[i - 2 * n][0]) * G.T - l.late;
}
// How far a lane has been cut.
export function edge(G, w, l) {
  const { u, n } = cutterAt(G, w, l), done = u >= l.cuts[1][0] ? 1 : u >= l.cuts[0][0] ? 0 : -1;
  return hillX(G, w.x0, l, n * 2 + done + 0.5);
}
// New crop coming up at the start of a later sweep: 0 bare to 1 ripe.
export const risen = (G, w, x) => (w.n === 0 || (w.n === 1 && x < G.from) ? 1 : smooth((w.s - (clamp(x / G.W) * 3)) / SPROUT));

// The crop at x: up, its height 0..1; hold, 0..1 while a hand closes on it; age, seconds since the sickle, below 0 if it stands.
export function crop(G, w, l, x, ragged = 0) { // ragged: how far past its line the uncut crop straggles here
  const age = x < w.a + ragged ? -1e9 : w.s - cutTime(G, w, l, x);
  return { age, up: risen(G, w, x), hold: age > -0.62 && age < 0.3 ? smooth((age + 0.62) / 0.34) : 0 };
}

// How far the straw at x has been gathered, 0 to 1: the last lane goes by first.
const gathered = (G, w, x) => clamp((w.s - cutTime(G, w, G.lanes[0], x) - GATHER) / 1.6);

// The bunches lying in a lane, newest first: where, how long since they were let go, and how far gathered.
export function bunches(G, w, l) {
  const out = [], { x, n } = cutterAt(G, w, l);
  for (let k = 0; k < 90; k++) {
    const bx = x - k * l.d, age = w.s - ((n - k + l.free) * G.T - l.late);
    if (bx < Math.max(w.a - 10, -90)) break;
    if (age < 0) continue;
    const g = gathered(G, w, bx); if (g >= 1) break;
    if (bx < G.W + 60) out.push({ x: bx, age, g, v: (((n - k) * 7 + l.y) % 3 + 3) % 3 });
  }
  return out;
}

// The stooks standing behind them, on places of their own; up is how far each has been stood up (or, at a new sweep, how much is left).
export function stooks(G, w, gap) {
  const out = [], rest = clamp(1 - w.s / 5);
  for (let i = Math.floor(-40 / gap); i * gap < G.W + 40; i++) {
    const x = i * gap + Math.sin(i * 12.9) * gap * 0.16; if (x < w.a + 26) continue;
    const up = Math.max(gathered(G, w, x), w.n && (w.n > 1 || x > G.from + 26) ? rest : 0);
    if (up > 0) out.push({ x, i, up });
  }
  return out;
}
export const nearestStook = (x, gap) => { const i = Math.round(x / gap); return i * gap + Math.sin(i * 12.9) * gap * 0.16; };
