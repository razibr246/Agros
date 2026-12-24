// One-time codes that prove a mobile number (or an email address) belongs to the person typing it. Used by sign-up and
// by "I forgot my password" (ops otp_start, otp_check, otp_telegram and reset in api/_accounts.js).
//
// How a code reaches the person, best first:
//   sms       SMS_GATE_* or BULKSMSBD_* set (api/_smsSend.js). Sign-up then requires a proven number.
//   telegram  TELEGRAM_BOT_USERNAME + AGROS_N8N_BOT_SECRET set. The person opens the bot and shares their own contact;
//             the bot tells this server the number Telegram knows, and gives the code only if it is the number typed.
//   email     RESEND_API_KEY + OTP_EMAIL_FROM set; proves the email only, never the phone.
//   screen    a local server only, when no SMS gateway is set: the code is shown on the page and marked DEMO. It
//             proves nothing, so the number stays "not confirmed" for the office. Never on a hosted server.
//
// Rules: 6 digits from crypto.randomInt; the server keeps only an HMAC of it; 5 minutes, 5 tries, one use; at most
// 3 codes in 10 minutes and 8 a day for one number, and OTP_DAILY_MAX (300) a day for each way of sending, so nobody can run up
// the SMS bill and asking by Telegram, which costs nothing, does not use up the SMS codes. A fifth of them is kept for resets. The number is kept as an HMAC too. The answer to "send me a code" is the same whether or not the number has an
// account. A right code gives a short-lived signed proof bound to the number and the purpose.
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { safeEqualHex } from './_platform.js';
import { smsConfig, smsNumbers, sendSms } from './_smsSend.js';
import { isHostedRuntime } from './_runtime.js';
import { normalisePhone } from '../src/engine/officerRegistry.js';
import { normaliseEmail, OTP_TTL_MS, OTP_TRIES } from '../src/engine/accounts.js';
import { normDigits } from '../src/engine/landIds.js';
import { PROJECT_NAME } from '../src/config/brand.js';

export const OTP_LIMITS = { per10min: 3, perDay: 8, allPerDay: 300, telegramPerDay: 3000 };
const FOR_RESET = 0.2; // this share of the day's codes is kept for people who forgot their password
const PURPOSES = new Set(['signup', 'reset']);
const PROOF_MIN = { signup: 45, reset: 10 };

const msg = (en, bn) => ({ en, bn });
const FAIL = {
  target: [422, msg('Check the number or address.', 'নম্বর বা ঠিকানা ঠিক আছে কি না দেখুন।')],
  channel: [503, msg('Codes cannot be sent this way right now.', 'এখন এভাবে কোড পাঠানো যাচ্ছে না।')],
  often: [429, msg('Several codes were sent already. Wait ten minutes.', 'কয়েকবার কোড পাঠানো হয়েছে। দশ মিনিট পরে চেষ্টা করুন।')],
  full: [503, msg('No more codes can be sent today. Call the office.', 'আজ আর কোড পাঠানো যাবে না। অফিসে ফোন করুন।')],
  send: [502, msg('The code could not be sent. Try again.', 'কোড পাঠানো যায়নি। আবার চেষ্টা করুন।')],
  code: [422, msg('That code is not right, or its time is over.', 'কোডটি ঠিক নয়, বা সময় শেষ।')],
};
const no = (k) => ({ ok: false, why: k, status: FAIL[k][0], error: FAIL[k][1] });

