# Security and deployment status

This is an honest snapshot of the controls in this repository. It is not a penetration-test report or a production security certification.

## Current controls

- Server credentials are read from server-side environment variables; do not use a `VITE_` prefix.
- Hosted Vercel calls to `/api/doctor`, `/api/agent` and `/api/tts` use a Redis-backed per-client-IP counter. The default limits are 12 crop-photo reviews, 60 agent turns and 120 speech requests per hour. The limiter hashes the Vercel-provided client IP before using it in a Redis key, sends `Retry-After` on a limit response, and fails closed if its store or trusted IP header is unavailable.
- These AI limits are abuse and cost controls, **not user authentication**. A shared IP can represent several people, and a determined caller can use another IP. Configure Vercel Firewall rules as an additional deployment control for the AI routes; Vercel documents those controls at [WAF rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting).
- The production Vercel configuration (`vercel.json`) adds `nosniff`, frame denial, a referrer policy, a permissions policy, and a baseline Content Security Policy (CSP). Note that `script-src` still allows `'unsafe-inline'` and `connect-src` permits `https: wss:`, so tightening the CSP allowlist remains open before full production rollout.
- Crop photo review asks for per-image consent before sending the resized photo and displayed field context to a configured cloud AI service. EXIF GPS metadata is removed in the browser; the model request does not include the farmer's name. The offline check runs locally.

## Accounts (24 Dec 2026)

- Passwords: scrypt with a salt; 5 wrong tries lock the account for 15 minutes; the answer is the same for an unknown number and a wrong password.
- Session: a signed HttpOnly, SameSite=Strict cookie for 12 hours, Secure when hosted. The account row is read again on every call, so a changed password or a suspension ends it.
- Roles: a person's own records only; an officer sees their own upazila; an admin sees counts and appoints officers. Nobody can register as an officer or admin.
- One-time codes are stored as hashes, limited per number, and tied to one purpose. A code shown on a local screen never resets a password.
- Personal data: the queue shows the NID's last 4 digits; phone numbers are masked until two people agree on a request.
- Every sign-up, review, appointment and agreement goes into a hash-chained log. Its hashes are sealed into Bitcoin with OpenTimestamps; no personal data leaves the server for that.
- Not done: an outside penetration test, malware checks (no files are uploaded), and a check of NID or licences against government records.

## Messages and plans boards are disabled in production

The legacy `/api/messages` and `/api/plans` boards have no server-side identity enforcement (distinct from the newer `scrypt`/cookie account system in `api/_accounts.js` and Auth0 platform routes in `api/_platform.js`). For that reason, `/api/messages` and `/api/plans` return 503 in hosted Vercel deployments and production builds even if Upstash Redis is configured. This prevents an accidentally configured public database from exposing or accepting unverified messages, plans or advice. The local Vite stand-ins remain in-memory and are for development only.

Do not remove this production guard until the app has real sign-in, server-side session verification, role and resource authorization (including per-farmer message reads and officer scope), audit logging, and tests for cross-account access. The current UI's Chakra Agent permissions are client-side product rules and do not replace server authorization.

## Required before a real deployment

1. Add an identity provider and enforce its signed sessions in every API route; authorize each read and write against the authenticated farmer or officer's scope.
2. Configure Vercel Firewall rate limits for `/api/doctor`, `/api/agent` and `/api/tts`; monitor them with real traffic and tune for shared office and household networks.
3. Configure server-only Gemini/Anthropic keys and Upstash REST credentials. With `NODE_ENV=production`, cloud AI calls return 503 if the durable rate-limit store is unavailable. The in-memory Vite demo does not exercise production Redis behavior.
4. Add and test a restrictive Content Security Policy, CSP reporting, dependency scanning, secret scanning, and API integration tests against a staging deployment.
5. Complete a privacy review for photo retention and provider terms, agronomist review for crop guidance, and consented farmer/officer usability tests.

No production API penetration test or external security audit has been done.

## LangSmith tracing (Chakra answer graph)

`api/_answerGraph.js` runs on LangGraph, which LangChain traces to api.smith.langchain.com as soon as
`LANGSMITH_TRACING` is set. Agros does not allow that by accident: the module removes the tracing switches from the
server process unless `AGROS_LANGSMITH=1`, and when tracing is on it sets `LANGSMITH_HIDE_INPUTS` and
`LANGSMITH_HIDE_OUTPUTS`, so a trace holds the graph's steps and timings but no farmer's words or field data. Sending
content needs `AGROS_LANGSMITH_CONTENT=1` too, a decision for whoever answers for the farmers' data. Tested in
`api/_answerGraph.test.js` by intercepting the upload and reading its body.

## Live truck map (`/api/track`)

- Only the two people of an accepted `truck` request (`api/_connect.js`) can read or write it, by their session cookie; anyone else gets the same 404 as for a trip that does not exist.
- The driver sends the truck's position and moves the trip on; the customer marks the two places and may share their own position. Neither can do the other's part, and steps go one at a time.
- Nothing is sent before a person turns sharing on. Positions are deleted when sharing is turned off, when the trip ends, and after 24 hours. Answers are `no-store`; positions are never written to a log.
