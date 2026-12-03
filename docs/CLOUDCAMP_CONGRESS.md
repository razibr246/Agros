# Agros at CloudCamp Congress: entry sheet

**Competition:** CloudCamp Bangladesh, Congress AI Builder competition · **Domain:** AgriSphere AI, "Precision,
climate-smart agriculture and fair market access for farmers" · **Challenge:** Climate Smart Farming
**Project:** Agros · **Team:** BRM AstraX
**Live app:** https://agroscongress.vercel.app · **Code:** https://github.com/razibr246/Agros
**Demo script:** [DEMO_SCRIPT.md](DEMO_SCRIPT.md) · **Measured evidence:** [EVIDENCE.md](EVIDENCE.md)

Agros began at NASA Space Apps 2026 (challenge "Field Shift: Adapting Farms with NASA Data"); this build is the one
entered at CloudCamp. Space Apps was a hackathon entry, not an award or an endorsement, and nothing in the app should
read as one.

## Team

As listed on the CloudCamp team page on 3 December 2026.

| Member | Role | Attends |
| --- | --- | --- |
| Razib Miah (leader) | Team lead, AI/ML engineer | in person |
| Mir Toufiq Ahmed | Domain expert, research | in person |
| MuFa | Full-stack developer | online |
| Md. Rakibul Islam | AI/ML engineer, project lead, research | in person |
| Lamia Akter Sharifa | Product/UX designer, presenter | in person |

The team page showed the pre-judgment eligibility as +7 points: team size (5 members, +5), one NRB member (+1) and one
female member (+1), all self-flagged. Check it on the team page again before the deadline.

## What we could not read

The event page and its training section sit behind a CloudCamp sign-in, so the official judging criteria, weights,
deliverables and deadlines are **not** in this repository. Before submitting, paste them into the table at the end
and give every criterion a row with its proof. Do not guess them.

## How Agros answers Climate Smart Farming

Climate-smart agriculture is usually described by three aims: higher productivity and income, adaptation and
resilience to climate change, and lower emissions where possible. Below, each aim is linked to a page you can open,
the code behind it and how far it has been checked.

| Aim | What the farmer or officer gets | Where to see it | Checked by |
| --- | --- | --- | --- |
| Adapt | This season's crop and sowing date, replayed through 25 seasons of NASA POWER weather corrected to BMD station normals, with the crop rule that decided it | `/farmer/plan` | `src/engine/decision.js`, `engine.test.js` |
| Adapt | A two-week watering plan from the 16-day forecast (FAO-56 water balance), a rain check before a urea top-dress and heat warnings for the crop's stage | `/farmer/today` | `irrigationPlan.js`, `heatWatch.js`, `climateSmart.test.js`; FAO-56 checks in EVIDENCE.md |
| Adapt | The spray check: wind, rain and heat in the forecast against the label's limits | `/farmer/today`, `/farmer/doctor` | `spray.js`, limits in `docs/THRESHOLDS.md` |
| Adapt | River flood: the GloFAS forecast at the upazila's river cell against that cell's own record since 1997 | `/officer/triage`, home live strip | `riverFlood.js`, `riverFlood.test.js` |
| Adapt | Officer triage: every planned farm checked against its union's forecast, worst first; SMS drafts counted in Bangla parts and sent only after the officer reads them | `/officer/triage` | `triage.js`, `triage.test.js` |
| Adapt | Rain onset (GPM IMERG) against transplanting (Sentinel-1 radar) by upazila | `/officer/radar` | `src/radar/onset.test.js`, `docs/RADAR.md` |
| Produce | Ten-year rotation comparison (as now, best, next alternative) on irrigation water, soil carbon and heat risk, re-ranked by the farmer's priorities, with a warming and rain what-if | `/farmer/signals` | `soilfuture.js` (ICBM carbon, FAO-56 water, NRCS soil health) |
| Fair market | Price-drop risk: every plan in the union added up by harvest week, with DAM weekly Dhaka retail prices | `/farmer/plan`, glut step | `data/market/market_dhaka.json` (DAM), FAOSTAT yields |
| Fair market | Government support the farmer qualifies for, matched to land, crops, water and place; pilots and ended programmes are never shown as a plain yes | `/farmer/support` | `support.js`, `support.test.js` |
| Lower emissions | Soil carbon over ten years for each rotation; the BRRI alternate wetting and drying rule for Boro (15–30% less water, per the BRRI guide) | `/farmer/signals`, `/farmer/today` | ICBM model; BRRI AWD guide cited on the page |

**AI in the loop.** The চক্র Chakra Agent answers in Bangla or English from the app's own numbers. Every reply is checked
against the data it was sent (`replyCheck.js`) and asked for again or repaired if it fails. Anything sent in the
office's name needs an officer's approval. Also: a crop doctor from photos, voice and SMS answers, and call notes that
keep an amount only when its words are in the transcript. The measured figures are in EVIDENCE.md (retrieval: right
passage first 45 of 60, in the top three 53 of 60; answer check: 24 of 24 passed, offline and live).

**Real or sample.** Climate, rain, radar, soil, prices and yields are real data. Farmers, fields and requests are samples.
Every number in the app carries a label saying what produced it (satellite, station, model, record, rule, AI, demo).

## What a judge may ask, and the honest answer

- *Has a farmer used it?* Not in a field trial. Testing sessions are recorded only in `docs/USER_TESTING.md`.
- *Who checked the crop rules?* The Dhamrai Upazila Agriculture Officer, by phone on 12 November, rule by rule
  (team-reported; `docs/REVIEW_LOG.md`).
- *Does the AI work on the live site?* Only once the Vercel project has a Gemini key and an Upstash rate-limit store;
  `npm run check:deploy` shows the current state. Until then, demo the AI from the local build.
- *Is the soil measured?* No. It is a SoilGrids estimate unless the farmer enters a soil test on My field.

## Criteria map (fill in from the event page)

| Official criterion (copy exactly) | Points | Our proof (page, file, measured result) |
| --- | --- | --- |
| | | |

## Before judging

1. Sign in to CloudCamp, copy the criteria, deliverables and deadlines into the table above.
2. Set `GEMINI_API_KEYS` and an Upstash store on the Vercel project `agroscongress`, redeploy, run `npm run check:deploy`.
3. Run `npm test`, `npm run build`, `npm run evidence -- --tests` and `npm run check:mobile` on the submitted commit.
4. Rehearse `DEMO_SCRIPT.md` on the phone you will present with, once online and once offline.