/** Keeps codes for a local server with no database. */
export function memoryOtpStore() {
  const rows = new Map();
  return {
    async put(r) { rows.set(r.id, { ...r }); },
    async count(target, since, channel = null) { return [...rows.values()].filter((r) => (!target || r.target_hash === target) && (!channel || r.channel === channel) && r.created_at >= since).length; },
    async get(id) { return rows.get(id) ?? null; },
    async setCode(id, code_hash) { const r = rows.get(id); if (r) r.code_hash = code_hash; },
    async drop(id) { rows.delete(id); },
    async attempt(id, at) { const r = rows.get(id); if (!r || !r.code_hash || r.used_at || r.tries >= OTP_TRIES || r.expires_at <= at) return null; r.tries += 1; return { ...r }; },
    async use(id, at) { const r = rows.get(id); if (!r || r.used_at) return false; r.used_at = at; return true; },
    async spend(id, at) { const r = rows.get(id); if (!r || r.spent_at) return false; r.spent_at = at; return true; },
  };
}
export function sqlOtpStore(sql) {
  return {
    async put(r) {
      await sql("DELETE FROM agros_otp WHERE created_at < now() - interval '2 days'");
      await sql('INSERT INTO agros_otp (id, target_hash, kind, channel, purpose, code_hash, tries, expires_at, created_at) VALUES ($1,$2,$3,$4,$5,$6,0,$7,$8)', [r.id, r.target_hash, r.kind, r.channel, r.purpose, r.code_hash, r.expires_at, r.created_at]);
    },
    async count(target, since, channel = null) {
      const [r] = target ? await sql('SELECT count(*)::int AS n FROM agros_otp WHERE target_hash = $1 AND created_at >= $2', [target, since]) : await sql('SELECT count(*)::int AS n FROM agros_otp WHERE created_at >= $1 AND ($2::text IS NULL OR channel = $2)', [since, channel]);
      return Number(r?.n ?? 0);
    },
    async get(id) { return (await sql('SELECT * FROM agros_otp WHERE id = $1', [id]))[0] ?? null; },
    async setCode(id, h) { await sql('UPDATE agros_otp SET code_hash = $2 WHERE id = $1 AND used_at IS NULL', [id, h]); },
    async drop(id) { await sql('DELETE FROM agros_otp WHERE id = $1', [id]); },
    // One statement each, so two requests at once cannot get an extra try or use a code twice.
    async attempt(id, at) { return (await sql('UPDATE agros_otp SET tries = tries + 1 WHERE id = $1 AND code_hash IS NOT NULL AND used_at IS NULL AND tries < $2 AND expires_at > $3 RETURNING *', [id, OTP_TRIES, at]))[0] ?? null; },
    async use(id, at) { return (await sql('UPDATE agros_otp SET used_at = $2 WHERE id = $1 AND used_at IS NULL RETURNING id', [id, at])).length === 1; },
    async spend(id, at) { return (await sql('UPDATE agros_otp SET spent_at = $2 WHERE id = $1 AND spent_at IS NULL RETURNING id', [id, at])).length === 1; },
  };
}

export function otpChannels(env = process.env) {
  const sms = Boolean(smsConfig(env));
  return {
    sms,
    telegram: /^[A-Za-z0-9_]{5,32}$/.test(env.TELEGRAM_BOT_USERNAME ?? '') && String(env.AGROS_N8N_BOT_SECRET ?? '').length >= 32,
    email: Boolean(env.RESEND_API_KEY && env.OTP_EMAIL_FROM),
    screen: !sms && !isHostedRuntime(env),
    required: sms,
  };
}

