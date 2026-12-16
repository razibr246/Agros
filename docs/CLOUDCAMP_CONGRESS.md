# Agros at CloudCamp Congress: entry sheet

**Competition:** CloudCamp Bangladesh, Congress AI Builder competition · **Domain:** AgriSphere AI, "Precision,
climate-smart agriculture and fair market access for farmers" · **Challenge:** Climate Smart Farming
**Project:** Agros · **Team:** Team Doom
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

**Team now (15 December 2026, `src/data/team.js` and the in-app team page `/team`): six members.** Razib Miah (team
leader, developer, AI/ML engineer), Md. Rakibul Islam (researcher & IoT, project lead), Lamia Akter Sharifa (product/UX
designer), Anika Anzum Autoshie (presenter, video editor; joined after the list above), Mir Toufiq Ahmed (agriculture
student, domain expert, field research) and Md Muddaser Fayaz Minhaj, "MuFa" (researcher & developer, NRB, London).

The team page showed the pre-judgment eligibility as +7 points: team size (5 members, +5), one NRB member (+1) and one
female member (+1), all self-flagged. Check it on the team page again before the deadline.

## What we could not read

The event page and its training section sit behind a CloudCamp sign-in, so the Congress's own deliverables and deadlines are **not** in this repository. The criteria map below uses the
rubric CloudCamp published for its 2026 BuildFest; confirm after signing in that the Congress uses the same one.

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
keep an amount only when its words are in the transcript. The measured figures are in EVIDENCE.md (on 15 December 2026: retrieval
right passage first 60 of 65, in the top three 63 of 65; answer check 24 of 24 passed, offline and live; 1395 of 1395
automated tests passed).

**Real or sample.** Climate, rain, radar, soil, prices and yields are real data. Farmers, fields and requests are samples.
Every number in the app carries a label saying what produced it (satellite, station, model, record, rule, AI, demo).

## What a judge may ask, and the honest answer

- *Has a farmer used it?* Not in a field trial. Testing sessions are recorded only in `docs/USER_TESTING.md`.
- *Who checked the crop rules?* The Dhamrai Upazila Agriculture Officer, by phone on 12 November, rule by rule
  (team-reported; `docs/REVIEW_LOG.md`).
- *Does the AI work on the live site?* Only once the Vercel project has a Gemini key and an Upstash rate-limit store;
  `npm run check:deploy` shows the current state. Until then, demo the AI from the local build.
- *Is the soil measured?* No. It is a SoilGrids estimate unless the farmer enters a soil test on My field.

## Criteria map

The rubric below is CloudCamp's published rubric for The Infinity AI BuildFest 2026
(https://cloudcampbd.com/the-infinity-ai-buildfest, read 11 December 2026: at least 5 judges, final score out of 100,
"AI evaluation with our panel of expert judges"). The Congress page itself is behind a sign-in, so check after signing
in that the Congress uses the same rubric, and change this table if it does not.

| Criterion (BuildFest 2026 wording) | Points | Our proof | Honest gap |
| --- | --- | --- | --- |
| Innovation | 20 | Rotation replayed through 25 seasons of NASA weather; radar rain-onset vs transplanting; visit plan as a QUBO; every AI answer checked against the app's own data (`replyCheck.js`); IRRI/FAO-style Sowing & Yield DST + bidirectional Farmer ↔ Officer Hat-Bazar daily price & complaint sync | Ideas are combined in a new way, not new science |
| Technical Execution | 20 | 1,341 Node tests passing across 63 suites with 0 failures (`npm test`; count in `EVIDENCE.md` via `npm run evidence -- --tests`), measured results in `EVIDENCE.md`, offline-first PWA and Android APK (`com.agros.app` v2.0.0), Bangla voice and SMS | Live AI needs keys on Vercel (`npm run check:deploy`) |
| Business Model (+ Global Readiness) | 20 | [BUSINESS_MODEL.md](BUSINESS_MODEL.md): free for farmers; office, programme and consent-gated API customers *to test*; global data sources | No paying customer or measured cost per farmer yet; a pilot letter for Dhamrai is drafted, not signed (`docs/PILOT_LOI_DHAMRAI_DRAFT.md`) |
| Real-World Impact (+ Ethical AI Compliance) | 20 | Climate-smart table above; officer review (`REVIEW_LOG.md`); [ETHICAL_AI.md](ETHICAL_AI.md): human approval, consent, no AI doses, "not sure" gate, privacy suppression | No season-long field trial yet. Field proof on `/team`: Dhamrai office received stamp (13 Dec), four agronomy faculty reviewing on a phone, farmers using the app in the field (photos), a cold-store owner |
| Scalability (+ NRB Collaboration) | 10 | New upazila = a data run; language is a layer; engine runs in the browser | NRB member Md Muddaser Fayaz Minhaj (London): research, development and scalable architecture, as the team page records it (`/team`, `src/data/team.js`). Still to add: one concrete deliverable or outside link in their own words (`docs/NRB_CONTRIBUTION_FORM.md`) |
| Presentation | 10 | [DEMO_SCRIPT.md](DEMO_SCRIPT.md), one farmer and one field, live on a phone, once online and once offline | Rehearse to time |

