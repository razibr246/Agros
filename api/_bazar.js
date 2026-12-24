// Bazar API: the open crop board linking farmers, buyers and the upazila office (rules: src/engine/bazar.js).
//   GET  /api/bazar[?crop=&upazila=]        open posts, newest first (anyone; no phone numbers)
//   GET  /api/bazar?op=mine[&since=ISO]      my posts with their offers, my offers with their posts, unseen counts
//   GET  /api/bazar?op=office                every post and offer in the officer's upazila (admin: all)
//   POST /api/bazar { op: 'post', crop, qty, unit, price, readyOn, photo, note }
//   POST /api/bazar { op: 'close', postId }                          the owner takes a post down
//   POST /api/bazar { op: 'offer', postId, qtyKg, priceBdtPerKg, message }
//   POST /api/bazar { op: 'answer', offerId, decision: accept|decline|withdraw }
// Identity is the verified session cookie only; the account's status and role are read from the database on every
// write, so a suspension takes effect at once. Phone numbers are shared only between the two sides of an accepted
// offer. Hosted without a database or session secret: 503 (fail closed).
import { parseBody } from './_body.js';
import { isHostedRuntime } from './_runtime.js';
import { sqlClient, setSecurityHeaders, sendErr } from './_platform.js';
import { readSession, sessionSecret, missingAccountsConfig, devAccountGet, dbRateLimit } from './_accounts.js';
import { validatePost, validateOffer, answerOffer, canPost, canOffer, officeSees, unseen, LIMITS } from '../src/engine/bazar.js';

const rid = (p) => `${p}-${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0')}`;
const POST_ID = /^bp-[a-z0-9]{8,9}-[a-z0-9]{6}$/;
const OFFER_ID = /^bo-[a-z0-9]{8,9}-[a-z0-9]{6}$/;

const toPost = (r) => r && ({ id: r.id, ownerId: r.owner_id, ownerName: r.owner_name, ownerRole: r.owner_role, upazila: r.upazila, crop: r.crop, qtyKg: Number(r.qty_kg), leftKg: Number(r.left_kg), priceBdtPerKg: Number(r.price_bdt_per_kg), readyOn: r.ready_on ? String(r.ready_on).slice(0, 10) : null, photo: r.photo ?? null, note: r.note ?? '', status: r.status, createdAt: r.created_at, updatedAt: r.updated_at });
const toOffer = (r) => r && ({ id: r.id, postId: r.post_id, buyerId: r.buyer_id, buyerName: r.buyer_name, qtyKg: Number(r.qty_kg), priceBdtPerKg: Number(r.price_bdt_per_kg), message: r.message ?? '', status: r.status, note: r.note ?? null, createdAt: r.created_at, answeredAt: r.answered_at ?? null });
// What leaves the server: `mine` instead of anyone's account id. An AC- id is a plain hash of role + phone, and the board is open to
// everyone, so an id there would give the phone number away.
const showPost = (p, me = null) => { if (!p) return p; const { ownerId, ...rest } = p; return { ...rest, mine: Boolean(me) && ownerId === me }; };
const showOffer = (o, me = null) => { if (!o) return o; const { buyerId, ...rest } = o; return { ...rest, mine: Boolean(me) && buyerId === me }; };
const fromPost = (p) => ({ id: p.id, owner_id: p.ownerId, owner_name: p.ownerName, owner_role: p.ownerRole, upazila: p.upazila, crop: p.crop, qty_kg: p.qtyKg, left_kg: p.leftKg, price_bdt_per_kg: p.priceBdtPerKg, ready_on: p.readyOn, photo: p.photo, note: p.note, status: p.status, created_at: p.createdAt, updated_at: p.updatedAt });

