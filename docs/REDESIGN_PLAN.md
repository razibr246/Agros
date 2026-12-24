# Redesign plan: public, farmer and officer pages (to Congress Day, 26 Dec 2026)

Source: *SMART-A Climate-Smart Farming Blueprint* (PDF, Nov 2026). This plan takes what the blueprint asks for and
maps it onto the app as it is, step by step. Each step names its files and ends with a check that must pass before
the next step starts. Several agents edit this repo: take one step at a time, check `git status` first, and tick the
box here when the check passes.

## What we take from the blueprint, and what we don't

Take:
- One stage-aware hazard list per field (heat at flowering, cold, water deficit, flash flood, salinity, late planting),
  each with its trigger numbers and the rule's source.
- Advice cards that show three things apart: **calculated** numbers, **cited** research, **AI** wording.
- A curated, cited knowledge base (BRRI, FAO-56, IRRI, SRDI, DAE), so the Chakra agent can cite a page, not only app data.
- GloFAS river discharge for flood warnings (the app has none yet).
- An officer triage view that ranks farms by risk and drafts 160-character Bangla SMS.
- A sustainability page that sorts every number into measured, model estimate, projection or farmer-reported.
- Measured evidence (retrieval, faithfulness, FAO-56 parity, mobile and offline tests) before any claim.

Don't take:
- **The stack change** (Next.js, FastAPI, Neon, LangGraph). The app already runs on Vite + React + Vercel functions with
  967 passing tests; rebuilding it in four weeks would cost the month and risk the demo.
- **Numbers we cannot trace.** Any figure on screen or in a slide (farm counts, losses, savings, cost per farm) must
  come from a file or script in this repo, as `AGENTS.md` requires. The blueprint's figures are leads to check, not facts.
- **Target scores as claims.** "Faithfulness ≥ 0.85" is a goal; report what the tests measure.

## Facts checked for this plan (27 Nov 2026)

- Google's deprecations page (aistudio.google.com/docs/deprecations) lists gemini-2.5-flash and gemini-2.5-pro for
  1 Dec 2026, and gemini-2.5-flash-preview-tts and gemini-3.1-flash-tts-preview for 18 Dec 2026. The app's defaults
  (gemini-3.5-flash-lite, gemini-3.8-flash, gemini-3.8-flash-tts and -lite-tts) have no announced date;
  gemini-3.1-flash-lite, the agent's second choice, is listed for 7 May 2027. Only `api/tts.js` still has a branch for
  gemini-3.1-flash-tts-preview (an env override).
- Already in the app: Sentinel-1 and -2 readings, AWD logic, heat/cold/late-blight rules (`engine/weatherRisk.js`,
  `engine/heatWatch.js`), 16-day forecast and irrigation plan, consent before call recording, an offline service worker
  (`public/sw.js`), SMS splitting, provenance tags (`<Tags>`), and an answer checker (`engine/replyCheck.js`).
- Missing: GloFAS, a cited institutional corpus, one unified hazard list, an officer triage ranking, a sustainability
  page, and a visible "saved copy from …" badge when offline.

## Decision for you before step 1

- **Name.** The blueprint says "Agros" collides with agrosglobal.com and a Thai firm. Check those yourself; if you
  rename, change only `src/config/brand.js` (this resets saved demo state, see `AGENTS.md`). The plan works either way.

## Steps

Dates are targets. MVP freeze 10 Dec; feature freeze 18 Dec; after that only evidence, fixes and rehearsal.

### Step 0 — Ground work (27–28 Nov)
- [x] Commit the current work in small commits.
- [x] Remove the gemini-3.1-flash-tts-preview branch from `api/tts.js` and its test (it shuts down 18 Dec).
- [x] Removed on request (27 Nov): the Field Future page and the Science page, with their components and the
      federated-learning demo. Engines they shared with working pages stay.
- [x] Run the ui-consistency *finding-patterns* pass over `pages/farmer`, `pages/officer`, `pages/public/Home.jsx` and
      `components/ui.jsx`, and write the checklist it produces. Every later UI step is checked against it. Keep the
      current design system; take from the blueprint only what fits it: 48 px tap targets, tabular numerals, and
      high-contrast risk colours.