export function makeOtp({ env = process.env, store, secret, now = () => new Date(), fetchFn = fetch }) {
  const mac = (...parts) => createHmac('sha256', secret).update(parts.join('|')).digest('hex');
  const targetHash = (kind, value) => mac('otp-target', kind, value);
  const codeHash = (id, code) => mac('otp-code', id, code);
  const newCode = () => String(randomInt(0, 1e6)).padStart(6, '0');
  const ago = (ms) => new Date(now().getTime() - ms).toISOString();
  const smsText = (code) => `${PROJECT_NAME} কোড: ${code}\n৫ মিনিট চলবে। কাউকে বলবেন না।`;

  async function deliver(channel, value, code) {
    if (channel === 'sms') {
      const to = smsNumbers(value, env);
      return to.ok && (await sendSms({ numbers: to.list, text: smsText(code) }, smsConfig(env), fetchFn)).ok;
    }
    const r = await fetchFn('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(12_000),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.RESEND_API_KEY}` },
      body: JSON.stringify({ from: env.OTP_EMAIL_FROM, to: [value], subject: `${PROJECT_NAME}: ${code}`, text: `আপনার ${PROJECT_NAME} কোড: ${code}\n৫ মিনিট চলবে। কাউকে বলবেন না।\n\nYour ${PROJECT_NAME} code: ${code}\nIt works for 5 minutes. Do not share it.` }),
    });
    return r.ok;
  }

  async function start({ kind = 'phone', value: raw, channel, purpose = 'signup' }) {
    const value = kind === 'phone' ? normalisePhone(raw) : kind === 'email' ? normaliseEmail(raw).value : null;
    if (!value || !PURPOSES.has(purpose)) return no('target');
    const on = otpChannels(env);
    const fits = kind === 'email' ? channel === 'email' || channel === 'screen' : ['sms', 'telegram', 'screen'].includes(channel);
    if (!fits || !on[channel]) return no('channel');
    // a code on the screen proves nothing, so it can never open an existing account
    if (purpose === 'reset' && (kind !== 'phone' || channel === 'screen')) return no('channel');
    const target = targetHash(kind, value);
    if (await store.count(target, ago(10 * 60e3)) >= OTP_LIMITS.per10min || await store.count(target, ago(864e5)) >= OTP_LIMITS.perDay) return no('often');
    const max = channel === 'telegram' ? OTP_LIMITS.telegramPerDay : Number(env.OTP_DAILY_MAX) || OTP_LIMITS.allPerDay;
    if (await store.count(null, ago(864e5), channel) >= (purpose === 'reset' ? max : max - Math.floor(max * FOR_RESET))) return no('full');
    const id = randomBytes(16).toString('base64url'), code = newCode(), at = now();
    await store.put({ id, target_hash: target, kind, channel, purpose, code_hash: channel === 'telegram' ? null : codeHash(id, code), tries: 0, used_at: null, spent_at: null, expires_at: new Date(at.getTime() + OTP_TTL_MS).toISOString(), created_at: at.toISOString() });
    const out = { ok: true, id, channel, expiresIn: OTP_TTL_MS / 1000 };
    // "l" or "s" tells the bot which server is asking: this computer's, or the live site's.
    if (channel === 'telegram') return { ...out, link: `https://t.me/${env.TELEGRAM_BOT_USERNAME}?start=otp_${isHostedRuntime(env) ? 's' : 'l'}${id}` };
    if (channel === 'screen') return { ...out, demoCode: code };
    let sent = false;
    try { sent = await deliver(channel, value, code); } catch { /* the gateway did not answer */ }
    // the row stays, so a gateway that fails still counts against the limits
    return sent ? out : no('send');
  }

  /** The bot asks with the number Telegram itself gave for this person. Only a match gets a code. */
  async function forTelegram({ id, phone: raw }) {
    const row = await store.get(String(id ?? '')), phone = normalisePhone(raw);
    if (!row || row.channel !== 'telegram' || row.used_at || new Date(row.expires_at) <= now()) return { ok: false, why: 'expired' };
    if (!phone || !safeEqualHex(row.target_hash, targetHash('phone', phone))) return { ok: false, why: 'phone' };
    const code = newCode();
    await store.setCode(row.id, codeHash(row.id, code));
    return { ok: true, code };
  }

  async function check({ id, code, kind = 'phone', value: raw }) {
    const value = kind === 'phone' ? normalisePhone(raw) : normaliseEmail(raw).value;
    const typed = normDigits(code).replace(/\D/g, '');
    const row = await store.attempt(String(id ?? ''), now().toISOString());
    if (!row || !value || !safeEqualHex(row.target_hash, targetHash(kind, value)) || !safeEqualHex(row.code_hash, codeHash(row.id, typed)) || !(await store.use(row.id, now().toISOString()))) {
      return { ...no('code'), left: row ? Math.max(0, OTP_TRIES - row.tries) : 0 };
    }
    const t = Math.floor(now().getTime() / 1000);
    const proof = await new SignJWT({ kind, pur: row.purpose, ch: row.channel })
      .setProtectedHeader({ alg: 'HS256' }).setSubject(value).setJti(row.id).setIssuer('agros').setAudience('agros-otp')
      .setIssuedAt(t).setExpirationTime(t + PROOF_MIN[row.purpose] * 60).sign(secret);
    return { ok: true, proof, confirmed: row.channel !== 'screen' };
  }

  async function readProof(proof, { kind = 'phone', purpose, value }) {
    if (typeof proof !== 'string') return null;
    try {
      const { payload: p } = await jwtVerify(proof, secret, { issuer: 'agros', audience: 'agros-otp', algorithms: ['HS256'], currentDate: now() });
      if (p.kind !== kind || p.pur !== purpose || (value !== undefined && p.sub !== value)) return null;
      return { value: p.sub, id: p.jti, confirmed: p.ch !== 'screen' };
    } catch { return null; }
  }
  return { start, forTelegram, check, readProof, spend: (id) => store.spend(id, now().toISOString()), channels: () => otpChannels(env) };
}
