import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { detectRedLines } from '../src/engine/replyCheck.js';

// Zapier Catch Hook bridge for Crop Doctor SAAO escalations and Chakra Agent human-approved advisories.
// Requires ZAPIER_WEBHOOK_URL in server environment; never runs without explicit human approval (approvedByHuman === true)
// and Red-Line safety clearance.
const ALLOWED_EVENTS = new Set([
  'crop_doctor_escalation',
  'chakra_advisory',
  'chakra_report',
  'buyer_order_escrow',
  'exchange_transfer_dispatch',
  'officer_triage_sms',
  'farmer_harvest_listed',
]);

export function isValidWebhookUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    return u.protocol === 'https:' && Boolean(u.hostname);
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'method not allowed' });
  }

  const webhookUrl = process.env.ZAPIER_WEBHOOK_URL;
  if (!isValidWebhookUrl(webhookUrl)) {
    return res.status(503).json({ error: 'zapier webhook not configured' });
  }

  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ error: 'bad json' });
  const body = parsed.value ?? {};

  const event = String(body.event ?? '');
  if (!ALLOWED_EVENTS.has(event)) {
    return res.status(400).json({ error: 'unknown zapier event' });
  }

  if (body.approvedByHuman !== true) {
    return res.status(403).json({ error: 'human approval required before external dispatch' });
  }

  const lang = body.lang === 'en' ? 'en' : 'bn';
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
  const textToCheck = JSON.stringify(payload).slice(0, 8000);
  const red = detectRedLines({ reply: textToCheck, message: textToCheck, untrusted: [textToCheck], checkPpePhi: false });
  if (red.blocked) {
    return res.status(422).json({ error: 'blocked by safety red-line protocol', rules: red.rules });
  }

  const blocked = await rateLimitResponse(req, res, { scope: 'zapier', limit: 30, windowSeconds: 3600 });
  if (blocked) return blocked;

  const cleanPayload = {
    source: 'agros',
    event,
    lang,
    approvedByHuman: true,
    at: new Date().toISOString(),
    data: {
      ...payload,
      // Never forward oversized inline base64 blobs to Zapier webhooks
      croppedImageB64: undefined,
      image: undefined,
    },
  };

  try {
    const r = await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cleanPayload),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      return res.status(502).json({ error: `zapier webhook returned ${r.status}` });
    }
    return res.status(200).json({ ok: true, event, at: Date.now() });
  } catch (e) {
    return res.status(e?.name === 'TimeoutError' ? 504 : 502).json({ error: 'zapier webhook unreachable' });
  }
}