- Check: `npm test` and `npm run build` pass; the checklist exists.
  Done 27 Nov: reference farmer/Signals.jsx, 27 pages counted; the checklist travels with the UI tasks (ui-consistency keeps
  measured checklists out of the repo). Its headline rules: PageHeader for titles, Card for sections, Tags on every
  number, Note for limits, Button for actions, h2 at 20px, T()/L() for all text.

### Step 1 — One hazard list per field (28 Nov – 2 Dec)
- [x] `src/engine/hazards.js` (pure, tested): for one field, return the hazards above, each as
      `{ id, severity, daysAhead, trigger: {...numbers}, rule: {bn,en}, source }`. Build it from the existing
      `weatherRisk.js`, `heatWatch.js` and `fieldwater.js`; do not copy their thresholds. Any new threshold goes into
      `docs/THRESHOLDS.md` with its source first.
- [x] Salinity and haor: a field in a saline zone or a haor is never told to dry its field (AWD off), with the reason.
- [x] `src/engine/hazards.test.js`, one test per hazard and per boundary; add it to `package.json` "test".
- Check: tests pass; for each of the three demo places (Godagari = Barind, Gowainghat = haor field GOW-RU-0501,
  Dacope = coastal) the list matches a hand calculation written in the test.
  Done 2 Dec: 10 tests in `hazards.test.js`, the three places worked by hand; the haor demo field is marked in parcels.json.

### Step 2 — River flood from GloFAS (1–4 Dec)
- [x] `scripts/fetch/glofas.mjs`: daily discharge history for each upazila's nearest river cell (Open-Meteo flood API),
      saved as data; record it in `docs/DATA_SOURCES.md` and add it to `scripts/refresh-data.sh`.
- [x] The live forecast is fetched in the browser like the weather. The flood rule compares forecast discharge with the
      cell's own 90th percentile (discharge in m³/s is not a river level; never compare it with danger marks in metres).