export function memoryBazarStore(accountOf = async () => null) {
  const posts = new Map(), offers = new Map();
  const desc = (a, b) => String(b.created_at).localeCompare(String(a.created_at));
  return {
    kind: 'dev-memory',
    account: accountOf,
    async board({ crop, upazila }) { return [...posts.values()].filter((p) => p.status === 'open' && (!crop || p.crop.toLowerCase().includes(crop.toLowerCase())) && (!upazila || p.upazila === upazila)).sort(desc).slice(0, 60); },
    async post(id) { return posts.get(id) ?? null; },
    async insertPost(r) { posts.set(r.id, { ...r }); return posts.get(r.id); },
    async updatePost(id, patch, expect) { const p = posts.get(id); if (!p || (expect && (p.left_kg !== expect.left_kg || p.status !== expect.status))) return null; posts.set(id, { ...p, ...patch }); return posts.get(id); },
    async postsOf(owner) { return [...posts.values()].filter((p) => p.owner_id === owner).sort(desc); },
    async offersOnPostsOf(owner) { const mine = new Set([...posts.values()].filter((p) => p.owner_id === owner).map((p) => p.id)); return [...offers.values()].filter((o) => mine.has(o.post_id)).sort(desc); },
    async offersOf(buyer) { return [...offers.values()].filter((o) => o.buyer_id === buyer).sort(desc); },
    async offersOn(postId) { return [...offers.values()].filter((o) => o.post_id === postId); },
    async offer(id) { return offers.get(id) ?? null; },
    async insertOffer(r) { offers.set(r.id, { ...r }); return offers.get(r.id); },
    async updateOffer(id, patch) { const o = offers.get(id); if (!o) return null; offers.set(id, { ...o, ...patch }); return offers.get(id); },
    async countOpenPosts(owner) { return [...posts.values()].filter((p) => p.owner_id === owner && p.status === 'open').length; },
    async countPendingOffers(buyer) { return [...offers.values()].filter((o) => o.buyer_id === buyer && o.status === 'pending').length; },
    async officePosts(upz) { return [...posts.values()].filter((p) => !upz || p.upazila === upz).sort(desc).slice(0, 300); },
    async officeOffers(upz) { const ids = new Set([...posts.values()].filter((p) => !upz || p.upazila === upz).map((p) => p.id)); return [...offers.values()].filter((o) => ids.has(o.post_id)).sort(desc).slice(0, 500); },
  };
}

