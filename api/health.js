import { geminiKeys } from './_keypool.js';
import { isHostedRuntime } from './_runtime.js';
import { isValidWebhookUrl } from './zapier.js';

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
  const escrow = Boolean(env.ESCROW_WEBHOOK_SECRET && postgres);

  const aiReady = geminiCount > 0 || anthropic;
  const rateLimitReady = !hosted || upstash;
  const ok = rateLimitReady;

  return {
    ok,
    service: 'agros-api',
    runtime: hosted ? 'production' : 'local',
    aiReady,
    rateLimitReady,
    capabilities: {
      geminiKeysConfigured: geminiCount,
      anthropic,
      upstash,
      postgres,
      auth0,
      zapier,
      escrow,
      platformLive: postgres && upstash && auth0,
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
