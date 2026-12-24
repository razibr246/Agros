import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { makeAccountsHandler, memoryStore, hashPassword } from './_accounts.js';
import { accountId } from '../src/engine/accounts.js';

const SECRET = 'a-test-session-secret-that-is-long-enough-1234', BOT = 'b'.repeat(64);
const PHONE = '01811223344';
const SMS = { AGROS_SESSION_SECRET: SECRET, BULKSMSBD_API_KEY: 'k', BULKSMSBD_SENDER_ID: 's' };
const TG = { AGROS_SESSION_SECRET: SECRET, TELEGRAM_BOT_USERNAME: 'agros_test_bot', AGROS_N8N_BOT_SECRET: BOT };
const farmer = { op: 'signup', role: 'farmer', name: 'আব্দুল হালিম', guardian: 'রহিম মিয়া', dob: '1985-04-12', nid: '1234567890', phone: PHONE, upazila: 'dhamrai', union: 'কুল্লা', address: 'কুল্লা গ্রাম', password: 'potatoes keep cold here', consent: true };

function setup(env, { clock = { t: Date.parse('2026-12-24T06:00:00Z') } } = {}) {
  const store = memoryStore(), sent = [];
  const fetchFn = async (url, o) => { sent.push(new URLSearchParams(String(o.body)).get('message') ?? String(o.body)); return { ok: true, status: 200, text: async () => '{"response_code":202}' }; };
  const h = makeAccountsHandler({ env, store, rateLimit: async () => ({ ok: true }), fetchFn, now: () => new Date(clock.t) });
  const call = async (req) => {
    const out = { status: 200, headers: {}, body: null };
    await h({ headers: {}, query: {}, method: 'POST', ...req }, { setHeader(k, v) { out.headers[k] = v; }, status(c) { out.status = c; return this; }, json(b) { out.body = b; return this; } });
    return out;
  };
  const post = (body, headers) => call({ body, headers: headers ?? {} });
  return { store, sent, post, call, clock, codeIn: () => /(\d{6})/.exec(sent.at(-1))[1], cookie: (r) => String(r.headers['Set-Cookie']).split(';')[0] };
}
const wrongOf = (c) => String((Number(c) + 1) % 1e6).padStart(6, '0');