export function sqlBazarStore(sql) {
  const one = async (q, p) => (await sql(q, p))[0] ?? null;
  return {
    kind: 'live',
    account: (id) => one('SELECT id, role, name, phone, upazila, status FROM agros_accounts WHERE id = $1', [id]),
    board: ({ crop, upazila }) => sql(`SELECT * FROM agros_bazar_posts WHERE status = 'open' AND ($1::text IS NULL OR crop ILIKE '%' || $1 || '%') AND ($2::text IS NULL OR upazila = $2) ORDER BY created_at DESC LIMIT 60`, [crop || null, upazila || null]),
    post: (id) => one('SELECT * FROM agros_bazar_posts WHERE id = $1', [id]),
    insertPost: (r) => one(`INSERT INTO agros_bazar_posts (id, owner_id, owner_name, owner_role, upazila, crop, qty_kg, left_kg, price_bdt_per_kg, ready_on, photo, note, status, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14) RETURNING *`, [r.id, r.owner_id, r.owner_name, r.owner_role, r.upazila, r.crop, r.qty_kg, r.left_kg, r.price_bdt_per_kg, r.ready_on, r.photo, r.note, r.status, r.created_at]),
    // Optimistic: the update only lands if the post is still as it was read, so two accepts cannot oversell.
    updatePost: (id, p, expect) => (expect
      ? one('UPDATE agros_bazar_posts SET left_kg = $2, status = $3, updated_at = $4 WHERE id = $1 AND left_kg = $5 AND status = $6 RETURNING *', [id, p.left_kg, p.status, p.updated_at, expect.left_kg, expect.status])
      : one('UPDATE agros_bazar_posts SET status = $2, updated_at = $3 WHERE id = $1 RETURNING *', [id, p.status, p.updated_at])),
    postsOf: (owner) => sql('SELECT * FROM agros_bazar_posts WHERE owner_id = $1 ORDER BY created_at DESC LIMIT 100', [owner]),
    offersOnPostsOf: (owner) => sql('SELECT o.* FROM agros_bazar_offers o JOIN agros_bazar_posts p ON p.id = o.post_id WHERE p.owner_id = $1 ORDER BY o.created_at DESC LIMIT 300', [owner]),
    offersOf: (buyer) => sql('SELECT * FROM agros_bazar_offers WHERE buyer_id = $1 ORDER BY created_at DESC LIMIT 200', [buyer]),
    offersOn: (postId) => sql('SELECT * FROM agros_bazar_offers WHERE post_id = $1', [postId]),
    offer: (id) => one('SELECT * FROM agros_bazar_offers WHERE id = $1', [id]),
    insertOffer: (r) => one(`INSERT INTO agros_bazar_offers (id, post_id, buyer_id, buyer_name, qty_kg, price_bdt_per_kg, message, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [r.id, r.post_id, r.buyer_id, r.buyer_name, r.qty_kg, r.price_bdt_per_kg, r.message, r.status, r.created_at]),
    updateOffer: (id, p) => one('UPDATE agros_bazar_offers SET status = $2, note = $3, answered_at = $4 WHERE id = $1 RETURNING *', [id, p.status, p.note ?? null, p.answered_at]),
    countOpenPosts: async (owner) => Number((await one("SELECT count(*)::int n FROM agros_bazar_posts WHERE owner_id = $1 AND status = 'open'", [owner]))?.n ?? 0),
    countPendingOffers: async (buyer) => Number((await one("SELECT count(*)::int n FROM agros_bazar_offers WHERE buyer_id = $1 AND status = 'pending'", [buyer]))?.n ?? 0),
    officePosts: (upz) => sql('SELECT * FROM agros_bazar_posts WHERE ($1::text IS NULL OR upazila = $1) ORDER BY created_at DESC LIMIT 300', [upz]),
    officeOffers: (upz) => sql('SELECT o.* FROM agros_bazar_offers o JOIN agros_bazar_posts p ON p.id = o.post_id WHERE ($1::text IS NULL OR p.upazila = $1) ORDER BY o.created_at DESC LIMIT 500', [upz]),
  };
}

let devStore = null;
const defaultLimit = dbRateLimit((env) => sqlClient(env.DATABASE_URL));

export function makeBazarHandler({ env = process.env, store: storeIn, rateLimit = defaultLimit, now = () => new Date() } = {}) {
  const hosted = isHostedRuntime(env);
  const missing = missingAccountsConfig(env);
  const secret = sessionSecret(env);
  const mode = storeIn ? storeIn.kind : !missing.length ? 'live' : hosted ? 'off' : 'dev-memory';
  const getStore = () => storeIn ?? (mode === 'live' ? sqlBazarStore(sqlClient(env.DATABASE_URL)) : mode === 'dev-memory' ? (devStore ??= memoryBazarStore(devAccountGet)) : null);
  const limited = async (req, res, scope, n, win) => {
    const r = await rateLimit(req, { scope, limit: n, windowSeconds: win }, env);
    if (r.ok) return false;
    sendErr(res, r.status ?? 503, 'Too many tries. Wait a little and try again.', 'অনেকবার চেষ্টা হয়েছে। একটু পরে আবার চেষ্টা করুন।');
    return true;
  };

  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    const store = getStore();
    if (!store || !secret) return sendErr(res, 503, 'The bazar is not live on this server yet.', 'বাজার এখনো এই সার্ভারে লাইভ নয়।');
    const q = req.query ?? {};

    if (req.method === 'GET' && !q.op) {
      const rows = await store.board({ crop: q.crop ? String(q.crop).slice(0, 40) : null, upazila: q.upazila ? String(q.upazila).slice(0, 60) : null });
      const viewer = (await readSession(req, secret))?.id ?? null;
      return res.status(200).json({ posts: rows.map((r) => showPost(toPost(r), viewer)) });
    }

    const me = await readSession(req, secret);
    if (!me) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
    const acct = await store.account(me.id);
    if (!acct) return sendErr(res, 401, 'Sign in first.', 'আগে সাইন ইন করুন।');
    const phoneOf = async (id) => (await store.account(id))?.phone ?? null;

    if (req.method === 'GET' && q.op === 'mine') {
      const myPosts = (await store.postsOf(acct.id)).map(toPost);
      const onMine = (await store.offersOnPostsOf(acct.id)).map(toOffer);
      const myOffersRaw = (await store.offersOf(acct.id)).map(toOffer);
      for (const o of onMine) if (o.status === 'accepted') o.buyerPhone = await phoneOf(o.buyerId);
      const myOffers = [];
      for (const o of myOffersRaw) {
        const p = toPost(await store.post(o.postId));
        myOffers.push({ ...o, post: p ? { id: p.id, crop: p.crop, ownerName: p.ownerName, upazila: p.upazila, priceBdtPerKg: p.priceBdtPerKg, status: p.status, photo: p.photo } : null, sellerPhone: o.status === 'accepted' && p ? await phoneOf(p.ownerId) : null });
      }
      return res.status(200).json({ myPosts: myPosts.map((p) => showPost(p, acct.id)), offersOnMine: onMine.map((o) => showOffer(o, acct.id)), myOffers: myOffers.map((o) => showOffer(o, acct.id)), unseen: unseen({ myPosts, offersOnMine: onMine, myOffers }, q.since ? String(q.since) : null), at: now().toISOString() });
    }

    if (req.method === 'GET' && q.op === 'office') {
      if (!['officer', 'admin'].includes(acct.role)) return sendErr(res, 403, 'Only the upazila office sees this.', 'শুধু উপজেলা অফিস দেখতে পারে।');
      const upz = acct.role === 'admin' ? null : acct.upazila;
      return res.status(200).json({ posts: (await store.officePosts(upz)).map((p) => showPost(toPost(p))), offers: (await store.officeOffers(upz)).map((o) => showOffer(toOffer(o))) });
    }
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }

    const parsed = parseBody(req.body);
    if (!parsed.ok || typeof parsed.value !== 'object' || parsed.value === null || Array.isArray(parsed.value)) return sendErr(res, 400, 'Bad request.');
    const body = parsed.value;
    if (JSON.stringify(body).length > LIMITS.photoChars + 4096) return sendErr(res, 413, 'Request too large.');
    const at = now().toISOString();
    const a = { id: acct.id, role: acct.role, status: acct.status, upazila: acct.upazila };

    if (body.op === 'post') {
      if (!canPost(a)) return sendErr(res, 403, 'Only active farmer and co-op accounts post crops.', 'শুধু চালু কৃষক ও সমিতি অ্যাকাউন্ট ফসল পোস্ট করতে পারে।');
      if (await limited(req, res, 'bazar-post', 20, 3600)) return;
      if ((await store.countOpenPosts(acct.id)) >= LIMITS.openPostsPerOwner) return sendErr(res, 409, 'Too many open posts; close some first.', 'খোলা পোস্ট অনেক বেশি; আগে কয়েকটি বন্ধ করুন।');
      const v = validatePost(body, { now: now() });
      if (!v.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
      const row = await store.insertPost(fromPost({ id: rid('bp'), ownerId: acct.id, ownerName: acct.name, ownerRole: acct.role, upazila: acct.upazila, ...v.value, leftKg: v.value.qtyKg, status: 'open', createdAt: at, updatedAt: at }));
      return res.status(201).json({ post: showPost(toPost(row), acct.id) });
    }

    if (body.op === 'close') {
      const id = String(body.postId ?? '');
      const p = POST_ID.test(id) ? await store.post(id) : null;
      if (!p || p.owner_id !== acct.id) return sendErr(res, 404, 'No such post of yours.', 'আপনার এমন পোস্ট নেই।');
      if (p.status !== 'open') return sendErr(res, 409, 'The post is not open.', 'পোস্টটি খোলা নেই।');
      await store.updatePost(id, { status: 'closed', updated_at: at });
      for (const o of await store.offersOn(id)) if (o.status === 'pending') await store.updateOffer(o.id, { status: 'declined', note: 'post closed', answered_at: at });
      return res.status(200).json({ ok: true });
    }

    if (body.op === 'offer') {
      const id = String(body.postId ?? '');
      const p = toPost(POST_ID.test(id) ? await store.post(id) : null);
      if (!p) return sendErr(res, 404, 'No such post.', 'এমন পোস্ট নেই।');
      if (!canOffer(a, p)) return sendErr(res, 403, 'Only active buyer and co-op accounts make offers, and not on their own posts.', 'শুধু চালু ক্রেতা ও সমিতি অ্যাকাউন্ট দর দিতে পারে, নিজের পোস্টে নয়।');
      if (await limited(req, res, 'bazar-offer', 60, 3600)) return;
      if ((await store.countPendingOffers(acct.id)) >= LIMITS.openOffersPerBuyer) return sendErr(res, 409, 'Too many offers waiting; withdraw some first.', 'অপেক্ষমাণ দর অনেক বেশি।');
      const v = validateOffer(p, body);
      if (!v.ok) return res.status(422).json({ error: { en: 'Some details need fixing.', bn: 'কিছু তথ্য ঠিক করতে হবে।' }, fields: v.errors });
      const row = await store.insertOffer({ id: rid('bo'), post_id: p.id, buyer_id: acct.id, buyer_name: acct.name, qty_kg: v.value.qtyKg, price_bdt_per_kg: v.value.priceBdtPerKg, message: v.value.message, status: 'pending', created_at: at });
      return res.status(201).json({ offer: showOffer(toOffer(row), acct.id) });
    }

    if (body.op === 'answer') {
      const oid = String(body.offerId ?? '');
      const o = OFFER_ID.test(oid) ? await store.offer(oid) : null;
      if (!o) return sendErr(res, 404, 'No such offer.', 'এমন দর নেই।');
      const post = toPost(await store.post(o.post_id));
      const offers = (await store.offersOn(o.post_id)).map(toOffer);
      if (!post || (post.ownerId !== acct.id && o.buyer_id !== acct.id)) return sendErr(res, 404, 'No such offer.', 'এমন দর নেই।');
      if (body.decision === 'accept' && acct.status !== 'active') return sendErr(res, 403, 'Your account is not active.', 'আপনার অ্যাকাউন্ট চালু নেই।');
      let out;
      try { out = answerOffer(post, offers, oid, String(body.decision ?? ''), { by: acct.id, at }); } catch (e) { return res.status(409).json({ error: { en: e.message, bn: e.message } }); }
      if (out.post !== post) {
        const saved = await store.updatePost(post.id, { left_kg: out.post.leftKg, status: out.post.status, updated_at: at }, { left_kg: post.leftKg, status: post.status });
        if (!saved) return res.status(409).json({ error: { en: 'The post changed meanwhile; look again.', bn: 'এর মধ্যে পোস্ট বদলে গেছে; আবার দেখুন।' } });
      }
      for (const x of out.offers) {
        const before = offers.find((y) => y.id === x.id);
        if (before.status !== x.status) await store.updateOffer(x.id, { status: x.status, note: x.note ?? null, answered_at: at });
      }
      return res.status(200).json({ post: showPost(out.post, acct.id), offer: showOffer(out.offers.find((x) => x.id === oid), acct.id) });
    }

    return sendErr(res, 400, 'Unknown operation.');
  };
}

export default makeBazarHandler();
