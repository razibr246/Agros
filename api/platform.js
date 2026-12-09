// Unified Platform Router (keeps total Vercel Serverless Functions <= 12 on Hobby plan).
// vercel.json rewrites /api/{users,market,community,escrow,analytics} -> /api/platform?domain=<name>.
import usersHandler from './_users.js';
import marketHandler from './_market.js';
import communityHandler from './_community.js';
import escrowHandler from './_escrow.js';
import analyticsHandler from './_analytics.js';
import { setSecurityHeaders, sendErr } from './_platform.js';

const ROUTES = {
  users: usersHandler,
  market: marketHandler,
  community: communityHandler,
  escrow: escrowHandler,
  analytics: analyticsHandler,
};

export default async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST');
    return sendErr(res, 405, 'Method not allowed.');
  }
  const rawDomain = req.query?.domain || String(req.url || '').split('?')[0].split('/').pop();
  const fn = ROUTES[String(rawDomain || '').toLowerCase()];
  if (!fn) {
    return sendErr(res, 404, 'Unknown platform API domain.');
  }
  return fn(req, res);
}
