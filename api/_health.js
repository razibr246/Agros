import { geminiKeys } from './_keypool.js';
import { isHostedRuntime } from './_runtime.js';
import { isValidWebhookUrl } from './_zapier.js';
import { isValidN8nWebhookUrl } from './_n8n.js';
import { ollamaConfig } from './_ollama.js';
import { smsConfig } from './_sms.js';
import { rateStoreKind } from './_rateLimit.js';

// Read-only health & readiness endpoint for uptime probes, Vercel edge checks, and Agros Bot.
// Reports only boolean capability flags — never leaks keys, tokens, or connection strings.
export function buildHealthReport(env = process.env) {
  const hosted = isHostedRuntime(env);
  const geminiCount = geminiKeys(env).length;
  const anthropic = Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN);
  const upstash = Boolean((env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL) && (env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN));
  const postgres = Boolean(env.POSTGRES_URL || env.DATABASE_URL);
  const auth0 = Boolean(env.AUTH0_DOMAIN && (env.AUTH0_AUDIENCE || env.VITE_AUTH0_CLIENT_ID));
  const zapier = isValidWebhookUrl(env.ZAPIER_WEBHOOK_URL);
  const n8n = isValidN8nWebhookUrl(env.N8N_WEBHOOK_URL);
  const ollama = ollamaConfig(env).enabled;
  const escrow = Boolean(env.ESCROW_WEBHOOK_SECRET && postgres);

  const aiReady = geminiCount > 0 || anthropic || ollama;
  const rateStore = rateStoreKind(env);
  const rateLimitReady = !hosted || Boolean(rateStore);
  const ok = rateLimitReady;

  return {
    ok,
    service: 'agros-api',
    runtime: hosted ? 'production' : 'local',
    schemaVersion: '2026-12-enterprise',
    platformDomains: 21,
    aiReady,
    rateLimitReady,
    rateStore: rateStore ?? 'none',
    capabilities: {
      geminiKeysConfigured: geminiCount,
      anthropic,
      ollama,
      upstash,
      postgres,
      auth0,
      zapier,
      n8n,
      escrow,
      sms: Boolean(smsConfig(env)),
      platformLive: postgres && upstash && auth0,
    },
    security: {
      // Static design flags declared by the schema/code; live DB trigger verification runs via scripts/db/verify_schema.mjs.
      verifiedAtRuntime: false,
      sha256AuditChain: true,
      immutableAuditTriggers: true,
      doubleEntryLedger: true,
      transactionalOutbox: true,
      optimisticLocking: true,
      idempotencyKeys: true,
      timingSafeOtp: true,
      otpBruteForceLockout: true,
      webhookReplayGuard: true,
      compositeKeysetPagination: true,
      sqlTransientRetry: true,
    },
    at: new Date().toISOString(),
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const report = buildHealthReport(process.env);
  return res.status(report.ok ? 200 : 503).json(report);
}
