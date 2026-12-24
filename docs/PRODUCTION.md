# Going live for a large public audience

Written for: whoever deploys Agros for real users. It says what is built, what you must connect, and what has
**not** been measured. Nothing here has been load-tested yet. "Can serve a million people" is a goal; it becomes a
claim only after the load test in step 5 passes.

## What scales already

- The app is a static single-page build. Pages, scripts, maps and data files are served from Vercel's CDN with
  long-lived cache headers (`vercel.json`: `/assets/*` immutable for a year). The calculations run in each person's
  browser, so most traffic never reaches a server at all.
- Server functions (`api/*`) are stateless and rate limited per IP through Upstash Redis (`api/_rateLimit.js`,
  which fails closed in production).

## Land applications (SmartLand): demo vs live

`api/land.js` answers `GET /api/land?health=1` with `{ mode: 'live' | 'demo', missing: [...] }`. The app
(`src/land/landStore.js`) switches to live by itself when the server says so. Until then, everything stays in the
browser and is labelled as a demo.

In live mode:

| Concern | How it is handled |
| --- | --- |
| Who someone is | The Agros account's session cookie (the account row is read again on every request), or an Auth0 access token (RS256) with its signature, issuer and audience verified (`jose`). Needs `DATABASE_URL` and either `AGROS_SESSION_SECRET` or Auth0. The request body is never trusted for identity. |
| Officers | An officer account appointed at `/admin/appoint` sees its own upazila; with Auth0, rows in `land_officers`. Nobody can self-register as an officer. |
| Land agent | Fixed rules, not AI. Runs on the server when an application is sent, answered or witnessed, writes `agent_check` to the log, and never changes a status. |
| Jurisdiction | An officer sees and acts only on their upazila (`office_upazila`); a farmer sees and acts only on their own applications. Tested in `api/land.test.js`. |
| Input | The server re-runs `validateApplication` / `applyAction` from `src/engine/landApplication.js`. |
| Abuse | 20 writes and 120 reads per minute per IP, and at most 10 applications per account per day. |
| Concurrent edits | Optimistic lock on status (`409` when someone else changed it). |
| Audit | `land_audit` is append-only, with a SHA-256 chain. Revoke `update` and `delete` on it from the app's role. |
| Ownership | No status means ownership. "Confirmed" is the farming details only; ownership questions are referred to the land office. |

## Steps to go live

1. **Auth0**: create a tenant, a Single Page Application (callback = your domain) and an API (its identifier is
   the audience). Turn on email verification; add passwordless SMS OTP if farmers will sign in by phone (SMS costs
   money per message). Set `VITE_AUTH0_DOMAIN`, `VITE_AUTH0_CLIENT_ID`, `VITE_AUTH0_AUDIENCE`, and on the
   server `AUTH0_DOMAIN` and `AUTH0_AUDIENCE`.
2. **Database**: create a Postgres database on Neon (from the Vercel Marketplace) and set `DATABASE_URL`. Run:
   - `psql "$DATABASE_URL" -f db/postgres/land.sql`
   - `psql "$DATABASE_URL" -f db/postgres/agros_platform.sql` (Farmers, Buyers, Officers, Harvest Lots, Direct Chat, Orders & Escrow, Krishi Chatal, Watchlist, Call Logs, and SHA-256 `agros_audit_log`)
   Use a pooled connection string, enable autoscaling and point-in-time restore, and revoke `UPDATE, DELETE` on `land_audit` and `agros_audit_log` from the app role.
   The platform APIs (`api/users.js`, `api/market.js`, `api/community.js`) use keyset cursor pagination, Upstash Redis read-through caching, and optimistic locking (`409 Conflict` on concurrent lot/order edits) for 1M–10M user scale.
   The live truck map between two phones (`api/_track.js`) needs `agros_trips` and `agros_trip_fixes`, at the end of `db/postgres/accounts.sql`: apply that file again (`node scripts/db/migrate_neon.mjs`). Without them `/api/track` fails and the rest works.
3. **Rate limiting**: connect Upstash Redis so that `KV_REST_API_URL` and `KV_REST_API_TOKEN` are set.
4. **Officers**: appoint each at `/admin/appoint`. Only with Auth0, insert the verified officer instead:
   `insert into land_officers (sub, upazila, added_by) values ('auth0|…', 'godagari', '<admin>');`
5. **Load test before any public claim**: run k6 or Artillery against a preview deployment, at expected peak (for
   example 500 requests per second on `GET /api/land`), with a separate test database. Record p95 latency and the
   error rate in `docs/EVIDENCE.md` only from that run.
6. **Legal and privacy**: Bangladesh data-protection rules, a privacy notice in Bangla, retention periods for
   applications, and a written agreement with the Department of Agricultural Extension before any office uses it.
   This needs people, not code.

## Accounts: steps to go live

1. Apply the schema to the live database first: `node scripts/db/migrate_neon.mjs --dry-run`, then without it.
2. Set `AGROS_SESSION_SECRET` (32+ characters) and at least one way to send a code: `SMS_GATE_*` or `BULKSMSBD_*`, `TELEGRAM_BOT_USERNAME` with `AGROS_N8N_BOT_SECRET`, or `RESEND_API_KEY` with `OTP_EMAIL_FROM`.
   Without SMS or Telegram an appointed officer cannot set a password. `bash scripts/setup_live.sh` puts these on Vercel from
   `.env.local`; with `--sms` it also asks for the SMSGate phone's user and password.
   Telegram codes come from the bot on the owner's Mac, so they need that Mac on; sign-up offers "confirm later" for when it is not.
3. Make the first admin: `node --env-file=<live env> scripts/db/appoint_officer.mjs --phone 01… --role admin --name "…"`. That admin appoints officers at `/admin/appoint`.
4. Run `npm run check:deploy`.

## Not built, on purpose

- No connection to government land records (e-Porcha, mouza maps or the land ministry's systems). These need
  official authorisation; until then, those checks show "not available" and stay out of the score.
- No document reading (OCR). Documents are fingerprinted (SHA-256). In live mode, file upload storage (for example
  Vercel Blob, private) still needs adding.
- The other shared boards (`api/plans`, `api/messages`) keep their production 503 guard until they also verify
  tokens.
