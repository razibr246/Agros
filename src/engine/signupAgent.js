// The sign-up agent: reads a new account (and a farmer's land details) the moment it is sent, answers the person in
// plain words, and hands the office a list of what it found. Fixed rules, not a language model, so the same details
// always get the same answer and each finding can be explained (tag RULE). Pure and tested (signupAgent.test.js).
//
// What it can and cannot do: it checks form, dates, sums and whether the same number was used on another account here.
// It has no link to the NID server, BRTA, DAM or the land records, so it never says a paper is real and never says
// who owns land. The officer sees the papers and decides; the agent decides nothing by itself.
//
// State of an item: ok, fix (the person should correct it), office (an officer must look), info (worth knowing).
// `officerOnly` items are about other people's accounts: the applicant is never told, or a sign-up form could be used
// to find out who is registered.
import { signupChecks, papersFor, landPapersFor, PAPER_LABEL, HOLDINGS, ROLES } from './accounts.js';

// Above this a sharecropper's or smallholder's plot is more likely a slip of unit (100 bigha). An Agros rule of thumb
// for asking again, not a legal limit; listed in docs/THRESHOLDS.md.
export const BIG_PLOT_DEC = 3300;
const SAME = {
  nid: ['একই এনআইডি অন্য মোবাইলের অ্যাকাউন্টে আছে', 'The same NID is on an account with another mobile number'],
  licenceNo: ['একই লাইসেন্স নম্বর অন্য অ্যাকাউন্টে আছে', 'The same licence number is on another account'],
  tradeLicence: ['একই ট্রেড লাইসেন্স অন্য অ্যাকাউন্টে আছে', 'The same trade licence is on another account'],
  vehicleReg: ['একই গাড়ির নম্বর অন্য অ্যাকাউন্টে আছে', 'The same vehicle number is on another account'],
  plot: ['একই মৌজা, খতিয়ান ও দাগ আরেকজনও দিয়েছেন', 'Someone else gave the same mouza, khatian and dag'],
};

const plotKey = (a) => (a.land?.dag && a.land?.khatian ? [a.upazila, a.land.mouza.toLowerCase(), a.land.khatian, a.land.dag].join('|') : null);
/** How many other people's accounts share a number with this one. The server answers the same question in SQL. */
export function similarIn(accounts = {}, a) {
  const out = {};
  for (const o of Object.values(accounts)) {
    if (o.id === a.id || o.phone === a.phone) continue; // one person may hold several roles
    if (a.nid && o.nid === a.nid) out.nid = (out.nid ?? 0) + 1;
    for (const k of ['licenceNo', 'tradeLicence', 'vehicleReg']) if (a.details?.[k] && String(o.details?.[k] ?? '').toLowerCase() === String(a.details[k]).toLowerCase()) out[k] = (out[k] ?? 0) + 1;
    if (plotKey(a) && plotKey(o) === plotKey(a)) out.plot = (out.plot ?? 0) + 1;
  }
  return out;
}

export function agentCheck(a, { now, similar = {} } = {}) {
  const items = [];
  const add = (id, state, bn, en, officerOnly = false) => items.push({ id, state, bn, en, ...(officerOnly ? { officerOnly } : {}) });
  const waits = ROLES[a.role]?.approval === 'office';
  for (const c of signupChecks(a, now)) {
    if (c.id === 'papers') continue;
    if (c.id === 'phone' && c.state === 'todo') { add('phone', 'office', 'মোবাইল নম্বরটি অফিস ফোন করে নিশ্চিত করবে', 'The office will confirm the mobile number by phone'); continue; }
    add(c.id, { ok: 'ok', bad: 'fix', todo: 'office' }[c.state], c.bn, c.en);
  }
  if (a.land) {
    const l = a.land, plot = HOLDINGS[l.holding]?.needsPlot;
    add('landForm', 'ok', 'জমির নম্বরগুলোর গঠন ঠিক', 'The land numbers are well formed');
    if (l.areaDec > BIG_PLOT_DEC) add('landArea', 'fix', `${l.areaDec} শতক অনেক বেশি: শতক, বিঘা না একর, আবার দেখুন`, `${l.areaDec} decimals is very large: check whether it is decimals, bigha or acres`);
    if (plot && !l.survey) add('landSurvey', 'info', 'কোন জরিপের খতিয়ান তা লেখা নেই; অফিস কাগজ দেখে লিখে নেবে', 'The survey is not given; the office will read it from the paper');
    if (!plot && !l.owner) add('landOwner', 'info', 'জমির মালিকের নাম দিলে অফিসের কাজ সহজ হয়', 'The landowner’s name would help the office');
    if (!l.photos?.length) add('landPhoto', 'info', 'কাগজের ছবি দেননি; অফিসে আসল কাগজ দেখালেই হবে', 'No photo of the paper; showing the original at the office is enough');
    add('landRecord', 'office', 'জমির সরকারি রেকর্ডের সঙ্গে মেলানো হয়নি; অফিস কাগজ দেখবে', 'Not matched with the government land record; the office looks at the paper');
  }
  for (const [k, n] of Object.entries(similar)) if (n > 0 && SAME[k]) add(`same_${k}`, 'office', SAME[k][0], SAME[k][1], true);
  const fix = items.filter((i) => i.state === 'fix');
  const verdict = fix.length ? 'fix' : waits || a.land ? 'office' : 'open';
  return { by: 'signup-agent', rules: 1, at: now ?? null, verdict, items, reply: replyFor(a, verdict, fix, waits) };
}

function replyFor(a, verdict, fix, waits) {
  const papers = waits ? papersFor(a) : a.land ? landPapersFor(a.land) : [];
  const list = (l) => papers.map((k) => PAPER_LABEL[k][l]).join(', ');
  if (verdict === 'fix') return { bn: `এগুলো আবার দেখুন: ${fix.map((i) => i.bn).join('; ')}।`, en: `Please check again: ${fix.map((i) => i.en).join('; ')}.` };
  if (waits) return { bn: `আপনার তথ্যের গঠন ঠিক আছে। এবার উপজেলা কৃষি অফিস যাচাই করবে। সঙ্গে আনুন: ${list('bn')}।`, en: `Your details are well formed. The upazila agriculture office checks them next. Bring: ${list('en')}.` };
  if (a.land) return { bn: `আপনার অ্যাকাউন্ট চালু। জমির তথ্য অফিসে গেছে। অফিসে গেলে সঙ্গে আনুন: ${list('bn')}।`, en: `Your account is open. The land details went to the office. When you visit, bring: ${list('en')}.` };
  return { bn: 'আপনার অ্যাকাউন্ট চালু। জমির তথ্য পরে যেকোনো দিন দিতে পারবেন।', en: 'Your account is open. You can add your land details any day.' };
}
