import { parseBody } from './_body.js';
import { rateLimitResponse } from './_rateLimit.js';
import { detectRedLines } from '../src/engine/replyCheck.js';

// Self-hosted n8n workflow automation bridge for Agros agricultural alerts, escalations, and exchange dispatches.
// Requires N8N_WEBHOOK_URL in server environment (supports https:// or localhost/127.0.0.1 for self-hosted n8n).
// Enforces human approval (approvedByHuman === true), Red-Line safety clearance, and bounded 8s timeout.
export const ALLOWED_N8N_EVENTS = new Set([
  'flood_alert_dispatch',
  'pest_cluster_escalation',
  'crop_doctor_escalation',
  'exchange_transfer_match',
  'chakra_advisory',
  'buyer_order_escrow',
  'cold_storage_alert',
]);

export function isValidN8nWebhookUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol === 'https:') return Boolean(u.hostname);
    if (u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
    return false;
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

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!isValidN8nWebhookUrl(webhookUrl)) {
    return res.status(503).json({ error: 'n8n webhook not configured' });
  }

  const parsed = parseBody(req.body);
  if (!parsed.ok) return res.status(400).json({ error: 'bad json' });
  const body = parsed.value ?? {};

  const event = String(body.event ?? '');
  if (!ALLOWED_N8N_EVENTS.has(event)) {
    return res.status(400).json({ error: 'unknown n8n event' });
  }

  if (body.approvedByHuman !== true) {
    return res.status(403).json({ error: 'human approval required before external n8n workflow dispatch' });
  }

  const lang = body.lang === 'en' ? 'en' : 'bn';
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
  const textToCheck = JSON.stringify(payload).slice(0, 8000);
  const red = detectRedLines({ reply: textToCheck, message: textToCheck, untrusted: [textToCheck], checkPpePhi: false });
  if (red.blocked) {
    return res.status(422).json({ error: 'blocked by safety red-line protocol', rules: red.rules });
  }

  const blocked = await rateLimitResponse(req, res, { scope: 'n8n', limit: 30, windowSeconds: 3600 });
  if (blocked) return blocked;

  const cleanPayload = {
    source: 'agros',
    orchestrator: 'n8n',
    event,
    lang,
    approvedByHuman: true,
    upazila: typeof body.upazila === 'string' ? body.upazila.slice(0, 80) : undefined,
    sentAt: new Date().toISOString(),
    payload,
  };

  try {
    const headers = { 'content-type': 'application/json' };
    if (process.env.N8N_WEBHOOK_SECRET) {
      headers['x-agros-n8n-secret'] = process.env.N8N_WEBHOOK_SECRET;
    }
    const resp = await fetch(webhookUrl.trim(), {
      method: 'POST',
      headers,
      body: JSON.stringify(cleanPayload),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) {
      return res.status(502).json({ error: `n8n webhook returned ${resp.status}` });
    }
    return res.status(200).json({ ok: true, event, forwardedAt: cleanPayload.sentAt });
  } catch {
    return res.status(502).json({ error: 'n8n webhook unreachable' });
  }
}
