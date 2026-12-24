// The SMS gateway itself: which one is set, which numbers it may reach, and the sending. Used by the office's approved
// messages (api/_sms.js, where the settings are explained) and by sign-up codes (api/_otp.js).
import { normalisePhone } from '../src/engine/officerRegistry.js';

export const SMS_LIMITS = { recipients: 50, parts: 4 };

const isPrivateHost = (h) => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
export function smsConfig(env = process.env) {
  if (env.SMS_GATE_URL && env.SMS_GATE_USER && env.SMS_GATE_PASSWORD) {
    try {
      const u = new URL(env.SMS_GATE_URL);
      // a password in clear text is acceptable only inside the office's own network
      if (u.protocol === 'https:' || (u.protocol === 'http:' && isPrivateHost(u.hostname))) return { via: 'phone', url: u.href, user: env.SMS_GATE_USER, password: env.SMS_GATE_PASSWORD };
    } catch { /* not a URL */ }
    return null;
  }
  if (env.BULKSMSBD_API_KEY && env.BULKSMSBD_SENDER_ID) return { via: 'bulksmsbd', key: env.BULKSMSBD_API_KEY, sender: env.BULKSMSBD_SENDER_ID };
  return null;
}

// The numbers as 8801…, each once; anything that is not a Bangladeshi mobile number, or not on the test list, is refused.
export function smsNumbers(to, env = process.env) {
  const phones = (Array.isArray(to) ? to : [to]).map((p) => normalisePhone(p));
  if (!phones.length || phones.some((p) => !p)) return { ok: false, why: 'number' };
  const only = String(env.SMS_ALLOW_ONLY ?? '').split(',').map((p) => normalisePhone(p)).filter(Boolean);
  if (env.SMS_ALLOW_ONLY && phones.some((p) => !only.includes(p))) return { ok: false, why: 'allow_list' };
  const list = [...new Set(phones)].map((p) => `880${p.slice(-10)}`);
  return list.length > SMS_LIMITS.recipients ? { ok: false, why: 'too_many' } : { ok: true, list };
}

export async function sendSms({ numbers, text }, cfg, fetchFn = fetch) {
  const signal = AbortSignal.timeout(12_000);
  if (cfg.via === 'phone') {
    const r = await fetchFn(cfg.url, {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${cfg.user}:${cfg.password}`).toString('base64')}` },
      body: JSON.stringify({ textMessage: { text }, phoneNumbers: numbers.map((n) => `+${n}`) }),
    });
    return r.ok ? { ok: true } : { ok: false, code: r.status };
  }
  // POST, not GET: the key and the number must not end up in a URL log. The answer is 200 even when it fails: read the code.
  const r = await fetchFn('https://bulksmsbd.net/api/smsapi', {
    method: 'POST', signal, headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ api_key: cfg.key, type: 'text', senderid: cfg.sender, number: numbers.join(','), message: text }),
  });
  const body = await r.text();
  let code = null; try { code = Number(JSON.parse(body).response_code); } catch { code = Number(body.trim()) || null; }
  return r.ok && code === 202 ? { ok: true } : { ok: false, code: code ?? r.status };
}
