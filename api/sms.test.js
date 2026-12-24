import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT } from 'jose';
import { makeSmsHandler, smsConfig, smsNumbers, sendSms } from './_sms.js';
import { sessionSecret, passwordMark } from './_accounts.js';

const N = '01700000000'; // an example number, never a person's
const PHONE = { SMS_GATE_URL: 'https://api.sms-gate.app/3rdparty/v1/messages', SMS_GATE_USER: 'u', SMS_GATE_PASSWORD: 'p' };
const res = () => ({ code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } });
const token = (role, pv = passwordMark({ password_hash: 'h' })) => new SignJWT({ role, upz: 'dhamrai', pv }).setProtectedHeader({ alg: 'HS256' }).setSubject('AC-1').setIssuer('agros').setAudience('agros-accounts').setExpirationTime('5m').sign(sessionSecret({}));
async function post(body, { env = PHONE, role = 'officer', status = 'active', hash = 'h', pv } = {}) {
  const calls = [], audit = [], r = res();
  const h = makeSmsHandler({ env, accountOf: async (id) => ({ id, role, upazila: 'dhamrai', status, password_hash: hash }), audit: async (e) => audit.push(e), rateLimit: async () => ({ ok: true }), fetchFn: async (url, init) => { calls.push({ url, init }); return new Response('{"response_code":202}', { status: 202 }); } });
  await h({ method: 'POST', headers: role ? { authorization: `Bearer ${await token(role, pv)}` } : {}, body }, r);
  return { r, calls, audit };
}
const good = { to: [N], text: 'কাল বৃষ্টি হতে পারে, আজ সেচ দেবেন না।', approvedByHuman: true };

test('sends an approved message once and keeps the number out of the log and the answer', async () => {
  const { r, calls, audit } = await post({ ...good, to: [N, '+8801700000000'] });
  assert.deepEqual([r.code, r.body.accepted, r.body.parts, calls.length], [200, 1, 1, 1]);
  assert.deepEqual(JSON.parse(calls[0].init.body), { textMessage: { text: good.text }, phoneNumbers: ['+8801700000000'] });
  assert.doesNotMatch(JSON.stringify([audit, r.body]), /1700000000/);
});
test('refuses everyone but an active officer who approved it', async () => {
  for (const [body, opt, code] of [[good, { role: null }, 401], [good, { hash: 'changed since' }, 401], [good, { pv: null }, 401], [good, { role: 'farmer' }, 403], [good, { status: 'suspended' }, 403], [{ ...good, approvedByHuman: 'yes' }, {}, 403], [good, { env: {} }, 503]]) {
    const { r, calls } = await post(body, opt);
    assert.deepEqual([r.code, calls.length], [code, 0]);
  }
});
test('refuses a wrong number, a long text, a banned pesticide and a number off the test list', async () => {
  for (const [body, opt, code] of [[{ ...good, to: ['12345'] }, {}, 400], [{ ...good, text: 'ক'.repeat(300) }, {}, 400], [{ ...good, text: 'Use Furadan now' }, {}, 422], [good, { env: { ...PHONE, SMS_ALLOW_ONLY: '01800000000' } }, 400]]) {
    const { r, calls } = await post(body, opt);
    assert.deepEqual([r.code, calls.length], [code, 0]);
  }
});
test('a phone gateway over plain http is allowed only inside the local network', () => {
  assert.equal(smsConfig({ ...PHONE, SMS_GATE_URL: 'http://192.168.0.5:8080/message' }).via, 'phone');
  assert.equal(smsConfig({ ...PHONE, SMS_GATE_URL: 'http://example.com/message' }), null);
  assert.equal(smsNumbers([N], {}).list[0], '8801700000000');
});
test('BulkSMSBD: a 200 with an error code is a failure, and the key is never in the URL', async () => {
  let url; const f = async (u) => { url = String(u); return new Response('{"response_code":1007}'); };
  assert.deepEqual(await sendSms({ numbers: ['8801700000000'], text: 'x' }, smsConfig({ BULKSMSBD_API_KEY: 'secret-key', BULKSMSBD_SENDER_ID: 's' }), f), { ok: false, code: 1007 });
  assert.doesNotMatch(url, /secret-key/);
});
