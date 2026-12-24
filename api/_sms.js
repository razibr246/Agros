// Sends an officer-approved SMS. Two ways out, whichever is set on the server:
//   an Android phone with its own SIM (SMSGate, open source: https://docs.sms-gate.app/integration/api/)
//     SMS_GATE_URL (https://api.sms-gate.app/3rdparty/v1/messages, or http://<phone's IP>:8080/message on the same Wi-Fi),
//     SMS_GATE_USER, SMS_GATE_PASSWORD
//   a Bangladeshi bulk SMS account (https://bulksmsbd.com/bulksms-api-bangladesh.php)
//     BULKSMSBD_API_KEY, BULKSMSBD_SENDER_ID
// SMS_ALLOW_ONLY (comma-separated numbers), when set, refuses every other number: use it while testing.
//   POST /api/sms { to: ['01…'], text, approvedByHuman: true } -> { ok, via, accepted, parts }
//   GET  /api/sms -> { ready, via }
// Only a signed-in, active officer or admin may send; the text passes the red-line check; numbers are never logged and
// never returned. "accepted" means the gateway took the message, not that the phone received it.
import { parseBody } from './_body.js';
import { sendErr, setSecurityHeaders, sqlClient, sha256Hex, appendAuditLog } from './_platform.js';
import { readLiveSession, accountReader, sessionSecret, missingAccountsConfig, dbRateLimit } from './_accounts.js';
import { SMS_LIMITS, smsConfig, smsNumbers, sendSms } from './_smsSend.js';
import { smsParts } from '../src/engine/text.js';
import { detectRedLines } from '../src/engine/replyCheck.js';

export { SMS_LIMITS, smsConfig, smsNumbers, sendSms };

const defaultLimit = dbRateLimit((env) => sqlClient(env.DATABASE_URL));
export function makeSmsHandler({ env = process.env, fetchFn = fetch, accountOf = accountReader(env), audit, rateLimit = defaultLimit } = {}) {
  const live = !missingAccountsConfig(env).length;
  const log = audit ?? (live ? (e) => appendAuditLog(sqlClient(env.DATABASE_URL), e) : async () => {});
  return async function handler(req, res) {
    setSecurityHeaders(res);
    res.setHeader('Cache-Control', 'no-store');
    const cfg = smsConfig(env);
    if (req.method === 'GET') return res.status(200).json({ ready: Boolean(cfg), via: cfg?.via ?? null });
    if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return sendErr(res, 405, 'Method not allowed.'); }
    if (!cfg) return sendErr(res, 503, 'No SMS gateway is set on this server.', 'এই সার্ভারে এসএমএস গেটওয়ে বসানো নেই।');
    const me = await readLiveSession(req, sessionSecret(env), accountOf);
    if (!me) return sendErr(res, 401, 'Sign in with an office account first.', 'আগে অফিসের অ্যাকাউন্টে সাইন ইন করুন।');
    if (!['officer', 'admin'].includes(me.role) || me.status !== 'active') return sendErr(res, 403, 'Only the upazila office may send this.', 'শুধু উপজেলা অফিস এটি পাঠাতে পারে।');
    const parsed = parseBody(req.body), body = parsed.value ?? {};
    if (!parsed.ok) return sendErr(res, 400, 'Bad request.', 'অনুরোধ ঠিক নয়।');
    if (body.approvedByHuman !== true) return sendErr(res, 403, 'An officer must read and approve the message.', 'কর্মকর্তাকে বার্তাটি পড়ে অনুমোদন দিতে হবে।');
    const text = String(body.text ?? '').trim(), { parts } = smsParts(text);
    if (!parts || parts > SMS_LIMITS.parts) return sendErr(res, 400, `The message must fit in ${SMS_LIMITS.parts} SMS parts.`, 'বার্তাটি ৪ ভাগের মধ্যে রাখুন।');
    const to = smsNumbers(body.to, env);
    if (!to.ok) return sendErr(res, 400, { number: 'A mobile number is not right.', allow_list: 'This number is not on the test list.', too_many: 'Too many numbers at once.' }[to.why], { number: 'কোনো একটি মোবাইল নম্বর ঠিক নয়।', allow_list: 'নম্বরটি পরীক্ষার তালিকায় নেই।', too_many: 'একবারে এত নম্বরে পাঠানো যায় না।' }[to.why]);
    const red = detectRedLines({ reply: text, message: '', untrusted: [text], checkPpePhi: true });
    if (red.blocked) return res.status(422).json({ error: { en: 'The safety check stopped this message.', bn: 'নিরাপত্তা যাচাই বার্তাটি আটকেছে।' }, rules: red.rules });
    const rate = await rateLimit(req, { scope: 'sms', limit: 30, windowSeconds: 3600 }, env);
    if (!rate.ok) return sendErr(res, rate.status ?? 429, 'Too many messages; try later.', 'অনেক বার্তা হয়েছে; পরে চেষ্টা করুন।');
    let out;
    try { out = await sendSms({ numbers: to.list, text }, cfg, fetchFn); } catch { out = { ok: false, code: 'unreachable' }; }
    await log({ entityType: 'sms', entityId: `SMS-${sha256Hex(`${me.id}|${Date.now()}|${text}`).slice(0, 12)}`, actorSub: me.id, actorRole: me.role, action: out.ok ? 'sms_accepted' : 'sms_refused', payload: { textSha: sha256Hex(text), recipients: to.list.length, parts, via: cfg.via } });
    if (!out.ok) return res.status(502).json({ error: { en: `The gateway did not take the message (${out.code}).`, bn: 'গেটওয়ে বার্তাটি নেয়নি।' } });
    return res.status(200).json({ ok: true, via: cfg.via, accepted: to.list.length, parts });
  };
}
export default makeSmsHandler();
