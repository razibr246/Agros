// Unified Platform Router: the Hobby plan deploys at most 12 Serverless Functions, so light endpoints share this one.
// vercel.json rewrites /api/{users,market,community,escrow,analytics,accounts,trade,bazar,health,n8n,zapier,sensors,srdi,agents,secondlook,sms,anchor,connect,track}
// -> /api/platform?domain=<name>. A new light endpoint goes here (as api/_<name>.js), not in a new api/<name>.js.
import usersHandler from './_users.js';
import marketHandler from './_market.js';
import communityHandler from './_community.js';
import escrowHandler from './_escrow.js';
import analyticsHandler from './_analytics.js';
import accountsHandler from './_accounts.js';
import tradeHandler from './_trade.js';
import bazarHandler from './_bazar.js';
import healthHandler from './_health.js';
import n8nHandler from './_n8n.js';
import zapierHandler from './_zapier.js';
import sensorsHandler from './_sensors.js';
import srdiHandler from './_srdi.js';
import agentsHandler from './_agents.js';
import secondLookHandler from './_secondlook.js';
import smsHandler from './_sms.js';
import anchorHandler from './_anchor.js';
import connectHandler from './_connect.js';
import trackHandler from './_track.js';
import memoryHandler from './_memory.js';
import gpsHandler from './_gps.js';
import { setSecurityHeaders, sendErr } from './_platform.js';

const ROUTES = {
  users: usersHandler,
  market: marketHandler,
  community: communityHandler,
  escrow: escrowHandler,
  analytics: analyticsHandler,
  accounts: accountsHandler,
  trade: tradeHandler,
  bazar: bazarHandler,
  health: healthHandler,
  n8n: n8nHandler,
  zapier: zapierHandler,
  sensors: sensorsHandler,
  srdi: srdiHandler,
  agents: agentsHandler,
  secondlook: secondLookHandler,
  sms: smsHandler,
  anchor: anchorHandler,
  connect: connectHandler,
  track: trackHandler,
  memory: memoryHandler,
  gps: gpsHandler,
};

export default async function handler(req, res) {
  setSecurityHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'POST', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, HEAD');
    return sendErr(res, 405, 'Method not allowed.');
  }
  const rawDomain = req.query?.domain || String(req.url || '').split('?')[0].split('/').pop();
  const fn = ROUTES[String(rawDomain || '').toLowerCase()];
  if (!fn) {
    return sendErr(res, 404, 'Unknown platform API domain.');
  }
  return fn(req, res);
}