describe('one-time codes', () => {
  it('by SMS: the code reaches the phone, not the page, and sign-up needs its proof', async () => {
    const x = setup(SMS);
    assert.deepEqual((await x.call({ method: 'GET', query: { channels: '1' } })).body, { sms: true, telegram: false, email: false, screen: false, required: true });
    assert.equal((await x.post(farmer)).body.fields.phone, 'otp');
    const s = await x.post({ op: 'otp_start', kind: 'phone', value: '০১৮১১-২২৩৩৪৪', channel: 'sms', purpose: 'signup' });
    assert.equal(s.status, 200);
    const code = x.codeIn();
    assert.ok(!JSON.stringify(s.body).includes(code), 'the answer never carries the code');
    assert.equal((await x.post({ op: 'otp_check', id: s.body.id, value: PHONE, code: wrongOf(code) })).status, 422);
    assert.equal((await x.post({ op: 'otp_check', id: s.body.id, value: '01999999999', code })).status, 422, 'the code belongs to one number');
    const ok = await x.post({ op: 'otp_check', id: s.body.id, value: PHONE, code });
    assert.equal(ok.body.confirmed, true);
    assert.equal((await x.post({ op: 'otp_check', id: s.body.id, value: PHONE, code })).status, 422, 'one use only');
    assert.equal((await x.post({ ...farmer, phone: '01999999999', phoneProof: ok.body.proof })).body.fields.phone, 'otp', 'a proof is for its own number');
    const r = await x.post({ ...farmer, phoneProof: ok.body.proof });
    assert.equal(r.status, 201);
    assert.equal(r.body.account.verified.phone, true);
    assert.match(r.headers['Set-Cookie'], /HttpOnly/, 'signed in at once');
  });

  it('five wrong tries or five minutes end a code; the store holds no code and no number', async () => {
    const x = setup(SMS);
    const { body: { id } } = await x.post({ op: 'otp_start', value: PHONE, channel: 'sms' });
    const code = x.codeIn(), row = JSON.stringify(await x.store.otp.get(id));
    assert.ok(!row.includes(code) && !row.includes(PHONE.slice(1)));
    for (let i = 0; i < 5; i++) await x.post({ op: 'otp_check', id, value: PHONE, code: wrongOf(code) });
    assert.equal((await x.post({ op: 'otp_check', id, value: PHONE, code })).status, 422);
    const b = await x.post({ op: 'otp_start', value: PHONE, channel: 'sms' });
    x.clock.t += 5 * 60e3 + 1;
    assert.equal((await x.post({ op: 'otp_check', id: b.body.id, value: PHONE, code: x.codeIn() })).status, 422);
  });

  it('one number cannot be flooded, and a daily total protects the SMS bill', async () => {
    const x = setup({ ...SMS, OTP_DAILY_MAX: '4' });
    const ask = (value) => x.post({ op: 'otp_start', value, channel: 'sms' });
    for (let i = 0; i < 3; i++) assert.equal((await ask(PHONE)).status, 200);
    assert.equal((await ask(PHONE)).status, 429);
    assert.equal((await ask('01811223345')).status, 200);
    assert.equal((await ask('01811223346')).body.why, 'full');
    assert.equal(x.sent.length, 4);
  });

  it('Telegram requests do not use up the SMS codes, and some are kept for a forgotten password', async () => {
    const x = setup({ ...SMS, ...TG, OTP_DAILY_MAX: '5' });
    const ask = (n, channel, purpose = 'signup') => x.post({ op: 'otp_start', value: `018112234${n}`, channel, purpose });
    for (let i = 10; i < 20; i++) assert.equal((await ask(i, 'telegram')).status, 200);
    for (let i = 20; i < 24; i++) assert.equal((await ask(i, 'sms')).status, 200);
    assert.equal((await ask(24, 'sms')).body.why, 'full', 'the fifth is kept');
    assert.notEqual((await ask(25, 'sms', 'reset')).body.why, 'full');
  });

  it('by Telegram: only the bot, only for the number that was typed', async () => {
    const x = setup(TG), bot = { 'x-agros-n8n-secret': BOT };
    const s = await x.post({ op: 'otp_start', value: PHONE, channel: 'telegram', purpose: 'signup' });
    const [, where, id] = /start=otp_([ls])([\w-]{22})$/.exec(s.body.link);
    assert.equal(where, 'l');
    assert.equal((await x.post({ op: 'otp_check', id, value: PHONE, code: '000000' })).status, 422, 'no code exists yet');
    assert.equal((await x.post({ op: 'otp_telegram', id, phone: PHONE })).status, 403);
    assert.equal((await x.post({ op: 'otp_telegram', id, phone: PHONE }, { 'x-agros-n8n-secret': 'x'.repeat(64) })).status, 403);
    assert.deepEqual((await x.post({ op: 'otp_telegram', id, phone: '+8801999999999' }, bot)).body, { ok: false, why: 'phone' });
    const { body } = await x.post({ op: 'otp_telegram', id, phone: '+8801811223344' }, bot);
    const ok = await x.post({ op: 'otp_check', id, value: PHONE, code: body.code });
    assert.equal((await x.post({ ...farmer, phoneProof: ok.body.proof })).body.account.verified.phone, true);
  });

  it('a number can be confirmed later, only by its own account and only once', async () => {
    const x = setup(TG), bot = { 'x-agros-n8n-secret': BOT };
    const signed = await x.post(farmer); assert.equal(signed.status, 201, 'Telegram is optional, so sign-up is not held up');
    assert.equal(signed.body.account.verified.phone, false);
    const cookie = { cookie: x.cookie(signed) };
    const proofFor = async (n) => {
      const s = await x.post({ op: 'otp_start', value: n, channel: 'telegram' }), id = /otp_[ls]([\w-]{22})$/.exec(s.body.link)[1];
      const { body } = await x.post({ op: 'otp_telegram', id, phone: n }, bot);
      return (await x.post({ op: 'otp_check', id, value: n, code: body.code })).body.proof;
    };
    const proof = await proofFor(PHONE);
    assert.equal((await x.post({ op: 'verify_phone', phoneProof: proof })).status, 401, 'signed in only');
    assert.equal((await x.post({ op: 'verify_phone', phoneProof: await proofFor('01999999999') }, cookie)).status, 422, 'another number proves nothing');
    assert.equal((await x.post({ op: 'verify_phone' }, cookie)).status, 422);
    const ok = await x.post({ op: 'verify_phone', phoneProof: proof }, cookie);
    assert.equal(ok.status, 200); assert.equal(ok.body.account.verified.phone, true);
    assert.equal((await x.post({ op: 'verify_phone', phoneProof: proof }, cookie)).status, 401, 'one use');
  });

  it('a code on the screen exists only on a local server, confirms nothing and opens nothing', async () => {
    const x = setup({ AGROS_SESSION_SECRET: SECRET });
    const s = await x.post({ op: 'otp_start', value: PHONE, channel: 'screen', purpose: 'signup' });
    const ok = await x.post({ op: 'otp_check', id: s.body.id, value: PHONE, code: s.body.demoCode });
    assert.equal(ok.body.confirmed, false);
    assert.equal((await x.post({ ...farmer, phoneProof: ok.body.proof, verified: { phone: true } })).body.account.verified.phone, false);
    assert.equal((await x.post({ op: 'otp_start', value: PHONE, channel: 'screen', purpose: 'reset' })).status, 503);
    const hosted = setup({ AGROS_SESSION_SECRET: SECRET, VERCEL: '1' });
    assert.equal((await hosted.post({ op: 'otp_start', value: PHONE, channel: 'screen' })).status, 503);
  });

  it('forgotten password: the phone’s owner sets a new one once, and older sessions end', async () => {
    const x = setup(TG), bot = { 'x-agros-n8n-secret': BOT };
    const old = x.cookie(await x.post(farmer));
    const me = (cookie) => x.call({ method: 'GET', headers: { cookie } });
    assert.equal((await me(old)).status, 200);
    const prove = async (purpose) => {
      const id = /otp_l([\w-]{22})$/.exec((await x.post({ op: 'otp_start', value: PHONE, channel: 'telegram', purpose })).body.link)[1];
      const { body: { code } } = await x.post({ op: 'otp_telegram', id, phone: PHONE }, bot);
      return (await x.post({ op: 'otp_check', id, value: PHONE, code })).body.proof;
    };
    const set = (proof, password) => x.post({ op: 'reset', role: 'farmer', proof, password });
    assert.equal((await set(await prove('signup'), 'a brand new password')).status, 401, 'a sign-up proof does not open an account');
    const p = await prove('reset');
    assert.equal((await set(p, 'short')).body.fields.password, 'short');
    assert.equal((await set(p, 'a brand new password')).status, 200);
    assert.equal((await set(p, 'another new password')).status, 401, 'a proof resets once');
    assert.equal((await me(old)).status, 401);
    assert.equal((await x.post({ op: 'login', role: 'farmer', phone: PHONE, password: 'a brand new password' })).status, 200);
  });
});

