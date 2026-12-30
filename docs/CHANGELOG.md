# Changelog

## December 2026

- **Final touch (30 Dec 2026):** the README shows every panel, every page, the calculations and the folder structure, with
  pictures taken from the live site (`npm run photos:readme`). Pilot papers moved to `docs/pilot/`, papers of earlier events
  to `docs/events/`. The buyer's "Orders" page opens the orders instead of the crop lots. The water valve's mount and travel
  limits changed (compiled, not tested on hardware). Every automatic job is paused.
- **Live animated public home scenes (19 Dec 2026):**
  - `LiveStrip.jsx`: expanded `112px` animated Bangladesh landscapes for **Godagari** (smiling farmer with paddy stalk, rotating sun halos, heat haze & dust), **Gowainghat** (expressive rowing *majhi* with blinking eyes & smile gripping the oar, peeking passenger inside bamboo *chhoi*, monsoon rain, ripples & mist), and **Dacope** (cruising coastal boat with fisher, swaying Sundarbans mangroves, glistening salt heaps & tidal glints), plus pulsing Live badge dots.
  - `DecisionSandbox.jsx`: expanded from 2 to **all 7 divisions** (`godagari`, `dhamrai`, `gowainghat`, `dacope`, `bakerganj`, `gangachara`, `sitakunda`) with lazy climate loading, animated `Before/Now` 25-season reliability bars, and smooth transitions.
  - `DataLayersScene.jsx`, `HeroLens.css`, `OfficerLoopScene.jsx` & `SiteFooter.jsx`: twinkling stars, banking satellite & telemetry packets (`animateMotion`), crescent moon glow, 24 golden fireflies, swaying paddy horizon, shimmering kantha stitch, **articulated V-formation birds** (body, beak, notched tail, beating front/back wings), expressive boatman and swaying trees — all respecting `prefers-reduced-motion: reduce`.
- **Multi-role & agronomic intelligence upgrades (18 Dec 2026):**
  - Added pure engines & UI cards: **Agronomic Reasoning**, **28-crop Symptom Triage** (connected to live rain forecast), **Input Price Reporter** (30-day median), **Smart Pesticide Compliance Checker** (banned pesticide guard + IPM alternatives), **Trade Traceability & Interactive Invoice**, **Break-Even & Net Profit Calculator**, **4-Step Order & Truck Tracker**, **Personal Farm Task Reminders**, **Bangladesh Seasonal Crop Calendar** (Rabi, Kharif-1, Kharif-2), and a **5-question bilingual Agro Quiz** inside the public games module.
  - **DAM district retail prices refreshed** across all 7 divisions (Dhaka, Rajshahi, Chattogram, Khulna, Barishal, Rangpur, Sylhet) and **Chakra RAG knowledge base expanded** to 371 chunks.
  - **Officer Portal audit & Ropon Radar polish**: verified all 6 officer routes, fixed sticky-header anchor offsets (`scroll-mt-24`) on `/officer/radar`, and verified live production health checks.
- **Judging by agent:** an [agent card](https://agroscongress.vercel.app/.well-known/agent-card.json), a
  [section for AI judges](../README.md#for-judges) with checks an agent can run itself, and the
  [training-data record](TRAINING_DATA.md) (78 public datasets, about 216 GB, re-measured by
  `npm run data:training-size`).
- **Season planner in 8 steps, with companion crops (সাথী ফসল):** tested pairs such as tomato with spinach or red
  amaranth (ডাঁটা), wheat or lentil with mustard, and lentil relayed into standing Aman, each from a field trial that was
  opened and read (`src/data/support/intercrops.js`). The step gives the day each crop is sown, the seed rate, row
  pattern and the fertiliser scaled to the farmer's own decimals; pairs that lost money stay listed as "avoid".
- **Today page:** a soil slice shows the root-zone water level, the roots' depth and the stress line, with the next
  seven days of the same FAO-56 balance (a model estimate, labelled so); the 7-day weather shows each day's low and high.
- **Footer and paddy horizon:** a live Dhaka clock with the Bangla date and season, and a landscape whose doyel fly in
  real bounding flight, egrets strike for fish, a farmer walks the bund with a sheaf and a woman cuts paddy.
- **Live AI on the hosted site.** The AI endpoints refused every request (HTTP 503) when no Upstash store was set.
  The shared rate limiter (`api/_rateLimit.js`) now counts requests in Postgres (`agros_rate_limits`) when there is
  no Upstash, and still fails closed with neither or on a database error; `/api/health` reports the store in use.
- **The officer's request from the Dhamrai test, done.** The farmer's risk card shows a picture for each threat (sun
  for heat, cloud for rain, …) and a **Listen** button that reads it aloud (`src/components/farmer/RiskLights.jsx`).
- **Live strip on the home page:** each place shows a 16-day chart of the real forecast (high, low, rain) against
  Boro's 36 °C heat limit at flowering, how old the forecast is, and an illustrated landscape of the place.
- **Farmer savings calculator:** every figure follows the sliders, with an illustration of the AWD cycle (flood,
  drain to 15 cm in the pipe, reflood), cost bars, diesel saved and the sowing-delay line. Modeled, and labelled so.
- **Home page claims match the evidence:** the "not another chatbot" cards now state measured results, not slogans.
- **Animated scenes** for the climate section, the officer loop, crops by season, the games hub, the footer paddy
  horizon and the logo's two doyel; all stop for reduced motion and carry no data.
- **Clean mobile run:** 10 of 10 pages at 390×844 with no console error or sideways scroll; 3 of 3 pages offline.

## 2026-11-01 — Review hardening

- **Persistent demo APIs fail closed on production builds.** `/api/messages`, `/api/plans` and `/api/abroad` return 503 until authenticated access exists. Local Vite's in-memory test boards remain available. This trades deployed shared-board functionality for privacy and integrity until authorization is implemented.
- **Cloud AI calls are rate limited.** Production `/api/doctor`, `/api/agent` and `/api/tts` use a Redis-backed counter keyed by a hash of Vercel's client IP. Defaults: 12, 60 and 120 requests per hour, respectively. Missing Redis credentials, an unavailable rate-limit store, or a missing trusted IP fails closed in production. These limits are abuse controls, not identity checks.
- **Crop Doctor asks before cloud review.** A per-image checkbox discloses that the resized photo and displayed field details can be sent to the configured cloud provider. A separate offline action does not send the photo for AI review. The page describes removal of EXIF GPS and omission of the farmer's name.
- **Deployment headers added.** Vercel serves `nosniff`, frame denial, referrer and permissions policy headers. A restrictive Content Security Policy remains pending provider inventory and staging verification.
- **Tests added.** Rate-limit behavior and production storage guards now have regression tests. The Dream game's AudioContext cleanup regression fix from this review is also covered by a test.
- **Documentation updated.** Security boundaries, deployment dependencies, limits and outstanding external validation are recorded in `docs/SECURITY.md`; review changes are indexed here.

## Known limitations

- Account login, server-side role/resource authorization and an audit system for real users remain unimplemented. Persistent shared data APIs are intentionally unavailable in production until they are added.
- Rate limits count IP addresses, not people; shared networks can reach the limit together. Configure Vercel Firewall rules too and evaluate real traffic before selecting final thresholds.
- No external model accuracy evaluation, local agronomist review, farmer study, or low-end Android performance benchmark is represented as complete.