- [x] Add the flood hazard to `hazards.js`, tagged `MODEL`, and send people to BWDB/FFWC as the official warning.
- Check: tests with saved discharge pass; the rule fires on the 2017 and 2022 Sylhet flood weeks in the history.
  Done 2 Dec (`riverFlood.test.js`). Fires: 2022 from 16 June (high 17–18 June); 2017 June from 12 June, August high
  12–19 August. Missed, and kept as a test: the start of the March–April 2017 haor flash flood (flow 92 → 377 m³/s,
  under the cell's high-flow level of 586) until 22 April; the haor heavy-rain rule covers that case. Found on the way:
  the API returns nothing before 1997 (its docs say 1984); Dacope (tidal) and Bakerganj (no river cell) are not
  checked; Dhamrai and Sitakunda are small rivers, checked but marked less reliable.

### Step 3 — A cited knowledge base (1–7 Dec)
- [x] `src/data/knowledge/` hand-entered passages from BRRI, FAO-56, IRRI (Safe AWD), SRDI and DAE documents: each with
      title, organisation, year, page, URL, crop and hazard tags, and a `CHECKED` date. Never invent a passage or a
      page number; if a document cannot be opened, leave it out.
      (3 Dec: 19 passages drafted by an agent from FAO-56 (5), the CCAFS/IRRI 2014 AWD brief (7) and BRRI's 2022
      "50 Years of Technological Advances in Rice" (7, scanned pages read by eye). SRDI and DAE left out: SRDI's site
      holds only administrative PDFs and DAE's portal could not be opened. Every passage has `reviewedBy: null`
      until a person opens the source and checks it; the chip says so.)
- [x] `scripts/build/train_chakra_brain.mjs` indexes them; answers show citation chips that open the passage.
      (`components/chakra/CiteChips.jsx`; `api/agent.js` strips `[cite:id]` markers from the spoken reply and returns `cites`.)
- [x] `engine/replyCheck.js`: a rule that every cited id was among the retrieved passages, with a test.
      (`C1_UNKNOWN_CITATION`: asked for again, then the unknown marker is removed; tests in replyCheck and api/agent.)
- [x] Grow `scripts/build/chakra_retrieval_eval.json` to 60 questions (Bangla and English); keep the floor test.
      (45 first, 53 in the top three; floor raised to 44 and 52.)
- Check: retrieval floor test passes; Colab Part 3 rerun shows BM25 vs embeddings on the new set.
  (Floor test passes. Colab Part 3 not rerun: it needs a person to run the notebook after `npm run colab:data`.)

### Step 4 — Farmer pages (4–10 Dec) → MVP freeze 10 Dec
- [x] Home (both modes: `pages/farmer/Dashboard.jsx` and `components/farmer/SimpleFarmerDashboard.jsx`): risk lights
      from `hazards.js` at the top, then the two most urgent actions. (3 Dec: `components/farmer/RiskLights.jsx`,
      `ActionCards.jsx`; logic in `engine/farmerHome.js`. Grey "not checked" is kept apart from green "clear".)
- [x] Action cards: three labelled parts — calculated numbers, cited passage, AI wording (when used) — plus
      "I did this" which logs the action as farmer-reported. (Heat, cold, rain and late planting have no passage in
      the library yet, and their cards say so; no card uses AI today.)
- [x] A 16-day calendar of stage + hazards + watering days (reuse `ClimateSmartPlan.jsx`).
      (`components/fields/ForecastCalendar.jsx`, inside the two-week plan on Today.)
- [x] "Saved copy from …" badge whenever data comes from the offline cache. (`engine/savedCopy.js` keeps the last
      forecast and river forecast for 7 days; the badge sits in the farmer layout. The service worker now also saves
      the built files of the first visit and looks them up with `ignoreVary`, so a reload with no server works.)
- [x] `/farmer/impact`: water and pump cost saved (model estimate), methane range (projection, with the N₂O
      trade-off), hazards warned ahead (measured from the app's own log), actions done (farmer-reported).
- Check: the patterns checklist, `npm test`, `npm run build`, and a Playwright pass at 390×844 on every farmer page
  with no console errors; reload offline works.
  (3 Dec: 751 tests pass, build passes; 13 farmer pages at 390×844 with no console errors and no sideways scroll;
  reload with the preview server stopped opens the farmer home; with Open-Meteo blocked the badge reads "Saved copy
  from 3 Dec, 13:27". The patterns checklist was not run as a separate skill pass.)

### Step 5 — Officer and public pages (10–18 Dec) → feature freeze 18 Dec
- [x] Officer triage (`pages/officer/Dashboard.jsx` or a new `Triage.jsx`): farms ranked by worst hazard, filter by
      union and hazard, map of clusters, "draft SMS" that stays ≤ 160 characters per part (`engine/text.js`). Sending in
      the office's name still needs an officer's approval.
      Done 3 Dec: `/officer/triage` (`pages/officer/Triage.jsx`, `engine/triage.js`). Each planned farm runs through
      `fieldHazards` with its union-centre forecast, soil-test EC and haor landform; a farm without a plan is "not
      checked", never safe, and the water balance is not run there. Bangla SMS goes as Unicode, so the real limit is
      70 characters in one part and 67 a part when split (160/153 only for English); `smsInfo` checks that. The draft
      is saved only on the officer's "Reviewed: save in demo" tap, and nothing is delivered.
- [x] Officer flood panel from step 2. `components/officer/FloodPanel.jsx` on the triage page: the GloFAS flow at the
      upazila's cell against its own 90th percentile and 2-year level, a flow, never a water level; tidal places say
      "not checked"; links FFWC.
- [x] Public home (`pages/public/Home.jsx`): a live strip for the three demo places, one tap into each demo farm, a
      plain diagram of "calculated → cited → AI", and the sources strip. A demo switch for "April heat at flowering"
      must say SIMULATED on every number it changes.
      Done 3 Dec: `components/home/LiveStrip.jsx`, `engine/demoPlaces.js` (Godagari/Rahim, Gowainghat/Rahima on a
      haor field, Dacope/Prahlad). The switch moves "today" to 3 days before Boro's heat window and lifts three days
      above the limit; the date, hottest day and heat risk carry "Simulated"; the river is left out of it.
- Check: as step 4, for officer and public pages; officer approval test still passes.
      3 Dec: `npm test` passes (`src/engine/triage.test.js`, 7 tests; the game navigation test failed once under load
      and passed on rerun), `npm run build` passes; Playwright at 390×844 on `/officer/triage` and `/`: no console
      errors, no sideways scroll, the switch on and off, "Open this farm" opens Rahima's home. On 3 Dec the live
      forecast gave no risk at any farm, so the SMS cards were checked by the tests, not on screen.

### Step 6 — Evidence (18–22 Dec)
- [x] Measured, from scripts in the repo: retrieval (Colab notebook), answer-check pass rate on a fixed question set
      (`replyCheck`), FAO-56 unit checks (1 mm over 1 ha = 10 m³), harvest model scores, mobile and offline test runs.
      Done 3 Dec: `npm run evidence` (`scripts/build/evidence.mjs`), `-- --live`, `-- --tests`, and
      `npm run check:mobile`. Retrieval is measured with BM25 as the app runs it; the Colab notebook has **not** been
      run, so its comparison is listed as missing. The live answer check found that amounts written in words are not
      read by the G1 number check (4 of 24 answers); it is reported, not fixed. Fixed 10 Dec: G1 reads Bangla and English
      number words before a unit (tested); the live re-run that day passed 24/24 with 3 answers stating amounts in words. The first offline run failed on
      `/farmer` and the next three passed (later runs kept in `docs/evidence/mobile.json`).
- [x] Write them into `docs/EVIDENCE.md` with the command that produced each number. Real users or reviewers only in
      `docs/USER_TESTING.md` / `docs/REVIEW_LOG.md`.
- [x] Check: every number in the deck traces to `docs/EVIDENCE.md`.
      25 Dec: the "one field, in numbers" table is now worked out by `npm run evidence` (`scripts/lib/one_field.mjs`). It gave the same
      figures except the bare days, which are 75 a year, not 20; the submission is corrected and says which crops have no price.
      3 Dec: the test count in `docs/SUBMISSION.md` now comes from `docs/EVIDENCE.md`; "AgroVision" renamed to Agros in
      the submission, video and demo scripts. **Open:** the "one field, in numbers" table was read from the removed
      Field Future page and no script reproduces it (marked in `docs/SUBMISSION.md`); the dataset, census and
      validation figures are records or earlier checks with their own scripts, not yet in the generated section.
      10 Dec: the generated section now reads the retrieval comparisons (Colab/local and Gemini embeddings, on the
      60-question, 194-passage set of 4 Dec) and the crop doctor's 95/97/99% gate counts from their result files; the
      submission's test count (979/979, build passing) is from that run. Still open: the "one field" table.

### Step 7 — Deploy and rehearse (22–26 Dec)
- [ ] Production deploy on Vercel with the keys set there; health check of each AI endpoint.
- [ ] Local build ready as a backup (`npm run build && npm run preview`), plus a recorded demo video.
- [ ] (script updated; the rehearsal needs a person) Update `docs/DEMO_SCRIPT.md` to the new pages; rehearse the 2- and 5-minute versions.
- Check: a full demo run on the deployed site and one offline.

Notes (3 Dec): production is https://agroscongress.vercel.app (Vercel project `agroscongress`, deployed from `main` on
every push, public). `npm run check:deploy` loads six pages at phone size and calls every API route; on 3 Dec all pages
loaded without errors and plans/messages refused as they should (503), but the four AI routes answered "not
configured": that project has no `GEMINI_API_KEYS` and no Upstash/KV store, and the rate limiter fails closed without
one. Setting both is the owner's call (billing); until then AI demos run on the local build with `.env.local`.
`docs/DEMO_SCRIPT.md` now follows the current pages (live strip, plan, signals, triage, evidence) and the review log; README, SUBMISSION and the November video script no longer send readers to the removed Field Future page. The video and the
2- and 5-minute rehearsals need a person.

## Who does what

Engine steps (1, 2, 3) can run in parallel; UI steps (4, 5) start once step 1 lands because they read `hazards.js`.
Data in step 3 needs a person to open each source document; an agent may draft, but a person checks each passage.