describe('land, resubmission and the office', () => {
  const land = { holding: 'own', area: 2, unit: 'bigha', mouza: 'Kulla', khatian: '123', dag: '456' };
  const officer = async (x) => {
    const id = accountId('01700000001', 'officer');
    await x.store.insert({ id, role: 'officer', name: 'UAO Dhamrai', phone: '01700000001', upazila: 'dhaka-dhamrai', details: {}, status: 'active', password_hash: await hashPassword('office of dhamrai 2026'), created_at: 'x' });
    return { id, cookie: x.cookie(await x.post({ op: 'login', role: 'officer', phone: '01700000001', password: 'office of dhamrai 2026' })) };
  };
  it('a farmer sends land later; the officer’s answer is about the entry they looked at', async () => {
    const x = setup(TG), o = await officer(x);
    const mine = { cookie: x.cookie(await x.post(farmer)) };
    assert.deepEqual((await x.post({ op: 'land', land: { ...land, dag: '' } }, mine)).body.fields, { dag: 'dag' });
    const first = (await x.post({ op: 'land', land }, mine)).body.account;
    assert.equal(first.agent.verdict, 'office');
    const q = (await x.call({ method: 'GET', query: { op: 'queue' }, headers: { cookie: o.cookie } })).body.queue;
    assert.equal(q[0].land.dag, '456');
    x.clock.t += 60e3;
    await x.post({ op: 'land', land: { ...land, dag: '999' } }, mine);
    const say = (landAt) => x.post({ op: 'review', id: first.id, decision: 'land_ok', landAt }, { cookie: o.cookie });
    assert.equal((await say(first.land.at)).status, 409, 'the farmer changed it meanwhile');
    x.clock.t += 60e3;
    const now = (await x.call({ method: 'GET', headers: mine })).body.account;
    assert.equal((await say(now.land.at)).body.account.land.state, 'seen');
    assert.equal(now.status, 'active');
  });
  it('a rejected account is fixed with its own password only; a suspended officer’s cookie is worth nothing', async () => {
    const x = setup(TG), o = await officer(x);
    const seller = { ...farmer, role: 'seller', nameEn: 'Abdul Halim', gender: 'male', postCode: '1350', businessName: 'Halim Store', tradeLicence: 'TL 1234', sells: ['grocery'] };
    const id = (await x.post(seller)).body.account.id;
    const review = (decision, note) => x.post({ op: 'review', id, decision, note }, { cookie: o.cookie });
    assert.equal((await x.post({ ...seller, resubmit: true })).status, 409, 'still waiting');
    assert.equal((await review('reject', 'trade licence number is wrong')).status, 200);
    assert.equal((await x.post({ ...seller, resubmit: true, password: 'someone else is typing' })).status, 401);
    const again = await x.post({ ...seller, resubmit: true, tradeLicence: 'TL 5678' });
    assert.deepEqual([again.status, again.body.account.status, again.body.account.details.tradeLicence], [200, 'pending', 'TL 5678']);
    await x.store.update(o.id, { status: 'suspended' });
    assert.equal((await review('approve')).status, 403);
  });
  it('a number used by someone else is told to the office, never to the applicant', async () => {
    const x = setup(TG), o = await officer(x);
    await x.post(farmer);
    const r = await x.post({ ...farmer, phone: '01811223399', land });
    assert.ok(!JSON.stringify(r.body).includes('same_'));
    const q = (await x.call({ method: 'GET', query: { op: 'queue' }, headers: { cookie: o.cookie } })).body.queue;
    assert.ok(q[0].agent.items.some((i) => i.id === 'same_nid'));
  });
});