What the 2026 BuildFest track champions had in common, from their one-line descriptions on the same page (the page
gives no reasons for the rankings): one clearly named user with one painful problem (speech-impaired pregnant
mothers, F-commerce sellers, students with their own syllabus); Bangla or Bangla-and-English output; working in poor
conditions (Health ATMs "even on 2G"); and AI that escalates to a person instead of acting alone. Agros already
does each of these: open the demo on one farmer's field, say the problem in one sentence, show it working offline,
and show the officer approving the SMS.

## Before judging

1. Sign in to CloudCamp: confirm the rubric in the criteria map, copy the deliverables and deadlines here, and have
   the NRB member write their part in the Scalability row.
2. Set `GEMINI_API_KEYS` and an Upstash store on the Vercel project `agroscongress`, redeploy, run `npm run check:deploy`.
3. Run `npm test`, `npm run build`, `npm run evidence -- --tests` and `npm run check:mobile` on the submitted commit.
4. Rehearse `DEMO_SCRIPT.md` on the phone you will present with, once online and once offline.

## CloudCamp Tech Stack, Automation & AI-DLC Proof Map

Exact mapping for the CloudCamp Congress submission form (each item below names the files that implement it; AI scores are given only where a script measured them):

| Category | Checked Items in Agros | Proof in Repository |
| --- | --- | --- |
| **Workflow Automation** (`n8n` +2 bonus, `Zapier`, `LangGraph`) | **n8n (self-hosted workflow automation)**, **Zapier**, **LangGraph** | `api/_n8n.js`, `api/n8n.test.js`, `workflows/n8n/agros_alert_pipeline.json` (human-approved flood/pest/exchange webhook pipeline); `api/_zapier.js`, `api/zapier.test.js`; `api/_answerGraph.js` (`@langchain/langgraph` answer → `replyCheck` → retry graph) |
| **Local / On-device LLMs** (`Ollama` +2 bonus, open-weight models) | **Ollama**, five open models scored on the same 24-question Chakra eval (right answers): `qwen2.5:3b` 95.8%, `gemma2:2b` 41.7%, `phi4-mini` 20.8%, `llama3.2:3b` 16.7%, `deepseek-r1:1.5b` 0% (Kimi has no local Ollama build, so it is not listed) + **WebLLM in the browser (`Qwen3-1.7B`, `Gemma 4 E2B`)** + **ONNX Runtime Web** | `api/_ollama.js`, `api/ollama.test.js`, `scripts/check/agent_eval.mjs`, results in `src/data/models/colab/agent_eval_results.json`; wired into `api/agent.js` & `api/_health.js`; in-browser WebGPU `src/engine/chakraNeural.js`; in-browser tomato vision `src/ai/tomatoDoctor.js` |
| **Agentic Frameworks Used** | **LangGraph**, **Deep Agents (`deepagents`) on Gemini via `@langchain/google`**, **Role-based Multi-Agent Crew (`CrewAI`-style)**, **MCP** | `api/_answerGraph.js`, `api/_briefAgent.js`, `src/engine/crew.js` (`/farmer/agents`), `api/mcp.js` & `scripts/mcp/agros-stdio.mjs` |
| **AI Development Lifecycle (AI-DLC)** | **`AGENTS.md` spec**, **`CLAUDE.md` / `GEMINI.md` / `.github/copilot-instructions.md`**, **`.aider.conf.yml` / `.gemini/settings.json`**, **Automated CI Bot (`Agros Bot`)** | `AGENTS.md`, `services/voice-agent/AGENTS.md`, `.github/workflows/agros-bot.yml`, `scripts/bot/agros_bot.mjs` (`100/100` API audit + rollback gate) |
