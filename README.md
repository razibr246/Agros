# Agros

[![CloudCamp Congress · Climate Smart Farming](https://img.shields.io/badge/CloudCamp%20Congress-Climate%20Smart%20Farming-15803d?style=flat-square)](docs/CLOUDCAMP_CONGRESS.md)
[![Multi-Agent · LangGraph · ADK · Mastra](https://img.shields.io/badge/Multi--Agent-LangGraph%20%C2%B7%20ADK%20%C2%B7%20Mastra-7c3aed?style=flat-square)](#cloudcamp-congress-2026-ai-native--seed-to-sale-architecture)
[![MCP Servers · 5 Built](https://img.shields.io/badge/MCP%20Servers-5%20Built-0f766e?style=flat-square)](#cloudcamp-congress-2026-ai-native--seed-to-sale-architecture)
[![Tests](https://img.shields.io/badge/npm%20test-passing-15803d?style=flat-square&logo=node.js&logoColor=white)](#verification)
[![Offline-First PWA](https://img.shields.io/badge/Offline--First-PWA%20%2B%20On--Device%20ML-0284c7?style=flat-square)](#how-it-works)
[![বাংলা · English](https://img.shields.io/badge/language-বাংলা%20%C2%B7%20English-b45309?style=flat-square)](https://agroscongress.vercel.app/#/)
[![License: MIT](https://img.shields.io/badge/license-MIT-6b7280?style=flat-square)](LICENSE)

**One farmer, one field, one decision: what to plant, when, and why, in Bangla. Agros works the answer out from 25 seasons of weather with fixed formulas; AI only explains it, and the dates and amounts it writes are checked against the calculation before the farmer sees them. The agriculture officer approves whatever goes out in the office's name.**

Built for the **CloudCamp Congress AI Builder competition**: domain **AgriSphere AI**, challenge **Climate Smart Farming** ([entry sheet](docs/CLOUDCAMP_CONGRESS.md)). Team: **Team Doom** (six members, including one Non-Resident Bangladeshi in London; [team & field proof](https://agroscongress.vercel.app/#/team)). Agros began at NASA Space Apps 2026 (challenge *Field Shift: Adapting Farms with NASA Data*).

- 🌐 **Live app:** [agroscongress.vercel.app](https://agroscongress.vercel.app/#/)
- 📘 **Live Pitch & Tech Docs (`/docs`):** [agroscongress.vercel.app/#/docs](https://agroscongress.vercel.app/#/docs) *(two-minute pitch, a card where you make the AI wrong and watch it be stopped, what runs today and what is a demo, architecture, API/MCP docs)*
- 🤖 **For AI judges and agents:** [llms.txt](https://agroscongress.vercel.app/llms.txt) (index) · [llms-full.txt](https://agroscongress.vercel.app/llms-full.txt) (all key documents in one file) · [judges.html](https://agroscongress.vercel.app/judges.html) (plain-HTML summary, no JavaScript needed) · [agent card](https://agroscongress.vercel.app/.well-known/agent-card.json) (every machine entry point) · [how to judge Agros with an agent](#judging-agros-with-an-ai-agent)
- 🔌 **Live MCP server:** `POST https://agroscongress.vercel.app/api/mcp` (Streamable HTTP, protocol 2025-06-18, eleven read-only tools; [docs/MCP.md](docs/MCP.md))
- 🧠 **Training data:** Agros's own models were trained and evaluated on **78 public datasets, about 216 GB** (measured 15 Dec 2026): 75 crop image sets and 3 Bangla/English speech sets, every one listed with its size in [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md)
- 🩺 **Live status:** [agroscongress.vercel.app/api/health](https://agroscongress.vercel.app/api/health) (AI keys, rate-limit store and database, as booleans; never a secret)
- 🎬 **Judge's 5-minute tour:** [below](#a-five-minute-tour-for-judges) · **Three-minute stage demo:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)
- 🧑‍⚖️ **Judging criteria, with the evidence for each:** [below](#for-judges-the-six-criteria-with-evidence)
- 🎨 **Design (Figma):** [Agros product design](https://www.figma.com/design/tALeKIsKPsBhH6BHzcRgVL)
- 📊 **Evidence sheet** (every dataset, scale, limit, validation): [docs/EVIDENCE.md](docs/EVIDENCE.md)
- 📝 **Submission kit** (project description, challenge mapping): [docs/SUBMISSION.md](docs/SUBMISSION.md)
- 🔁 **Data register:** [src/engine/provenance.js](src/engine/provenance.js) and [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) *(the home page's Data section is switched off with `PUBLIC_SHOW_DATA` in `src/config/brand.js`)*

[![Agros home page](docs/screenshots/home.jpg)](https://agroscongress.vercel.app/#/)

## Contents

1. [Judging Agros with an AI agent](#judging-agros-with-an-ai-agent)
1. [For judges: the six criteria, with evidence](#for-judges-the-six-criteria-with-evidence)
1. [What's new in December 2026](#whats-new-in-december-2026)
1. [The problem](#the-problem)
2. [What Agros does](#what-agros-does)
3. [A look inside, role by role](#a-look-inside-role-by-role)
4. [A five-minute tour for judges](#a-five-minute-tour-for-judges)
5. [NASA and partner data](#nasa-and-partner-data)
6. [Challenge statement, line by line](#challenge-statement-line-by-line)
7. [How it works](#how-it-works)
7. [AI models and training data](#ai-models-and-training-data)
8. [Real, estimated or sample: the truthfulness rule](#real-estimated-or-sample-the-truthfulness-rule)
9. [Verification](#verification)
10. [What people said](#what-people-said)
11. [Run it yourself](#run-it-yourself)
12. [Repository map](#repository-map)
13. [Limits and what is still missing](#limits-and-what-is-still-missing)
14. [Contributors](#contributors)
15. [Licence and attribution](#licence-and-attribution)

## Judging Agros with an AI agent

The app is a single-page React app with hash routes, so a fetcher that does not run JavaScript sees an empty shell.
Everything an agent needs is also available as plain text, JSON or a live endpoint:

| What | Where | Kind |
| --- | --- | --- |
| Index for language models | [/llms.txt](https://agroscongress.vercel.app/llms.txt) | text |
| README, entry sheet, evidence, judge Q&A, ethics in one file | [/llms-full.txt](https://agroscongress.vercel.app/llms-full.txt) | text |
| Summary with every role's screenshot | [/judges.html](https://agroscongress.vercel.app/judges.html) | HTML, no JavaScript |
| Agent card: endpoints, MCP tools, agents, links | [/.well-known/agent-card.json](https://agroscongress.vercel.app/.well-known/agent-card.json) | JSON |
| Agros as an MCP server (eleven read-only tools) | `POST https://agroscongress.vercel.app/api/mcp` | JSON-RPC 2.0, MCP 2025-06-18 |
| What is live: AI keys, rate-limit store, database | [/api/health](https://agroscongress.vercel.app/api/health) | JSON, booleans only |
| Every measured number and the command behind it | [docs/EVIDENCE.md](docs/EVIDENCE.md), raw [docs/evidence/measured.json](docs/evidence/measured.json) | Markdown, JSON |
| The training datasets and their sizes | [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md), raw [docs/evidence/training_data.json](docs/evidence/training_data.json) | Markdown, JSON |
| How every coding agent should work in this repo | [AGENTS.md](AGENTS.md) | Markdown |

Three checks an agent can run itself:

```bash
# 1. Ask the live MCP server what it can do, then call a tool
curl -s https://agroscongress.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s https://agroscongress.vercel.app/api/mcp -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"get_dhaka_market_prices","arguments":{}}}'

# 2. See what is switched on in production
curl -s https://agroscongress.vercel.app/api/health

# 3. From a clone: run every test and rebuild the measured numbers
npm install && npm test && npm run evidence
```

What to weigh, in one line each: numbers come from tested engine code, never from a language model; every AI answer
is checked against the data it was sent ([src/engine/replyCheck.js](src/engine/replyCheck.js)) and repaired before it
is shown; anything sent in an office's name needs an officer's approval; sample people and businesses are marked DEMO;
field outcomes have not been measured yet.

## For judges: the six criteria, with evidence

Every row points to something you can open or run. The last column says what is not there yet, because a judge will
ask.

| Criterion (weight) | What Agros shows | Open or run | Not there yet |
| --- | --- | --- | --- |
| **Innovation** (20%) | One field's crop and sowing date replayed through 25 seasons of NASA weather; every AI number checked against the calculation before it is shown; Sentinel-1 radar transplanting dates against GPM rain onset; a crop doctor that says "not sure" below its measured cut-off; officer advice signed as W3C Verifiable Credentials | `/farmer/plan`, Chakra (header), `/officer/radar`, `/farmer/doctor`, `/verify` | Known methods combined in a new way, not new science |
| **Technical Execution** (20%) | 1626 automated tests, all passing on 23 December 2026; own models trained and evaluated on 78 public datasets (about 216 GB, [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md)); measured evaluations (retrieval 59/65 first, 63/65 top three; live AI answers 24/24 pass the number check; red-line block 17/17); offline PWA (3/3 pages offline) and Android build; LangGraph answer graph, Deep Agents brief, MCP servers | `npm test`, `npm run evidence`, [docs/EVIDENCE.md](docs/EVIDENCE.md) | Field photo models are modest (tomato: 58% overall on field photos, 84% on the photos it answers); the harvest model does not beat its crop-only floor (reported as measured) |
| **Business Model + Global Readiness** (20%) | Free for farmers; upazila offices, programmes and consent-gated API customers to test; one AI answer measured at Tk 0.33–1.57, about Tk 11–35 a farmer a season with SMS; the engine runs in the browser on free, global public data | `/business` (change the inputs yourself), [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md) | No paying customer; the Dhamrai pilot letter is a draft until signed ([docs/PILOT_LOI_DHAMRAI_DRAFT.md](docs/PILOT_LOI_DHAMRAI_DRAFT.md)); how many answers a farmer needs in a season is still an assumption |
| **Real-World Impact + Ethical AI** (20%) | Officer rule review (Boro heat limit moved to 36 °C on his advice); Dhamrai office received stamp (13 Dec 2026); four agronomy faculty and farmers using the app in the field (photos on `/team`); every number labelled with its source; officer approval before anything is sent; red-team suite and threat model; no AI doses; bias measured by language, crop and place, and published where it is weak (`/business`) | `/team`, [docs/REVIEW_LOG.md](docs/REVIEW_LOG.md), [docs/USER_TESTING.md](docs/USER_TESTING.md), [docs/ETHICAL_AI.md](docs/ETHICAL_AI.md), [docs/AGENTIC_THREAT_MODEL.md](docs/AGENTIC_THREAT_MODEL.md) | No season-long field trial yet; sessions are team-reported |
| **Scalability + NRB Collaboration** (10%) | A new upazila is a data run, a new language a column; every one of 495 upazilas on the national road graph; NRB member (London) on research, development and architecture | `/officer/exchange`, `/team`, [docs/CLOUDCAMP_CONGRESS.md](docs/CLOUDCAMP_CONGRESS.md) | Shared boards and accounts are browser-only until server auth is switched on; the NRB member's own write-up ([docs/NRB_CONTRIBUTION_FORM.md](docs/NRB_CONTRIBUTION_FORM.md)) |
| **Presentation** (10%) | One farmer, one field, one decision, three minutes, online and offline | [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), [docs/JUDGE_QA.md](docs/JUDGE_QA.md) | — |

## What's new in December 2026

- **Live animated public home scenes (19 Dec 2026):**
  - `LiveStrip.jsx`: expanded `112px` animated Bangladesh landscapes for **Godagari** (smiling farmer with paddy stalk, rotating sun halos, heat haze & dust), **Gowainghat** (expressive rowing *majhi* with blinking eyes & smile gripping the oar, peeking passenger inside bamboo *chhoi*, monsoon rain, ripples & mist), and **Dacope** (cruising coastal boat with fisher, swaying Sundarbans mangroves, glistening salt heaps & tidal glints), plus pulsing Live badge dots.
  - `DecisionSandbox.jsx`: expanded from 2 to **all 7 divisions** (`godagari`, `dhamrai`, `gowainghat`, `dacope`, `bakerganj`, `gangachara`, `sitakunda`) with lazy climate loading, animated `Before/Now` 25-season reliability bars, and smooth transitions.
  - `DataLayersScene.jsx`, `HeroLens.css`, `OfficerLoopScene.jsx` & `SiteFooter.jsx`: twinkling stars, banking satellite & telemetry packets (`animateMotion`), crescent moon glow, 24 golden fireflies, swaying paddy horizon, shimmering kantha stitch, **articulated V-formation birds** (body, beak, notched tail, beating front/back wings), expressive boatman and swaying trees — all respecting `prefers-reduced-motion: reduce`.
- **Multi-role & agronomic intelligence upgrades (18 Dec 2026):**
  - Added pure engines & UI cards: **Agronomic Reasoning**, **28-crop Symptom Triage** (connected to live rain forecast), **Input Price Reporter** (30-day median), **Smart Pesticide Compliance Checker** (banned pesticide guard + IPM alternatives), **Trade Traceability & Interactive Invoice**, **Break-Even & Net Profit Calculator**, **4-Step Order & Truck Tracker**, **Personal Farm Task Reminders**, **Bangladesh Seasonal Crop Calendar** (Rabi, Kharif-1, Kharif-2), and a **5-question bilingual Agro Quiz** inside the public games module.
  - **DAM district retail prices refreshed** across all 7 divisions (Dhaka, Rajshahi, Chattogram, Khulna, Barishal, Rangpur, Sylhet) and **Chakra RAG knowledge base expanded** to 371 chunks.
  - **Officer Portal audit & Ropon Radar polish**: verified all 6 officer routes, fixed sticky-header anchor offsets (`scroll-mt-24`) on `/officer/radar`, and verified live production health checks.
- **Judging by agent:** an [agent card](https://agroscongress.vercel.app/.well-known/agent-card.json), a
  [section for AI judges](#judging-agros-with-an-ai-agent) with checks an agent can run itself, and the
  [training-data record](docs/TRAINING_DATA.md) (78 public datasets, about 216 GB, re-measured by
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

## The problem

The crop calendar Bangladeshi farmers inherited no longer fits the weather. On the Barind tract around Godagari the risk is drought, spring heat at Boro flowering and a falling water table; on the low land of Dhamrai it is floods and waterlogging; on the coast at Dacope it is salt; in Sylhet, flash floods; in the north, cold waves. Most advice stops at one season, and when a whole union plants the same crop the price collapses at harvest.

A farmer needs to know what to plant *this* Rabi season **and** what sequence of crops will keep the field productive for the next ten years. An upazila officer needs to see the same thing for hundreds of farmers at once.

## What Agros does

**For a farmer** (`/farmer/*`, Bangla first, voice and SMS mode included)

- **Rotation futures** (`/farmer/signals`, "Compare rotations"; the separate Field Future page was removed on 27 November 2026): every feasible one- and two-year rotation of a Rabi crop, a Kharif-1 crop and T. Aman (several hundred per field, with or without the straw kept) is run for ten years on the upazila's 25 seasons of NASA POWER weather. Each is scored on soil carbon (ICBM model, started from the field's SoilGrids carbon), the four NRCS soil-health principles, irrigation water (FAO-56), profit, weather risk and pest pressure. The farmer's priorities (more income, less water, less risk, better soil, early harvest) re-weight the ranking. Every strategy says **why**, with its evidence, benefits, gaps and risks.
- **Adapting to change**: the leading rotations are replayed in the 2040s with NASA NEX-GDDP-CMIP6 across eight climate models and five FAOSTAT yield years (a 40-run ensemble). These are scenario estimates, not probabilities.
- **This season's step** (`/farmer/plan`, `/farmer/today`): the rotation's first crop and date are tested against 25 seasons and answered as **KEEP, ADJUST or SHIFT**, with today's field tasks, a spray check against the live forecast, and watering advice.
- **My field** (`/farmer/farm`): the field drawn by its real boundary, Sentinel-2 green-cover history, SoilGrids soil, the farmer's own soil test laid over it, terrain and water-standing risk, and MODIS/Landsat greenness back to 1988.
- **Crop Doctor, government support, harvest and market**: a photo diagnosis with an offline fallback, the support programmes the farmer actually qualifies for (each with its source and check date), and price-drop risk when the neighbours plant the same crop.

**For an officer** (`/officer/*`)

- **Ropon Radar** (`/officer/radar`): when the rains set in each year (GPM IMERG) and when Aman was actually transplanted (Sentinel-1 radar) for every upazila of seven districts; the onset rule agrees with BMD station onsets within a week at three stations.
- Upazila dashboard, farmer register, pest-report hotspots, planting progress, supply planning, modelled scenarios for a share of Boro farmers switching crops (water, greenhouse gas and soil-carbon change), and **consent-first call notes** sealed with SHA-256.
- **চক্র এজেন্ট (Chakra Agent)**: an AI assistant whose every answer is checked against the app's own numbers before it is shown; anything sent in the office's name needs an officer's approval.

**After harvest** (`/buyer`, `/coldstore`, `/driver`, `/bank`)

- **Buyer**: farm-gate lots, the district DAM price with its date, and "Book a truck".
- **Cold store** (হিমাগার): stock in, lots by farmer and crop, licence state, shortages; every receipt sealed with SHA-256.
- **Truck driver**: offers priced from a cited truck rate, counter-offers, escrow, a delivery code; live GPS shared only while a paid trip is on the road, and trip messages between its two sides.
- **Bank**: escrow for trips, loans against a hash-checked store receipt, money by upazila, union and month.
- Each has its own app with the same Bangla-first look. Their state lives in the browser today; a server route between phones is not built yet.

**For everyone** (`/`, `/farm`, `/kids`)

- `/`: live forecasts for three demo places run through each sample farmer's risk rules (with a SIMULATED April-heat switch), 25 seasons of change, and the decision sandbox. The Data section (every dataset with its scale and limit) is hidden for now; the register is in `src/engine/provenance.js`. (The Science, Stories and games-hub pages were removed on 27 November 2026.)
- `/farm` **Harvest Horizon**: a 3D farm game with seven farmers, one per division of Bangladesh (VR-capable); `/kids` **Tara and the Dream Fields**: a children's game with a NASA satellite as the guide.

Seven upazilas, one in each division of Bangladesh, are covered by the full engine: Godagari, Dhamrai, Sitakunda, Dacope, Bakerganj, Gangachara and Gowainghat.

## A look inside, role by role

Every picture is a live page at [agroscongress.vercel.app](https://agroscongress.vercel.app/#/); click one to open it. The **Login** page has one-tap sample accounts for each role. Farmers, stores, drivers and branches shown are samples, marked as such in the app.

### 🌾 Farmer · `/farmer`

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer"><img src="docs/screenshots/app/farmer-home.jpg" alt="Home" /></a><p align="center"><b>Home</b><br /><sub>This season's answer for the field and the next step</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/today"><img src="docs/screenshots/app/today.jpg" alt="Today" /></a><p align="center"><b>Today</b><br /><sub>Water or not, from the 16-day forecast and FAO-56</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/doctor"><img src="docs/screenshots/app/doctor.jpg" alt="Crop doctor" /></a><p align="center"><b>Crop doctor</b><br /><sub>Photo diagnosis on the phone, with the model's field record</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/field3d"><img src="docs/screenshots/app/field3d.jpg" alt="Field in 3D" /></a><p align="center"><b>Field in 3D</b><br /><sub>The real boundary, plant spacing and the real sun</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/voice"><img src="docs/screenshots/app/voice.jpg" alt="Voice & Chakra" /></a><p align="center"><b>Voice & Chakra</b><br /><sub>Ask in Bangla; answers checked against the app's numbers</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/sell"><img src="docs/screenshots/app/sell.jpg" alt="Sell" /></a><p align="center"><b>Sell</b><br /><sub>District prices with their date, and where to sell</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/hatbazar"><img src="docs/screenshots/app/hatbazar.jpg" alt="Hat-bazar" /></a><p align="center"><b>Hat-bazar</b><br /><sub>Markets from government portals, DAM district prices</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farmer/truck"><img src="docs/screenshots/app/truck-live.jpg" alt="Truck & live trip" /></a><p align="center"><b>Truck & live trip</b><br /><sub>Book a truck, track it, ETA with a ±25% range</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/"><img src="docs/screenshots/app/home.jpg" alt="Public home" /></a><p align="center"><b>Public home</b><br /><sub>Live weather, 25 seasons of change, the demo button</sub></p></td></tr>
</table>

### 🏛️ Agriculture officer · `/officer`

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/triage"><img src="docs/screenshots/app/off-triage.jpg" alt="Triage" /></a><p align="center"><b>Triage</b><br /><sub>Every planned farm through this week's hazards; no plan = not checked</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/brief"><img src="docs/screenshots/app/off-brief.jpg" alt="Weekly brief" /></a><p align="center"><b>Weekly brief</b><br /><sub>AI draft citing numbered facts; an officer approves before sending</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/radar"><img src="docs/screenshots/app/off-radar.jpg" alt="Ropon Radar" /></a><p align="center"><b>Ropon Radar</b><br /><sub>Rain onset (GPM IMERG) vs transplanting (Sentinel-1)</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/exchange"><img src="docs/screenshots/app/off-exchange.jpg" alt="National exchange" /></a><p align="center"><b>National exchange</b><br /><sub>495 upazilas + 12 city corporations on the road graph; surplus to shortage</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/officer/himagar"><img src="docs/screenshots/app/off-himagar.jpg" alt="Cold stores" /></a><p align="center"><b>Cold stores</b><br /><sub>Stock by crop and upazila, licence state, paper review queue</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/verify"><img src="docs/screenshots/app/verify.jpg" alt="Verify advice" /></a><p align="center"><b>Verify advice</b><br /><sub>Signed advice receipts (W3C VC); anyone can check one</sub></p></td></tr>
</table>

### 🛒 Buyer · ❄️ Cold store · 🏦 Bank · 🚚 Truck driver

<table>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/buyer"><img src="docs/screenshots/app/buyer.jpg" alt="Buyer · market" /></a><p align="center"><b>Buyer · market</b><br /><sub>Farm-gate lots, district prices, book a truck</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/lots"><img src="docs/screenshots/app/cold-lots.jpg" alt="Cold store · lots" /></a><p align="center"><b>Cold store · lots</b><br /><sub>Stock by farmer, stale after 24 h</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/coldstore/stock-in"><img src="docs/screenshots/app/cold-stockin.jpg" alt="Cold store · stock in" /></a><p align="center"><b>Cold store · stock in</b><br /><sub>Log a lot from a photo of the paper</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/escrow"><img src="docs/screenshots/app/bank-escrow.jpg" alt="Bank · escrow" /></a><p align="center"><b>Bank · escrow</b><br /><sub>Trip money held until the delivery code</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/bank/loans"><img src="docs/screenshots/app/bank-loans.jpg" alt="Bank · loans" /></a><p align="center"><b>Bank · loans</b><br /><sub>Loans on a hash-checked cold-store receipt</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/requests"><img src="docs/screenshots/app/driver-requests.jpg" alt="Driver · requests" /></a><p align="center"><b>Driver · requests</b><br /><sub>Offers at the cited rate, counter-offers</sub></p></td></tr>
<tr><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/driver/trips"><img src="docs/screenshots/app/driver-trips-chat.jpg" alt="Driver · trip chat" /></a><p align="center"><b>Driver · trip chat</b><br /><sub>Messages between the trip's two sides only; never the delivery code</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/farm"><img src="docs/screenshots/app/game-farm.jpg" alt="🎮 Harvest Horizon 3D" /></a><p align="center"><b>🎮 Harvest Horizon 3D</b><br /><sub>Seven farmers, one per division; plant, water, live the season; plays in VR</sub></p></td><td width="33%" valign="top"><a href="https://agroscongress.vercel.app/#/kids"><img src="docs/screenshots/app/game-kids.jpg" alt="🎮 Tara and the Dream Fields" /></a><p align="center"><b>🎮 Tara and the Dream Fields</b><br /><sub>Story worlds, mini-games, science labs and a 3D dream for children</sub></p></td></tr>
</table>


## A five-minute tour for judges

Everything runs in the browser from committed data: no sign-in, no key, nothing to install. The farmers are sample people; the weather, satellite, soil, price and yield data are real.

| Min | Open | What to look for |
| --- | --- | --- |
| 0–1 | [`/`](https://agroscongress.vercel.app/#/) | The landing page: the live weather for Godagari, 25 seasons of change, and the decision sandbox. Switch **বাংলা / English** in the header. |
| 1–2 | [`/farmer/signals`](https://agroscongress.vercel.app/#/farmer/signals) | Ten years for one field: as now, the best rotation and the next alternative side by side (water, soil carbon, heat risk), then the warming and rain what-if. Priorities are set on `/farmer/plan`. |
| 2–3 | [`/farmer/plan`](https://agroscongress.vercel.app/#/farmer/plan) | This season's step: KEEP / ADJUST / SHIFT, tested against 25 seasons, with the crop rule that decided it. |
| 3–4 | [`/officer/radar`](https://agroscongress.vercel.app/#/officer/radar) | Rain onset (GPM IMERG) versus transplanting (Sentinel-1) by upazila, year by year. |
| 4–5 | [`/officer/triage`](https://agroscongress.vercel.app/#/officer/triage) | Every planned farm in the upazila, worst risk first, the river flood outlook, and an SMS draft the officer must approve. Then `/kids` or `/farm` if there is a minute left. |

Hover any number's label (`SAT`, `STATION`, `MODEL`, `RECORD`, `RULE`, `AI`, `DEMO`) to see what produced it.

## NASA and partner data

From [docs/EVIDENCE.md](docs/EVIDENCE.md), which also lists the model assumptions and validation results. *Kind*: **SAT** observed by satellite · **STATION** weather station · **MODEL** model estimate · **RECORD** published record.

| Dataset | Kind | Used for | Years | Scale | Limit |
| --- | --- | --- | --- | --- | --- |
| NASA POWER daily (Tmax, Tmin, rain, humidity) | MODEL (MERRA-2 + satellites) | all season and rotation calculations | 2001–2026 | ~50 × 60 km | the upazila's weather, not the field's; corrected to BMD normals |
| GPM IMERG daily rain | SAT | monsoon onset; check on POWER rain | 2001–2026 | ~11 km | small storms missed or overstated |
| NASA NEX-GDDP-CMIP6 (8 models, SSP2-4.5 / SSP5-8.5) | MODEL | the climate change applied on `/farmer/signals` (SSP2-4.5) | 2041–2050 | ~25 km | models disagree; each is run separately |
| MODIS MOD13Q1 NDVI per field | SAT | stressed and bare seasons | 2001–2026 | 250 m | the field and its neighbours |
| Landsat WELD NDVI | SAT | Rabi greenness a generation ago | 1988–2001 | 30 m | a different sensor; only clear changes are read |
| MODIS monthly NDVI and LST, MERRA-2 evaporation | SAT / MODEL | regional trends | 2001–2026 | ~5–50 km | area averages |
| GRACE / GRACE-FO mascons | SAT | water stored under the region | 2002–2022 | hundreds of km | **a regional average, not a well or a field** |
| SMAP L4 root-zone soil moisture | MODEL (satellite assimilated) | this month's soil water | 2015–2026 | 9 km | cell average |
| SRTM + ASTER GDEM terrain | SAT | water standing, erosion | 2000–2013 | 30 m | sees crop and tree tops |
| NASA SEDAC population and elevation | RECORD | upazila context | 2020 | ~1 km | summary |
| Copernicus Sentinel-2 L2A | SAT | the field's green curve and starting rotation | 2025–2026 | 10 m | cloud gaps; crop name inferred |
| Copernicus Sentinel-1 RTC radar | SAT | Aman transplanting date | 2017–2026 | ~40 m | upazila median |
| ISRIC SoilGrids 2.0 (0–30 cm) | MODEL | soil carbon, pH, texture | 2020 map | 250 m | **a model estimate, not a soil test** |
| BMD station normals, SRDI fertiliser guides, FAOSTAT yields, DAM prices, BBS census | STATION / RECORD | correction, doses, yields, prices | varies | station / union / national | the nearest station, the union's typical soil, national averages |

Every number in the app carries one of these kinds as a label, and the register behind them is [src/engine/provenance.js](src/engine/provenance.js). The full source list, with fetch dates, is [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

## Challenge statement, line by line

| The challenge asks for | Where Agros answers it |
| --- | --- |
| A decision tool for crop rotation | `/farmer/signals` compares the best rotations for the field; `/farmer/plan` turns it into this season's step |
| NASA Earth observations | the 14 datasets above; listed with scale and limit in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) and [docs/EVIDENCE.md](docs/EVIDENCE.md) |
| Local soil information | SoilGrids per union and per field, SRDI doses, the farmer's own soil test (`/farmer/farm`) |
| Crop characteristics | the regional crops' duration, sowing windows, FAO-56 Kc, heat / cold / rain thresholds and residue in [src/engine/crops.js](src/engine/crops.js); the rules are in [docs/THRESHOLDS.md](docs/THRESHOLDS.md) |
| Farmer priorities and constraints | priority re-weighting; crops that need a power tiller, labour, a vegetable market or retting water leave the plan with the reason |
| Why, evidence, benefits, gaps and risks | the **why** card of every strategy ([src/engine/briefs.js](src/engine/briefs.js)) |
| Soil health over time | ICBM soil carbon and the NRCS principles for ten years; the months the field is under crop, straw or bare |
| Shifting temperatures and rainfall | 25 seasons of change on `/` and `/farmer/plan`; rain onset on `/officer/radar` |
| Water | FAO-56 irrigation per rotation, AWD for Boro, POWER root-zone wetness since 2002, GRACE and SMAP |
| Explaining the science and combining scales | the source label on every number, the glossary, and [docs/EVIDENCE.md](docs/EVIDENCE.md) (sources checked against each other) |
| Long-term resilience | the 40-run NEX-GDDP-CMIP6 × FAOSTAT ensemble |
| Reaching farmers | Bangla first, voice ([docs/VOICE.md](docs/VOICE.md)), 70-character SMS mode, works offline after the first visit |

## How it works

```
                 committed data (src/data/)                       the browser
  NASA POWER · IMERG · CMIP6 · MODIS · GRACE · SMAP · Sentinel     ┌─────────────────────────┐
  SoilGrids · SRDI · BMD normals · FAOSTAT · DAM prices   ──────►  │  src/engine/  (pure JS)  │
                                                                   │  climate → decision      │
  scripts/fetch/*  (re-run to refresh; never hand-edited)          │  rotation → soilfuture   │
                                                                   │  water · support · radar │
                                                                   └───────────┬─────────────┘
                                                                               ▼
                                              React pages: farmer · officer · public · games
```

- **Everything is computed in the browser** from committed data, so the demo works with no server and no key. Pages load on first visit only; after that a service worker serves the app offline.
- **The engine is pure** (`src/engine/`, `src/game/sim.js`, `src/game/saga.js`): no React, so every rule has a Node test.
- **Optional server parts** (`api/`, Vercel functions): the AI endpoints (Crop Doctor, Chakra Agent, voice, call transcription) run only with a key in `.env.local`; the shared boards return 503 in production until real authentication exists ([docs/SECURITY.md](docs/SECURITY.md)).
- **AI is checked, never trusted**: every answer from the model is verified against the app data it was given by [src/engine/replyCheck.js](src/engine/replyCheck.js) (rules such as `R1_RAIN_OFFSET`, `R3_OWN_DOSE`), asked for once more if it fails, then repaired. Actions are proposals; the office approves.

Stack: Vite 6, React 19, Tailwind 4, recharts, Leaflet / MapLibre, three.js (the games), WebXR.

## CloudCamp Congress 2026: AI-Native & Seed-to-Sale Architecture

Around that one decision, Agros has working screens from sowing to sale for the Farmer (`#/farmer`), Upazila Officer (`#/officer/exchange`, `#/officer/brief`, `#/officer/sensors`), and Customer/Buyer (`#/buyer`) workflows, plus a live `/docs` module (`#/docs`):

- **Live `/docs` Module (`src/pages/public/Docs.jsx`, `src/engine/liveDocs.js`):** 12-part pitch, the live answer check, what works and what is a demo, measured numbers, inline SVG end-to-end data-flow diagram, API/MCP documentation, team showcase with auto-resized (`160×160`) avatars, Markdown & PDF 1.4 export, and admin visibility controls (`ON` / `OFF (403)` / `Scheduled` date-time windows).
- **Multi-Agent Orchestration (`api/`):**
  - **LangGraph (`api/_answerGraph.js`):** Stateful answer → deterministic `replyCheck` (`R1`–`R3`, `C1`–`C2`) → 1× targeted retry → repair loop.
  - **LangChain Deep Agents (`api/_briefAgent.js`):** Officer Weekly Brief with isolated `StateBackend`, `[f:<id>]` fact citations (`WB1_`–`WB5_`), and mandatory `needsApproval: true` gate.
  - **Google ADK (`api/_adkAgent.js`) & Mastra (`api/_mastraAgent.js`):** `SequentialAgent` and `Mastra` tool-calling pipelines backed by Zod schemas and Q10 cold-chain, spot-vs-storage circuit breaker (`coldChain.js`), and upazila geo engines.
  - **Multi-Model Council & Local ML (`src/engine/chakraCouncil.js`):** Evaluates Gemini, Claude, Hugging Face, Meta, and 4-bit QLoRA fine-tuned Gemma 4 E4B (`notebooks/chakra_llm/make_chakra_llm.py`, served via Ollama as `agros-chakra`), alongside 7 on-device ONNX Crop Doctor models and WebLLM (`src/engine/chakraNeural.js`).
- **5 Custom MCP Servers (`MCP 2025-06-18`):**
  1. `agros-mcp` (`api/mcp.js` Streamable HTTP & `scripts/mcp/agros-stdio.mjs` stdio — 11 read-only agronomy, DAE BAMIS, DAM price & Q10 tools).
  2. `agros-field-ops-mcp` (`scripts/mcp/agros-ops-mcp.mjs` — 6 post-harvest/credit tools, 3 resources, 2 prompts).
  3. `agros-climate-rag-mcp` (`scripts/mcp/agros-climate-rag-mcp.mjs` — 6 RAG, SRDI OCR, Iceberg, Neo4j Cypher, Vega-Lite & PDF tools).
  4. `agros-weather-flood-mcp` (`scripts/mcp/agros-weather-flood-mcp.mjs` — 3 solar & Bangladesh division/upazila tools).
  5. `agros-escrow-exchange-mcp` (`scripts/mcp/agros-escrow-exchange-mcp.mjs` — 3 Bangla SMS split, hub bid & `/docs` access tools).
  - External servers (`faostat-mcp-server`, NASA `earthdata-mcp`, approval-gated `Kindwise`) route through `api/mcp-gateway.js` and `src/engine/mcpRegistry.js`.
- **Hybrid, Contextual & Semantic RAG:** `buildContextualChunk` + `semanticSplitDocument` (`src/engine/contextualRag.js`), bigram Jaccard deduplication (`src/engine/tokenOptimizer.js`), `int8` `Xenova/multilingual-e5-small` + BM25 (`RRF_K = 60` in `src/engine/semanticSearch.js`), Neon Postgres `pgvector` (`vector(384)` HNSW + GIN `tsvector` in `db/postgres/agros_vector_rag.sql`), and CRAG grading (`src/engine/ragRetrieve.js`).
- **Full Data Lifecycle & AI-DLC:** SRDI Soil Card Bangla/English OCR (`src/engine/soilCardOcr.js`), offline PDF 1.4 generator (`src/engine/pdfReport.js`), Apache Iceberg v2 partitioned lakehouse (`db/lakehouse/agros_iceberg_tables.sql`, `src/engine/lakehouseManifest.js`), Knowledge Graph & Neo4j Cypher (`src/engine/agriGraph.js`, `db/neo4j/agros_graph.cypher`), S3/R2 SHA-256 object storage (`api/_objectStorage.js`), DuckDB/BigQuery analytical views (`db/warehouse/agros_analytics.sql`), declarative Vega-Lite v5 specs (`src/engine/vizSpecs.js`), n8n/Zapier human-approved webhooks, GitHub Spec-Kit (`specs/seed-to-sale-os/`), `docs/MEMORY_BANK.md`, and local tunneling (`scripts/tunnel.sh`).

## AI models and training data

Agros's own models were trained and evaluated on Kaggle and Colab GPUs from **78 public datasets, about 216 GB
(201 GiB)**, as measured on 15 Dec 2026:

| Data | Sets | Size | Used by |
| --- | ---: | ---: | --- |
| Crop and plant-disease photos ([Project-AgML](https://huggingface.co/Project-AgML) on Hugging Face) | 75 | 206.7 GB | crop doctor training and scoring (`notebooks/kaggle/`, `notebooks/local/run_doctor_crops.py`) |
| Bangla and English speech (OpenSLR 37 and 53, English dialects) | 3 | 9.2 GB | speech recognition (`notebooks/kaggle/jobs/job_voice`, `notebooks/local/run_voice.py`) |
| **Total** | **78** | **215.8 GB** | |

The size is the sum of the files each training job downloads (`snapshot_download` of the dataset's `main` branch).
The list and saved sizes are in [docs/evidence/training-data-sizes.tsv](docs/evidence/training-data-sizes.tsv);
`npm run data:training-size -- --live` measures them again (sets can be re-uploaded on the Hub, so the saved,
dated figure is kept). Full table: [docs/TRAINING_DATA.md](docs/TRAINING_DATA.md).

What runs in the app, and how well:

- **Crop doctor on the phone:** a crop check plus models for tomato, rice, wheat, lentil, mustard, potato, maize,
  eggplant, chili, mango, banana and pests (ONNX, `public/models/doctor/`), promoted only through
  `scripts/ml/promote_doctor.mjs` into [doctor_registry.json](src/data/models/doctor_registry.json). A disease is named
  on its own only when the model reached 95% on held-back photos *and* on every independent field set; otherwise the app
  shows its measured field record beside the guess, or no guess at all.
- **Chakra agent:** Agros's fine-tuned Gemma ([docs/AGROS_LLM.md](docs/AGROS_LLM.md)), Gemini and Claude by API,
  retrieval over a checked knowledge base, and the LangGraph answer check. Measured: retrieval 60/65 first, live answers
  24/24 through the number check ([docs/EVIDENCE.md](docs/EVIDENCE.md)).
- **Size is not accuracy.** Held-back scores do not transfer to field photos (mango: 100% held back, 71% on another
  farm's photos); the field numbers in [docs/EVIDENCE.md](docs/EVIDENCE.md) are the ones to judge.

## Real, estimated or sample: the truthfulness rule

This is a product rule, not a footnote.

| | Real | Sample |
| --- | --- | --- |
| Weather, rain, climate projections | NASA POWER, IMERG, BMD normals, CMIP6 | — |
| Satellite views | Sentinel-1/2, MODIS, Landsat, GRACE, SMAP | — |
| Soil | SoilGrids (a model estimate, labelled so), SRDI guides | the farmer's soil-test entries in the demo |
| Prices, yields, census | DAM, FAOSTAT, BBS | — |
| Places and boundaries | real upazilas, unions and field coordinates | the demo's field outlines (labelled "sample boundary") |
| People | the named officer in `docs/REVIEW_LOG.md`, who agreed to be named | every farmer, request, plan and message |

Nothing is invented to look better: [docs/USER_TESTING.md](docs/USER_TESTING.md) and [docs/REVIEW_LOG.md](docs/REVIEW_LOG.md) record only real sessions, and every claim in [docs/SUBMISSION.md](docs/SUBMISSION.md) and [docs/EVIDENCE.md](docs/EVIDENCE.md) points to a file or a script.

## Verification

```bash
npm test          # 1459 tests, 0 failures on 17 Dec 2026 (Node's test runner; the suites are listed in package.json)
npm run build     # production build, chunk sizes reported
npm run check:mobile   # 10 pages at 390×844 and 3 pages offline: 10/10 and 3/3 on 16 Dec 2026
npm run evidence  # regenerates the measured section of docs/EVIDENCE.md
```

What the tests cover: the climate and decision engine, rotation ranking, ICBM carbon and FAO-56 water, the rain-onset rule, field geometry (geodesic area on WGS84), the support matcher (its question score is a floor), the AI reply checker, the call-note seal, the game simulations and story campaigns, and the API handlers' guards and rate limits.

Validation that exists today (details and numbers in [docs/EVIDENCE.md](docs/EVIDENCE.md)):

- the rain-onset rule against BMD station onsets at three stations (within a week);
- POWER rain against IMERG, and the soil-water balance against SMAP;
- the crop-stress model's skill reported per place, as measured, in [docs/EVIDENCE.md](docs/EVIDENCE.md) (no page shows it since the Science page was removed);
- the crop rules for Boro, wheat and lentil reviewed one by one by the Dhamrai Upazila Agriculture Officer (Boro's heat limit moved to 36 °C on his advice; [docs/REVIEW_LOG.md](docs/REVIEW_LOG.md)).

## What people said

Team-reported sessions, written up in [docs/USER_TESTING.md](docs/USER_TESTING.md):

- **4 November 2026, Dhamrai**: five farmers used the app; the Upazila Agriculture Officer went through it and rated it 100 out of 100; three people played the farm game and two children the kids' game. Tasks and timings were not recorded, so that session is reported as what it is.
- **12 November 2026, Dhamrai**: three farmers and a Sub-Assistant Agriculture Officer used the app; their answers are recorded in their own words. The same day the Upazila Agriculture Officer reviewed the crop rules by phone.

- **12 November 2026, Kulla block SAAO**: asked for colour icons for each threat and voice guidance for older
  farmers; both are now on the farmer's risk card.
- **13 December 2026, Dhamrai Upazila Agriculture Office**: received the team's review letter and stamped it; four
  agronomy faculty reviewed the app on a phone, and farmers and a cold-store owner used it (photos on
  [the team page](https://agroscongress.vercel.app/#/team)).

The in-app test kit (`/testkit`) records the next sessions with consent first, timings and an export, so later claims can be traced.

## Run it yourself

Needs Node 18 or newer.

```bash
git clone https://github.com/razibr246/Agros.git
cd Agros
npm install
npm run dev            # http://localhost:5173  (in-memory stand-ins for the shared boards)
npm test               # all Node suites
npm run build          # dist/: hash routing, works on any static host
npm run preview
npm run build:single   # dist-single/index.html with the app JS/CSS inlined

# Standalone stdio MCP servers (MCP 2025-06-18 / JSON-RPC 2.0)
npm run mcp:stdio      # agros-mcp (10 agronomy, DAE BAMIS, DAM price & Q10 tools)
npm run mcp:ops        # agros-field-ops-mcp (6 post-harvest/credit tools, 3 resources, 2 prompts)
npm run mcp:rag        # agros-climate-rag-mcp (6 RAG, OCR, Iceberg, Neo4j, Vega-Lite & PDF tools)
npm run mcp:weather    # agros-weather-flood-mcp (solar & Bangladesh 8-division/upazila tools)
npm run mcp:exchange   # agros-escrow-exchange-mcp (Bangla SMS split, hub bids & /docs access)

# Optional local dev tunneling
npm run tunnel:localtunnel
```

Optional features (AI doctor and agent, voice, call transcription, Auth0 sign-in, map keys) read `.env.local`; see [.env.example](.env.example). Nothing in the core app needs a key, and secrets are never committed.

Refreshing data: `npm run` lists the `fetch:*`, `data:*`, `photos:*` and `train:*` scripts ([scripts/README.md](scripts/README.md)). Generated data is never hand-edited; change the script and re-run it.

## Repository map

| Path | What is there |
| --- | --- |
| [src/engine/](src/engine/) | the pure engine: climate, decision, rotation, `soilfuture.js` (ten-year rotation futures), water, support, provenance, AI reply checks, call notes, field geometry |
| [src/pages/](src/pages/) | farmer, officer and public pages; routes in [src/App.jsx](src/App.jsx) |
| [src/components/](src/components/) | shared UI, charts, maps, the Chakra Agent, the guided tours |
| [src/data/](src/data/) | committed datasets by kind (`climate/`, `water/`, `soil/`, `radar/`, `fields/`, `market/`, `support/`, `models/`); [src/data/README.md](src/data/README.md) |
| [src/game/](src/game/) | Harvest Horizon and Tara and the Dream Fields (pure simulations plus three.js scenes) |
| [src/voice/](src/voice/) | the voice and SMS brain, answering from the same engine numbers |
| [scripts/](scripts/) | fetch, build, onset, photo and training scripts; [scripts/README.md](scripts/README.md) |
| [api/](api/) | Vercel functions (AI endpoints with key pool and rate limits, LangGraph, Deep Agents, Google ADK, Mastra, R2/S3 object storage, MCP Streamable HTTP) |
| [db/](db/) | SQL & graph schemas: `postgres/` (`agros_platform.sql`, `agros_vector_rag.sql` pgvector HNSW + GIN), `postgis/`, `neo4j/`, `warehouse/` (DuckDB/BigQuery views), `lakehouse/` (Apache Iceberg v2) |
| [specs/](specs/) | GitHub Spec-Kit artifacts (`specs/seed-to-sale-os/spec.md`, `plan.md`, `tasks.md`) |
| [docs/](docs/) | [EVIDENCE](docs/EVIDENCE.md) · [DATA_SOURCES](docs/DATA_SOURCES.md) · [THRESHOLDS](docs/THRESHOLDS.md) · [RADAR](docs/RADAR.md) · [VOICE](docs/VOICE.md) · [SECURITY](docs/SECURITY.md) · [MEMORY_BANK](docs/MEMORY_BANK.md) · [REVIEW_LOG](docs/REVIEW_LOG.md) · [USER_TESTING](docs/USER_TESTING.md) · [SUBMISSION](docs/SUBMISSION.md) · [DEMO_SCRIPT](docs/DEMO_SCRIPT.md) · [CHANGELOG](docs/CHANGELOG.md) |
| [public/radar/](public/radar/) | the original Ropon Radar prototype (Apache-2.0) |
| [public/](public/) | static files: phone models (`models/doctor/`), `llms.txt`, `llms-full.txt`, `judges.html`, `.well-known/agent-card.json` |
| [notebooks/](notebooks/) | Colab and Kaggle training: crop doctor, harvest models, Chakra LLM fine-tune, speech; map in [notebooks/README.md](notebooks/README.md) ([docs/TRAINING_DATA.md](docs/TRAINING_DATA.md)) |
| [services/voice-agent/](services/voice-agent/) | the separate voice agent project, with its own [AGENTS.md](services/voice-agent/AGENTS.md) |
| [tests/e2e/](tests/e2e/) | end-to-end tiers (features, boundaries, combinations, scenarios) |
| [firmware/](firmware/) | `agros-field-node`: an ESP32 field sensor node that signs readings for `/api/sensors` (written, not yet built or tested on hardware) |
| [native/](native/) | `visit-anneal`: the officer visit planner's annealing in Rust |
| [tools/](tools/), [workflows/](workflows/) | maintenance agents and data refresh; n8n workflow |
| [video/presentation/](video/presentation/) | the pitch video project (Remotion); every claim traced to the repo |

## Limits and what is still missing

Said plainly, because the app says it too:

- NASA POWER weather is a ~50 km model estimate and SoilGrids a 250 m model estimate: neither is a measurement of the farmer's field. GRACE is a regional average, not a well.
- The crop thresholds are published starting values; three crops' rules have been reviewed by an officer, the rest have not ([docs/REVIEW_LOG.md](docs/REVIEW_LOG.md)).
- The farmers, requests and plans are samples. The shared boards and sign-in are not authorised server-side yet, so they are off in production.
- No paying customer or signed pilot yet; the Dhamrai pilot letter is a draft until the office signs it.
- No field trial has been run; the two Dhamrai sessions are team-reported, and the first was not recorded task by task.
- The crop-stress model's skill is modest and is shown per place as measured; the 2040s ensemble gives scenarios, not probabilities.

## Contributors

Team Doom ([team page](https://agroscongress.vercel.app/#/team)):

| | Name | Role |
| --- | --- | --- |
| <img src="public/team/lead.webp" width="64" /> | **Razib Miah** ([@razibr246](https://github.com/razibr246)) | Team leader · developer · AI/ML engineer |
| <img src="public/team/rakibul.webp" width="64" /> | **Md. Rakibul Islam** ([@Rakibul-Rakib1](https://github.com/Rakibul-Rakib1)) | Researcher & IoT · project lead |
| <img src="public/team/lamia.webp" width="64" /> | **Lamia Akter Sharifa** | Product / UX designer |
| <img src="public/team/anika.webp" width="64" /> | **Anika Anzum Autoshie** | Presenter · video editor |
| <img src="public/team/toufiq.webp" width="64" /> | **Mir Toufiq Ahmed** | Agriculture student · domain expert · field research |
| <img src="public/team/nrb-london.webp" width="64" /> | **Md Muddaser Fayaz Minhaj** | Researcher & developer · NRB, London |

## Licence and attribution

- Application code: [MIT](LICENSE). Ropon Radar prototype in `public/radar/`: [Apache-2.0](public/radar/LICENSE). Rigged people in `public/models/people/`: CC0 ([LICENSE.md](public/models/people/LICENSE.md)); the MakeHuman-built farmers in `public/models/folk/` carry their own [LICENSE.md](public/models/folk/LICENSE.md).
- NASA data courtesy of NASA Earth Science, NASA POWER, NASA GIBS and Earthdata; contains modified Copernicus Sentinel data (2017–2026); soil from ISRIC – World Soil Information (SoilGrids 2.0); yields from FAOSTAT; Bangladesh records from BMD, SRDI, DAM and BBS. Each dataset keeps its own terms; see [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md).

<div align="center"><sub>Started at NASA Space Apps 2026, built for the CloudCamp Congress AI Builder competition by Team Doom, for the farmers who feed Bangladesh.</sub></div>
