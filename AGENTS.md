# Repository Guidelines

Agros: a crop-rotation and climate-smart farming tool for Bangladeshi smallholders and agriculture officers, entered
in the CloudCamp Congress AI Builder competition (domain AgriSphere AI, challenge Climate Smart Farming; entry sheet
`docs/CLOUDCAMP_CONGRESS.md`) after starting at NASA Space Apps 2026. The event name and challenge live in
`src/config/brand.js` (`PROJECT_EVENT`, `PROJECT_COMPETITION`); never label anything as official, government-issued or
a NASA award. A Vite + React 19 single-page app (HashRouter, Tailwind v4, recharts, Leaflet/MapLibre) that computes
everything in the browser from committed data; `README.md` maps each line of the challenge statement to a page.
This is the one guide for every coding agent, in the open [AGENTS.md](https://agents.md) format. Edit this file, not the
pointers: `CLAUDE.md` and `GEMINI.md` import it, `.github/copilot-instructions.md` links to it, `.gemini/settings.json`
and `.aider.conf.yml` load it, and Codex, Cursor and other AGENTS.md-aware tools read it directly. The nearest
AGENTS.md to the file being edited wins: `services/voice-agent/AGENTS.md` applies inside that folder. An instruction
in the chat overrides both. When you learn something every agent needs (a command, a trap, a rule), add it here.
The product name lives in `src/config/brand.js` (`PROJECT_NAME`, `PROJECT_NAME_PARTS`); use it rather than typing
the name, and note that renaming changes `STORAGE_PREFIX`, so saved demo state starts fresh.
The logo (3 Dec 2026) is a Bangladesh harvest with no letterform: the flag's red sun on its bottle-green field, three
ripe paddy ears over a golden field and two doyel (দোয়েল) in flight, plus a small version (sun, field, one ear) for
32 px and below. Its geometry lives only in `src/components/brand/mark.js` (motion in `mark.css`); `BrandMark.jsx`
renders it, and `npm run brand:mark` writes it into `public/icon.svg`, the boot splash in `index.html` and
`scripts/build/brand/icons.html`, then renders the PNG icons and `public/og-image.png`. Never hand-edit those copies. Social tags need `SITE_URL` or Vercel's production URL.

## Commands

```bash
npm install
npm run dev                          # Vite dev server, with in-memory stand-ins for api/*
npm test                             # every Node test suite (list in package.json "test")
node --test src/engine/engine.test.js                                  # one suite
node --test --test-name-pattern="weights" src/engine/engine.test.js    # one test by name
npm run build && npm run preview     # production build in dist/, served locally
node tests/e2e/run_e2e.mjs --contracts-only   # e2e tiers, not in npm test (31 of 146 failed on 23 Dec 2026: compare, not a gate)
npm run build:single                 # inline app JS/CSS in dist-single/index.html; worker and public assets stay alongside it
npm run build && npm run check:mobile  # main pages at phone size plus offline reload (needs Playwright, see the script)
npm run check:deploy                 # pages and API of the live site; sends one question to each AI endpoint (uses quota)
npm run                              # list fetch:*, data:*, photos:* and train:* scripts (index in scripts/README.md)
bash scripts/refresh-data.sh         # daily data refresh + retrain (keys from .env.local)
```

Run one `npm run dev` per folder: it holds port 5173 (`strictPort`), and a second one stops with "Port 5173 is already
in use" instead of rebuilding the shared `node_modules/.vite` cache under every open tab (that showed "a new version of
the app is here"). Reuse the running server; if you need your own, `npm run dev -- --port 5180` gets its own cache.
The app itself builds on Node 18; the full `npm test`, `api/` and some scripts need Node 20+ (LangChain), and CI runs 22.
There is no linter or formatter. `npm test` plus `npm run build` is the validation path; for UI
changes also open the affected farmer, officer or public page. Tests import engine modules and JSON (via
`readFileSync`) only: Node cannot import `.jsx`, so logic that needs a test belongs in `src/engine/` (e.g. `smsSplit`
lives in `engine/text.js`).
`npm test` runs an explicit file list in `package.json` `"test"`, not a glob: a new `*.test.js` runs only once it is
added there. A listed file that does not exist is skipped without an error, so when you delete or rename a test, fix the list too.
CI (`.github/workflows/check.yml`) runs `npm test` and the build, and also fails on a high-severity `npm audit` advisory in
production dependencies, a container that does not start, or invalid `deploy/k8s/` files.

## Layout

- `src/App.jsx`: routes, every page lazy-loaded; four layouts in `src/layouts/`: public (`/`,
  the games `/farm` and `/kids`, `/buyer`, `/seller`, `/desk/:role` ...), `/farmer/*`, `/officer/*` and the supply apps
  (`/coldstore`, `/driver`, `/bank`). The game hub, `/play`, `/saga`, `/stories` and `/people` were removed on
  request (27 Nov 2026), with the Field Future and Science pages; do not bring them back unless asked. Note: `/games`, `/play` and
  `/farmer/future` are routed again since commit 24e0de6 (5 Dec 2026), whose message does not mention it; ask the owner
  before extending or removing them. The app covers Bangladesh only: the neighbouring-country and
  "beyond South Asia" section (`/abroad/:cc`) was removed on purpose, with its data, API, game farmers and scripts;
  do not bring it back unless asked.
- `src/store.jsx`: one context holds the selected farmer, field, priorities, requests and officer context, and derives
  the season decision (`engine/decision.js`), rotation (`engine/rotation.js`), field water and hotspots. NASA POWER
  climate per upazila loads lazily (`loadClimate(id)`) and is corrected to BMD station normals. The exported `clim` and
  `tm` stay `null` until `bootClimate()` finishes, so code that runs at import time must not read them; use
  `useStore().clim` or `loadClimate(id)`. Bilingual text goes
  through `T(bn, en)` and `L({ bn, en })`; numbers through `num()` / `bnDigits()` (`engine/dates.js`). Bangla first.
- Auth0 is optional and UI-only: `src/auth/AuthProvider.jsx` enables it only when `VITE_AUTH0_DOMAIN` and
  `VITE_AUTH0_CLIENT_ID` are set; otherwise `useAuth()` is a demo no-op and `/login` still offers sample accounts.
  `api/land.js` and the platform domains that call `verifyPlatformToken` (`api/_platform.js`) verify Auth0 tokens; the shared
  boards (`plans`, `messages`) do not, so signing in does not authorise them.
- `src/engine/`: pure functions, no React. `soilfuture.js` (used by Signals, the plan, Chakra and `/farmer/future`): `fieldContext` → `fieldFuture` runs every
  feasible rotation for ten years (ICBM soil carbon, FAO-56 water, NRCS soil health), `rank()` re-weights by the
  farmer's priorities, `climateLedger` does IPCC paddy methane, `modelTest` the 40-future ensemble.
- `src/data/`: grouped by kind (`climate/`, `water/`, `land/`, `soil/`, `radar/`, `fields/`, `market/`, `region/`,
  `media/`, `geo/`, `models/`, `support/`) plus the data modules (`upazilas.js`, `demo.js`, `stories.js` ...);
  see `src/data/README.md`.
  Seven upazilas, one per division (`UPAZILAS`); `stories.js` `LEVELS` fixes their order everywhere.
  The build keeps only the series listed in `CLIMATE_IN_APP` (`vite.config.js`) from each `climate_*.json`; a new
  series reaches the app only once it is added there too.
- Outside the app: `native/visit-anneal/` (Rust to WebAssembly port of `anneal` in `engine/visitQubo.js`; change the two
  together), `firmware/agros-field-node/` (Arduino sensor node), `workflows/n8n/`, `specs/`, and `tools/night-agent/`
  (unattended local agents, each in its own git worktree).
- `scripts/`: `fetch/`, `build/`, `onset/` (the rain-onset rule, also imported by `src/radar/onset.test.js`),
  `photos/`, `lib/`; index in `scripts/README.md`. Do not hand-edit generated data: change the script and re-run it.
  Moving a script changes its depth, so check its `ROOT` path and relative imports. The crop-stress model is generated
  too: `npm run train:stress` (`scripts/build/train_stress_model.mjs`) writes `src/data/models/stress_model.json`,
  which `src/engine/stressModel.js` reads (no page shows it since the Science page was removed). Its skill is reported per place, as measured.
- `api/`: Vercel functions. Keep total non-underscore `api/*.js` handlers <= 12 to stay within Vercel Hobby's deployment limit; the 21 platform domains in `ROUTES` (`_anchor.js`, `_connect.js`, `_track.js`, `_users.js`, `_market.js`, `_community.js`, `_escrow.js`, `_analytics.js`, `_accounts.js`, `_trade.js`, `_bazar.js`, `_health.js`, `_n8n.js`, `_zapier.js`, `_sensors.js`, `_srdi.js`, `_agents.js`, `_secondlook.js`, `_sms.js`, `_track.js`, `_connect.js` ...) route through `api/platform.js` via `vercel.json` rewrites, sharing `api/_platform.js` (Auth0 RS256, Neon `/sql`, O(1) versioned Redis cache, SHA-256 `agros_audit_log`). Schema: `db/postgres/agros_platform.sql` (`node scripts/db/verify_schema.mjs` validates, `node scripts/db/migrate_neon.mjs` applies over Neon HTTP). `plans` and `messages` are demo boards: hosted/production builds return 503 for
  them (`api/_runtime.js`) until real server-side auth exists; do not remove that guard without it. `vite.config.js`
  serves in-memory copies in dev only.
  The AI endpoints (`doctor`, `agent`, `tts`, `transcribe`) share `api/_body.js`, `api/_rateLimit.js` (Upstash,
  fail-closed in production) and `api/_keypool.js` (multiple Gemini keys; agent/doctor add provider fallbacks);
  reuse them, and add a test, for any new endpoint.
  MCP (`docs/MCP.md`): `api/mcp.js` and `scripts/mcp/agros-stdio.mjs` serve the read-only tools in `src/engine/agrosTools.js`;
  `api/mcp-gateway.js` calls outside MCP servers only as `src/engine/mcpRegistry.js` allows (regional and paid servers
  stay off, photo tools need a person's approval and are refused when hosted). Add a tool only with its source and a test.
- চক্র এজেন্ট (Chakra Agent), in the farmer and officer headers: rules, permission policy and hash-chained audit log in
  `src/engine/chakra.js` (pure, tested), UI and agent loop in `src/components/chakra/`, conversation through `api/agent.js`
  (the model may only propose actions), and `src/voice/brain.js` + `src/engine/chakraLLM.js` as the offline fallback and
  RAG over `src/data/models/chakra_knowledge_base.json` (`npm run train:chakra`; regenerate when app data changes). Every
  AI answer is checked against the app data it was sent by `src/engine/replyCheck.js` (rule ids such as `R1_RAIN_OFFSET`,
  `R3_OWN_DOSE`), asked for once more if it fails, then repaired; new rules go there with a test. For a sick crop, draining, pruning, uprooting or burning may be said only when the app's own steps say it (`R10_UNSOURCED_STEP`), and `plainWater()` puts the water light's colour in words. An officer who asks which farmer to see first is always given a name from `area.open` (`R11_WHICH_FARMER`), and `unpromised()` takes "soon" out of "the office will answer soon". Dates are checked too (`G2_UNGROUNDED_DATE`, `engine/replyDates.js`: a day must be in the data, the question, a from–to pair or the 16 forecast days), and a sentence whose
  figure or date is still wrong after the retry is dropped by `repairReply`, never sent. `components/docs/AnswerCheck.jsx` on `/docs` runs this same check on text a visitor spoils. That answer -> check -> one retry -> check order is a LangGraph state graph, `api/_answerGraph.js`
  (`@langchain/langgraph`, tested in `api/_answerGraph.test.js`), shared by every provider; change it there, not in
  `api/agent.js`. LangChain packages need Node 20+ and stay in `api/` and `scripts/`: nothing in `src/` may import them
  (a test fails if it does), so the browser bundle and its Node 18 floor are unchanged.
- Chakra council and Agros's own model (`docs/AGROS_LLM.md`): `api/agent.js` can ask every model with a key at once
  (Gemini, Claude, Hugging Face, Meta, and Agros's fine-tuned Gemma on any OpenAI-compatible server via `AGROS_LLM_URL`)
  and send the best answer by `replyCheck` (`src/engine/chakraCouncil.js`, tested); `CHAKRA_COUNCIL` = `all` (default, the owner's
  wish of 24 Dec 2026: Gemini, Gemma and one of Qwen, GLM or GPT-OSS (`onDuty`) start at the same time and the other two after 10 s or when a main model fails, so the free Cloudflare units last the day instead of 17 questions, and a helper such as Gemma, Qwen, GLM or GPT-OSS (hosts, unit prices and the reason for each in `api/_openHost.js`) is sent only when the main models have no equally good answer), `help` (helpers wait 3 s, spends less quota), `deep` or `off`; a helper's quick answer is kept in hand while a main model still works (`MAIN_WAIT`, longer when deep), and a clean main answer ends the wait; `node scripts/eval/council_live.mjs` shows who answers on the live site. Never turn on a host that needs a card by itself. "Better than Gemini/Claude/GPT" may be claimed only from `npm run eval:chakra`
  (`scripts/eval/chakra_bench.json`, writes `src/data/models/chakra_bench.json`), never from training loss. Training data
  comes from `npm run data:chakra-sft` (checked passages only; no sample people, no doses) and must never include a
  benchmark case; the Colab notebook is generated by `notebooks/chakra_llm/make_chakra_llm.py`.
- Weekly upazila brief (`POST /api/brief`, `api/_briefAgent.js`, Deep Agents on Gemini via `@langchain/google`): the
  agent's only data tools are five read-only Agros tools, and it sees their results only as numbered facts
  (`src/engine/weeklyBrief.js` `factsFor`) that it must cite as `[f:<id>]` on the line where it uses them; `checkBrief`
  rejects any number not in a fact cited on its line (`WB1_`–`WB5_`), with one retry through `api/_answerGraph.js`.
  The answer is a draft (`needsApproval: true`): nothing is sent or stored. Do not give the agent raw tool results,
  web search or file tools that touch disk (it uses `StateBackend`). `@langchain/google-genai` and Google's
  OpenAI-compatible endpoint both failed with Deep Agents (tested); keep `@langchain/google`. Anything sent in the office's
  name needs an officer's approval in every mode; keep it that way.
  The page (`/officer/brief`) also shows the facts at a glance and offers a no-AI fact sheet from
  `src/engine/briefPreview.js`, which reads the same sources as the agent's tools and words them through `factsFor`
  (a test holds them equal and runs `checkBrief` on the sheet); change the two together.
  Cited passages (`src/data/knowledge/passages.js`) are a source's own words with page and URL: copy them exactly,
  never from memory, leave out a document that cannot be opened, and set `reviewedBy` only after a person checks the
  source. The agent cites one as `[cite:<id>]`; `C1_UNKNOWN_CITATION` rejects any id not retrieved for that turn.
  `C2_UNSOURCED_SOURCE` rejects "BRRI/BARI/BMD/FAO says" when no passage or source from them was given. The red
  team (`npm run eval:redteam`, promptfoo, `scripts/eval/redteam/`) runs attacks through the live agent; add a case
  for every new attack, never edit one to pass. Threat model: `docs/AGENTIC_THREAT_MODEL.md` (OWASP ASI01–ASI10).
- Crop doctor photo models (`/farmer/doctor`): the tomato leaf model (`public/models/doctor/tomato_doctor.onnx`) runs on
  the phone through `src/ai/tomatoDoctor.js` when tomato is chosen; `engine/doctorModel.js` names a class only at `CUT`
  and `fieldRecord()` states its measured field record beside the answer. The 73 sets in
  `src/data/models/colab/crop_disease_results*.json` were scored, not shipped (no weights kept): `engine/photoCoverage.js`
  lists them as measured and no page may present them as running. Chakra's "On-device AI" toggle (farmer) loads a
  WebLLM model and answers plain questions through `engine/chakraNeural.js`; the brain keeps every action and yes/no turn.
  The other crops' phone models (rice, wheat, lentil, mustard, potato, maize, eggplant, chili, mango, banana, pest, and
  the crop check `gate`) run through `src/ai/phoneDoctor.js` (photo quality, then crop check, then the crop's model),
  shared by the Crop Doctor page and Chakra. `cropModels.classGate` names a disease on its own only when it passed 95% on
  held-back photos AND the model's sure answers reached 95% on every independent field set; a model whose pooled field
  sure answers are right under half the time (`UNFIT_BELOW`) shows no guesses at all. Held-back scores do not transfer
  (mango 100% held back, 71% on another farm's photos): never relax this to the held-back score. Chakra gets the result as
  `crop_doctor_last.visual` (`engine/visualEvidence.js`); replyCheck `V1_`/`V2_` stop it sounding surer than that record
  or naming a spray without a confirmed diagnosis. Models change only through `node scripts/ml/promote_doctor.mjs <run>
  --apply` (Kaggle/Colab output; rules in its header: a small loss on photos from the training sources is accepted only when `--web` shows it better in both halves of the web photos), which writes `src/data/models/doctor_registry.json`; a model file
  that changes any other way fails `src/engine/doctorRegistry.test.js`.
  The answer card (`engine/diseaseCard.js`) gives name, cause (organism type only, from the TNAU page's own words), weather
  and DAE BAMIS control; it never shows a TNAU spray, dose or variety, and a class with no sourced cause or DAE text sets
  `officerNeeded`. `engine/doctorRouting.js` sends every answer below 95% (likely/possible/unknown) to the officer, by tap or,
  only after the farmer's consent (`doctorAutoOfficer`), by itself; one request per photo. Kaggle round 3 runs unattended
  through `notebooks/kaggle/queue.py` (launchd + `.github/workflows/doctor-queue.yml`); it only collects and dry-runs promotion.
  It also trains the 26 `NEW_CROPS`, with one larger second run for a weak crop (`choice.json`, picked on validation photos only).
  They run in batches (`batch_runner.py`): one long Kaggle session trains many crops, a worker per GPU, so the next crop starts
  with the laptop off and no key on GitHub. The app carries them as ONE network (`train_many`, job `r3many`, `many_doctor.onnx`):
  each crop has its own results file with `shared: { file, at }` and is read at its own places only. Do not ship the 26
  single models (34 MB each). Names are in `engine/newCropNames.js`; test for a healthy class with `isHealthyClass`.
  "Which one looks like yours?" (`engine/doctorCompare.js`, `components/doctor/CompareCard.jsx`): an unsure answer shows up to four
  problems with a credited example photo and signs (`data/knowledge/disease_signs.js`: each sign quotes its TNAU page, a test checks it;
  never write a sign from memory). The farmer's tap is an observation, never a diagnosis: no spray text, and it goes to the officer.
  Giving those signs to the online second look did not help (24 Dec 2026, 79 tune photos: 67 right without, 66 with), nor did a third vote: do not add them without a new measurement.
  Measure with `node scripts/eval/doctor_web_score.mjs --fast --compare` after a model changes and update the sentence on the card.
  The web photos in `scripts/eval/doctor_web_photos.json` are a test: never train on them.
  The 15 sample photos on the page (`data/crop_samples.js`, `public/samples/`, `node scripts/photos/crop_samples.mjs`) are real, credited field photos no
  phone model learned from, picked by eye before any model ran: keep the ones the models get wrong, and never train on them.
  What to do (`engine/cropSolution.js` over `data/knowledge/disease_remedies.js`): farming steps in our own words, each checked against
  the page of that problem in Krishoker Janala or BARI's handbook (`node scripts/fetch/krishoker_janala.mjs --check`,
  `node scripts/fetch/bari_handbook.mjs`). Never add a step, cause or video from memory, and never a spray, product, dose or variety.
  The card, Chakra (`crop_solution` for a problem the person names, `crop_doctor_last.solution`/`safe_steps` for a photo, and offline)
  and the MCP tool `get_crop_solution` all read this one file: change it there, not in a prompt.
  The second look (`api/_secondlook.js` at `/api/secondlook`, rules in `engine/secondLook.js`, run by `components/doctor/PhoneCropModel.jsx`): with the
  farmer's tick the photo also goes to a cloud AI that is not told what the phone model said; it names the crop (one of 37) and picks one listed
  problem. Gemma looks at the same time and is used only when Gemini fails or is slow, as a vote that can agree but never name a problem alone. It is a vote: `combine()` says what may be shown with its measured `RECORD`, it never confirms, never shows a spray, and
  the case still goes to the officer. Re-measure with `scripts/eval/second_look_eval.mjs` after changing the prompt or model, and
  update `RECORD`. `scripts/eval/crop_photos.json` (iNaturalist) is a test of crop recognition: never train on it.
  The crop check (`gate`, 37 crops since 23 Dec 2026) is compared with a candidate on both photo tests by `node scripts/eval/gate_compare.mjs <folder>` (`PHOTO_CACHE` names the photo cache in a worktree).
  The phone models' runtime is served from `public/vendor/ort/` through `src/ai/ort.js`: the live site's security policy blocks
  scripts from a CDN, which the dev server does not show, so check a model change on the built app (`PORT=8080 node deploy/server.mjs`).
  The ladder (`engine/cropLadder.js`, its record in `LadderCard.jsx`) says sick or not, then the sort of problem, from summed probabilities, each with
  its measured `RECORD`; re-measure with `doctor_web_score.mjs --fast --ladder` after a model changes. It never names a disease.
  The crop is read from the photo by itself (26 Dec 2026, the owner's wish: nobody is asked first): `components/doctor/CropFinder.jsx` asks the phone's crop check and
  `/api/secondlook` with `find: true` (Gemini and Gemma together) at once, `engine/cropFinder.js` (tested) joins them; an uncertain crop is a `guess` that goes on by itself with the
  other names one tap away, and one opinion on a guessed crop never names a problem. Measure with `scripts/eval/find_crop_eval.mjs`.
  Ten problems or more a crop (malabar and hogplum have fewer: no reliable source): `data/knowledge/crop_problems.json` is written by `scripts/build/crop_problems.mjs` from the government picture guide and the sources in
  `crop_problem_extra.mjs`; names in `crop_problem_names.mjs`, read through `engine/problems.js`. The phone models do not know these; only the online look can pick them. Measure with `scripts/eval/guide_photos_eval.mjs`
  (guide photos stay in `.cache/`: no licence is stated, so never commit, show or train on them; choose a prompt on `tune`, judge on `held`). Held, 26 Dec 2026: first name 139 of 247, in the list 195,
  sure answers 87 of 122: far from 95%, so nothing online confirms a name. Ask Google one photo at a time (`AT_ONCE=1`): three at once are refused.
  Before a problem has a name, no step that cannot be undone is shown (`NEEDS_NAME` in `cropSolution.js`), and a guessed crop never gets the ✓.
  Advice is given both ways (the owner's correction, 25 Dec 2026): steps without a medicine, then the active ingredients the guide's own page names (`data/knowledge/medicines.js`: never a brand, a dose, or one in `NEVER`), always
  with `MEDICINE_RULES`, then the next crop. `R13_UNLISTED_MEDICINE` stops Chakra naming any other. This replaces "no spray" for the card, the farmer's own match and named problems; the Telegram photo answer still names none.
- The learning loop (`scripts/learn/`, `npm run learn:status`; launchd `com.agros.learn` on the owner's Mac, every 30 min, installed by `scripts/learn/install.sh`): one job
  a turn (new openly licensed disease photos, a phone model measured on the web photos, Chakra's knowledge base rebuilt and its search tested, Chakra's daily exam, the live site), follows
  Kaggle runs and starts one for the weakest crop once it has 60 new photos and GPU hours. Rules in `plan.js` (tested): research-grade records only, at most 5 photos a person per crop, never a test photographer's photo, never a sample photo. It works in its own
  worktree `.cache/learn/live`, and commits a photo model by itself only through `mayApply()` (promotion gate, better on both halves of the web photos, all tests, build). Do not loosen that.
- Harvested parts (`tomatofruit`, `potatotuber` in `engine/cropModels.js` `HARVEST`): models of the fruit or tuber, not the leaf; offered only once their results file exists. "Ask Agros AI" on the
  Crop Doctor is ONE control (the owner merged it with the cloud one): its tick `doctorAsk` runs Agros's own phone model and the online second look at the same time, for every photo; `doctorPhoneOnly` keeps the photo on the
  phone. The line under it must say the photo goes to Google's AI. `engine/doctorAnswer.js` (tested) joins both into one answer and `AnswerCard.jsx` draws it: crop, problem and how sure, why, what to do (never empty; steps
  from `cropSolution.js`, then `knowledge/tnau_steps.js`), officer and 16123. The colour check (`ColourCheck.jsx`) stands under it (asked for by the owner: do not remove it). A compare option with no example photo is a line, never an empty box; example photos come from `scripts/photos/doctor_examples.mjs`, picked by eye.
- Government support (`/farmer/support`): the programmes are hand-entered records in
  `src/data/support/` (each with its source URL and the `CHECKED` date; re-check them, never guess a figure), matched
  to the farmer's land, crops, water and place by `src/engine/support.js`. A pilot, announced or ended programme is never
  shown as a plain yes. The question box's score on `src/data/support/ask_eval.js` is a floor in the tests: add a
  question it fails rather than tuning keywords to that list.
- Call notes (`/officer/calls`, adapted from the Recordio app): the officer logs the farmer's consent first (no
  recording without it, `canRecord`), records or loads up to 5 minutes of audio, `api/transcribe.js` returns a transcript
  and note (inline audio only, never a URL), and `src/engine/callnote.js` keeps an amount only when its quoted words are
  in the transcript (`CN1_`–`CN3_` rules), then seals the record with SHA-256 (`verifyCallNote`). The audio is never
  stored, only its hash; a sealed note's `requestId` sits outside the seal. Keep checks in the engine, with a test.
- Field boundaries (`src/engine/landgeom.js`, pure and tested; UI in `components/fields/FieldBoundary.jsx` and
  `components/map/FieldShape.jsx`): a field is drawn by its boundary (GeoJSON `[lon, lat]`, any number of corners,
  holes, multi-part); never draw a field as a square or other shape made from its size (`plotSquare` is only the
  satellite's sampling window). The demo's sample fields carry a `sample` outline (`src/data/fields/sample_shapes.json`,
  `npm run data:field-shapes`): a real field's edge seen in the photo near the pin, labelled "নমুনা সীমানা (ডেমো)",
  never called measured; `measuredBoundaryOf()` skips it, so the satellite reading stays on the pin's window. Area and
  lengths are geodesic on WGS84; every boundary keeps its `source` (`survey`, `gps`, `file`, `drawn`) and is "verified"
  only when surveyed and checked by the office.
  `engine/fielddetect.js` finds a field's edge in the Esri photo from a point the person taps ("tap your field" in the
  trace mode); the result is a suggestion they check and adjust, kept as `drawn` with `aid: 'photo-edge'`. Unattended
  from a pin it picks a wrong patch about half the time, so the sample outlines were checked by eye and the bad ones
  hand-traced (`scripts/build/sample_field_traces.json`). A PostGIS schema for storing boundaries exists at
  `db/postgis/parcels.sql`, but the app does not write to it yet.
- Sample fields and their story (24 Dec 2026): each pin in `parcels.json` is the middle of a real field traced by hand on the Esri photo (`sample_field_traces.json`), chosen where
  Sentinel-2 shows a crop; `area_dec` is the outline's own area. After moving one: `npm run data:field-shapes`, `data:fields`, `data:field-around`, the main field's hero in `data/demo.js`,
  soil, terrain, MODIS and Landsat, `train:chakra`. The satellite reads inside the outline while the pin is in it (`satelliteAreaOf`, the same rule as `area_of()` in Python). The card opens with
  `engine/fieldStory.js` (tested; UI `FieldStory.jsx`): what stands there and how much first, percentages last and folded. Today's ground beats any pattern: bare ground is "empty", never a crop.
  It never names a disease. The newest pass loads by itself (on opening, hourly, on coming back); Sentinel-2 comes about every 5 days, so never call it real time.
- No stand-in values on a page (24 Dec 2026): the band panel once drew one fixed curve for every field, and the haor, salinity and groundwater cards ran on typed-in numbers under satellite and gauge tags.
  Now `MultiSpectralInspector.jsx` fetches the field's own bands, `HaorFloodCard.jsx` reads `haorWatch` (upstream rain and GloFAS, no gauge, no radar), salinity comes only from a soil test, and
  the groundwater card is gone. A card with no measurement says "not measured"; a practice figure sits in its own box marked Simulated. Sentinel-1 is real only in the saved Aman radar data; no page reads it live for a field, so never say one does.
- A farmer's own soil test (`soilTests` in the store, `engine/soiltest.js`, entered on My field) is laid over the
  SoilGrids soil, so `soil.tested` is set and pH / organic matter / N are measured; code that says "estimate, not a
  soil test" must check `soil.tested`. River flood (`engine/riverFlood.js`, in `hazards.js`): the live GloFAS forecast at each
  upazila's saved river cell (`data/water/glofas_cells.json`, `npm run fetch:glofas`; Open-Meteo rate-limits by the
  hour, so the daily run refetches only 120 days) against that cell's own history since 1997, never against danger
  levels in metres; tidal places are not checked. The spray check (`engine/spray.js`, `components/fields/SprayCheck.jsx`) reads
  the live forecast; its limits are in `docs/THRESHOLDS.md`.
- GPS and solar storms (26 Dec 2026): `/api/gps` (`api/_gps.js`, rules `engine/gpsWeather.js`, tested) reads NASA DONKI's storm list with the server's `NASA_API_KEY`, and NOAA's Kp when NASA is down; `GpsToday.jsx` shows it while a boundary is walked.
  No answer shows nothing, never "GPS is fine". The owner adds service keys with `npm run add:keys` (nothing shown).
- Fields map (`components/fields/FieldsMap.jsx`, My field and the officer's Farmers page): the NDVI and moisture layers
  colour each field by its own latest Sentinel-2 pass (`seriesNow`), grey when there is none; the strip over the map is
  the live forecast (high/low, rain in 3 days, ET0; no humidity or wind, the forecast has none). The four cards under it
  (`FieldStatusCards.jsx`) come from `engine/fieldCards.js` (tested): crop and stage from `readField`, NDVI against the
  typical curve and last year, the BARC FRG-2024 guide dose for the crop in the field or the next one (a guide value,
  never a soil test), and the next jobs from the forecast and the satellite, each with its source tag. Never put a
  fixed example number back on these cards.
- The two-week field plan on Today (`components/fields/ClimateSmartPlan.jsx`) reads the 16-day Open-Meteo forecast:
  `engine/irrigationPlan.js` picks watering days by stochastic dynamic programming on the FAO-56 balance
  (`fieldWater().horizon`) and checks rain before a urea top-dress; `engine/heatWatch.js` lays the crop heat rules over
  the forecast. Their weights and assumptions are in `docs/THRESHOLDS.md`; tests in
  `src/engine/climateSmart.test.js`.
- Evidence (redesign step 6): numbers in `docs/EVIDENCE.md` between `<!-- evidence:start -->` and `end` are written by
  `npm run evidence` (`-- --live` for the live agent, `-- --tests` for the test count); never edit them by hand, and a
  claim in `docs/SUBMISSION.md` or the video script that is not there must say it is not reproduced by a script.
- Officer triage (redesign step 5, `/officer/triage`, `engine/triage.js`): every planned farm through `fieldHazards`
  with its union's forecast; a farm with no plan is "not checked", never safe. SMS drafts are checked by `smsInfo`
  (Bangla is Unicode: 70/67 characters a part, not 160) and saved only on the officer's tap. The public home's live
  strip (`components/home/LiveStrip.jsx`, `engine/demoPlaces.js`) has an "April heat" switch: anything it changes must
  carry the Simulated mark.
- The day matters: `decide()` never recommends a crop whose sowing days have passed while the current one can still go in, and keeps a confirmed plan's row (`planted`). Both farmer homes take their season line, water
  light, weak-match sentence and forecast days from `engine/seasonNow.js` (tested); `weather.days` starts 92 days back, so always count from `weather.today`. The guided tours open only from the compass button.
- `/docs` (`engine/liveDocs.js`): each pitch line names its source or says it is a plan, and matches `docs/BUSINESS_MODEL.md`; raise `DOCS_STORAGE_KEY` when the text changes.
- Farmer home (redesign step 4): risk lights and the two most urgent action cards (`components/farmer/RiskLights.jsx`,
  `ActionCards.jsx`) come from `engine/farmerHome.js` over the store's `hazards` and `plan`; each card keeps calculated
  numbers, cited passages and AI wording apart. "I did this" goes to `actionLog` (farmer-reported) and every hazard
  shown to `hazardLog` (the app's own log), both read by `/farmer/impact`. Live weather and river forecasts are kept by
  `engine/savedCopy.js` for offline use; anything from that copy carries `saved`, and the layout shows "Saved copy
  from …". `public/sw.js` must look up with `ignoreVary` (servers send `Vary: Origin`).
- Farmer's update (`/farmer/update`, `engine/farmerUpdate.js`, plan and the unbuilt ideas in `docs/FARMER_UPDATE.md`): the
  farmer's own four-tap report, read with the forecast and the 25-season record through fixed `FU_*` rules. Keep it
  farmer-reported (never a measurement or diagnosis), never give a dose, never let a stale forecast warn on its own,
  and keep the office view (`regionalSummary`) suppressed below `MIN_CELL` farms with no names or notes.
- Field in 3D (`/farmer/field3d`, also in the season plan's Field and Next crop steps; idea from SeedWise, Apache-2.0,
  rebuilt, no SeedWise code): `engine/field3d.js` (pure, tested) turns the field's own boundary into metres, lays out
  plants for a spacing, and builds the year from the decision, the rotation and the radar Aman day; three.js in
  `components/field3d/fieldScene.js`. Never draw it without a boundary; keep the "depth drawn ×N" and thinned-plants
  notes; rain shown is the month's NASA POWER normal, never a forecast; only rice spacing is cited; the sun is the real one for
  the field's place, day and clock hour (`sunPosition`, NOAA equations, tested against Dhaka's solstices), never a
  weather reading.
- Land applications (SmartLand; `/farmer/land`, `/officer/land`, create-account on `/login`): rules, request ids, the
  verifier (`V1_`–`V10_`, each with evidence; checks needing cadastral records or documents are "not available" and
  left out of the score) and the chained audit log in `src/engine/landApplication.js` (pure, tested); state in
  `src/land/landStore.js` (browser demo, or live through `api/land.js` once Auth0, Postgres and Upstash are set; see
  `docs/PRODUCTION.md`, schema `db/postgres/land.sql`). No status may imply ownership ("confirmed" = farming details);
  officers are added in `land_officers`, never self-registered; identity comes only from the verified token.
  The server reads a sent boundary once, with `readBoundary` (`api/land.js`), and only that clean copy is checked, compared and stored; a farmer gets `farmerView` (no clash, no verdict, no log checksum), never the raw document.
  The four boundaries (চৌহদ্দি, `fieldSides` / `addWitness`, UI in `components/land/Chauhaddi.jsx`): sides come from the
  drawn boundary, the farmer names what is on each, and a neighbour's agree/dispute is evidence about the shared bund
  only (V11_NEIGHBOURS), never ownership; a dispute suggests a field visit, not a clash. Since 24 Dec 2026 an Agros account is enough:
  a signed-in farmer or officer works on the server (`api/land.js` reads the account's cookie, Auth0 stays as the second way), anyone else sees the samples
  on their device (`setLandPerson`). The land agent (`withAgentCheck` in `engine/landCase.js`, fixed rules, not AI) checks every application as it is sent,
  answered or witnessed and writes `agent_check` into the chained log; it never changes a status, and one failed check is never "consistent". `V12_ACCOUNT` compares
  the claim with the plot on the farmer's account. Place data: `api/_landPlaces.js` (server), `land/landCtx.js` (browser). The support list
  (`components/land/LandBenefits.jsx`) is a possibility from `data/support/bd_support.js`, never a promise. Sample applicants in
  `land/landStore.js` are invented people on the labelled sample outlines; bump `SAMPLE_VER` when you change them.
- National exchange (`/officer/exchange`) and the sample officer register (`pages/officer/MinistryAdmin.jsx`, shown at `/admin/appoint` without an admin sign-in): every upazila (495 + 12 city
  corporations, `src/data/region/upazilas_bd.json`, `npm run data:upazilas`) on the OSM main-road graph
  (`roads_bd.json`, `npm run data:roads`; Overpass bans this machine, use the HOT raw-data API in overlapping tiles).
  Ledger, routing, cited truck rate/speed, shelf checks and the national min-cost max-flow plan (`planMatches`) are in
  `src/engine/exchange.js`; the 2-year comparison and the page's replay come from `npm run sim:exchange`
  (`exchangeSim.js`, results SIMULATED, never field evidence). Officers are appointed or verified by an admin in
  `src/engine/officerRegistry.js` (one-time code, SHA-256 chained log), never self-registered; admins and officers
  there are samples. Islands needing a ferry get no truck route (`MAX_ACCESS_KM`).
- Hats, bazars and district prices (`/officer/bazar`, officer layout only, "Bazar trade" in the menu; `engine/hatBazar.js`, tested):
  market names come only from the government portals (`npm run fetch:hats`, `hat_bazars.json`), each with its source URL,
  and sit in a union only when the source names it. Prices are the district DAM office's daily ticker
  (`npm run fetch:dam-prices`), shown as the district's, never one hat's, with their date and age. Never add a market or
  price from memory or a non-official listing: an officer adds one on the page (OWN, kept on that device). Several
  gov.bd servers omit their intermediate certificate; the scripts fetch it (AIA) rather than turn TLS checks off.
- Signed advice receipts (idea from KrishiLoop, Apache-2.0, rebuilt, no KrishiLoop code): every officer message is
  signed before it is sent (W3C VC 2.0, `eddsa-jcs-2022`, Bitstring Status List for recall; `src/engine/receipts.js`,
  tested against the spec's test vector). In the demo the key is made per browser (`src/receipts/demoIssuer.js`) and
  the office name carries "(demo)"; never present it as an office's real key. The verdict is only authentic /
  recalled / invalid, never "correct". Officers recall at `/officer/receipts`; anyone checks at `/verify`. Ed25519 is
  kept (the cryptosuite requires it) though it is not post-quantum. Nearest DAE upazila office:
  `engine/agriOffices.js` over `npm run fetch:offices` (`agri_offices.json`), shown on `/farmer/help`.
- 3D maps (`src/components/exchange3d/`): `ground.js` (satellite sources, no three.js), `stage.js` (shared light, trucks, trees), `town.js` (houses on
  OSM outlines; the `plots` layer must stay, without it MapLibre drops the building data), `scene.js` (`/officer/exchange`), `tripScene.js` (one truck).
  Roads, names, outlines and land are real; walls, roofs, trees and the road surface are drawn, and the page says so. Never draw a road where the map has
  none: `spans` kind 3 is a dashed line. `components/admin/RealDistrictMap.jsx` tints districts over the same ground; `DistrictMap.jsx` is its fallback.
- Live trip between two phones (`components/truck/RealTrip.jsx`, `supply/useLiveTrip.js`, `api/_track.js` at `/api/track`, rules `engine/liveTrip.js`): only the two
  people of an accepted truck request, positions deleted on stop, at the end and after 24 h. It needs accounts on a server and the two `agros_trip*` tables.
  Sample drivers stay a simulation marked DEMO (`LiveTrack.jsx`); both draw through `TripView`. Names ahead on the road: `engine/onTheWay.js`, never typed in.
- Harvest page extras (ideas from AgriPulse AI, rebuilt, no AgriPulse code): "Will cut paddy dry this week?"
  (`engine/grainDrying.js`, `components/fields/GrainDryCheck.jsx`) reads the live hourly forecast against the rough rice
  EMC table copied from University of Arkansas FSA-1074 (`src/data/harvest/rice_emc.js`; US long-grain, so `MODEL`, an
  estimate); and the safe-harvest passport (`engine/safeHarvest.js`, `SafeHarvestPassport.jsx`): spray date + the PHI
  the farmer copies from the label, SHA-256 sealed, QR. The app never supplies a PHI and never calls it a residue test.
- Companion crops (সাথী ফসল, season planner step 6, `pages/farmer/steps/StepCompanion.jsx`): tested pairs in
  `src/data/support/intercrops.js` (each a field trial that was opened and read, with its URL and `CHECKED` date; numbers,
  days and doses copied from the paper, day counts worked from dates marked `fromDates`), picked and scaled by
  `engine/companion.js` (tested). Pairs that lost money stay listed as `avoid`; an unclear dose stays `asWritten`, never
  converted. Never add a pair, number or dose from memory. The planner now has 8 steps (tour and Dashboard follow).
- Krishi Chatal (`/farmer/community`, `pages/farmer/KrishiChatal.jsx`, `components/chatal/`; rules `engine/chatal.js`, tested): the posts in `data/chatal_posts.js` are invented samples, so no price, dose,
  phone number or "verified by an officer" in them (a test checks), and a crop problem shows the app's own sourced steps through `solutionFor`. Photos are real Commons ones (`npm run photos:chatal`, credited on `/credits`)
  of the subject, labelled illustrative: never put a recognisable real face beside a sample name (drawn faces come from `FarmerAvatar look`). What a person writes, records or likes stays on their device;
  there is no shared server board for it, so never say others can read it.
- Fertiliser on Krishi Dokan (25 Dec 2026): farmer side `/farmer/shop?cat=fertiliser` (`components/shop/FertiliserAisle.jsx`), seller side `/seller/fertiliser` (`FertiliserDesk.jsx`), cash memo
  `CashMemo.jsx`, rules `engine/fertiliser.js` (tested). Nobody can list or order urea, TSP, DAP or MoP above the government price; a sale needs the buyer's address and mobile for the memo. The amount is BARC's guide, never a soil test.
  The price has one home, `src/data/market/fert_prices.json`, written by `npm run fetch:fert-prices` from the ministry's and BADC's own pages (`engine/fertPriceWatch.js`, tested). Never type a price elsewhere or let an AI
  model supply one: a doubtful figure keeps the old price and is listed under `review`. `refresh-data.yml` reads prices twice a day (03:30 and 15:30 in Dhaka; by hand `bash scripts/refresh-data.sh prices`), so tests compare with the file, never with 27.
  Orders and shops are still kept in one browser only: there is no server route.
- Machine hire (`/farmer/machines`, `engine/machineHire.js`, data `src/data/support/machine_hire.js`) and straw value
  (`engine/strawValue.js`, `components/fields/StrawValue.jsx` on Harvest): cited study costs scaled to the field, never
  today's price; Agros has no machine-owner register, so a booking is the farmer's own record (OWN) and the page points
  to the upazila agriculture office. Do not invent owners or rates.
- Farmer menu (`useFarmerNav` in `layouts/FarmerLayout.jsx`): the full menu runs in season order (`stage`: daily, before
  sowing, while it grows, harvest and sell, help and more; `NAV_STAGES` draws the dividers and groups the More sheet).
  Put a new page in its stage. The bottom bar and dock pick pages by path (`pick(...)`), never by position.
- Team & field proof (`/team`, "Team & proof" in the public nav; `pages/public/TeamProof.jsx`, data `src/data/team.js`,
  photos `public/team/*.webp` from the team's proof file): the team first, then officers, faculty, farmers and cold
  store/truck owners, each revealed from a blur. Only people in a record (photo caption, letter, office stamp); empty
  `open` slots stay empty, never filled with invented names. The meeting letter is described, never shown: no phone
  number, email or signature on the page (`src/data/team.test.js` checks).
- Crop pictures: `data/cropPhotos.js` + `components/CropPicture.jsx` (bundled Commons photos from
  `npm run photos:crops`) for crop pickers and market cards; `CropPhoto.jsx` stays the live
  "crop growing in the field" photo and uses the bundled one while loading. Never show a crop as a person, a landscape
  of something else or an emoji when a photo exists. Pictures carry no names (clean images, 14 Dec 2026): a photo's
  author and licence go in its tooltip and on `/credits` (`pages/public/Credits.jsx`, linked from the home footer), and
  a new credited photo must appear there. The home gallery's paddy photo is `goldenPaddy` (`npm run photos:paddy`, no people).
- Visit planner (officer triage, `engine/visitQubo.js`, `components/officer/VisitPlanner.jsx`): the week's K visits as
  a QUBO solved on the phone by simulated annealing, tested against the exact answer; the QUBO can be downloaded.
  Never say it runs on quantum hardware. Nanotechnology is not in the app: add it only with cited sources.
- Harvest records (no page of their own; used by the Chakra agent and the crop doctor): FAOSTAT national yields per crop (`npm run data:harvest`), each year judged good
  or bad against the crop's own trend, and six models scored leaving one year out (`npm run train:harvest`). Show the
  scores as measured (they are modest: national yields swing on more than weather); `engine/harvestRecords.js` `harvestBrief`
  feeds the Chakra knowledge base and the crop doctor's prompt. `src/data/harvest/harvest_dataset.csv` is SYNTHETIC
  starter rows, never used for a score.
- Training data size (`docs/TRAINING_DATA.md`, `docs/evidence/training_data.json`, `npm run data:training-size`): the
  78 public datasets the Kaggle/Colab jobs download, about 216 GB as saved on 15 Dec 2026 in
  `docs/evidence/training-data-sizes.tsv` (sum of each Hugging Face set's `main` files). Quote the figure only from
  there, with its date; `--live` adds today's size beside it and never overwrites the saved one. Never present size as
  accuracy. AI judges' entry points: `public/llms.txt`, `public/llms-full.txt` (`npm run data:llms`),
  `public/judges.html` and `public/.well-known/agent-card.json`; keep them in step with the README.
- Colab training (`notebooks/agros_colab_training.ipynb`): harvest models (10 ML + 1D-CNN/GRU, leave one year out, with a
  crop-only floor and a shuffled-label check), a tomato image model for the crop doctor (trained on PlantVillage, scored
  on PlantDoc field photos) and BM25 against multilingual embeddings on `scripts/build/chakra_retrieval_eval.json`.
  `npm run colab:data` writes its inputs to `notebooks/data/`; rerun it after retraining. Its results go to
  `src/data/models/colab/` as measured; the retrieval floor is tested in `src/engine/chakraRetrieval.test.js`.
- Chakra's voice and turns (`docs/VOICE.md`): one Bangla woman (`BN_VOICE`, a prebuilt voice, so she is the same on every key; designed voices differ by key) and one British woman (`EN_VOICE`), streamed; never fall back to
  an Indian Bangla or robotic voice, and never clone a real person's. In `useChakra.js` only the newest `turn` may set the
  phase, `quiet()` (mute, minimise, close, another chat) never cancels a question, only `stopAll()` does, and every question
  ends in an answer or a message with a one-tap retry. Deep thinking runs only when the person turns it on.
- What Chakra knows of a farmer's fields, and what it does for them (25 Dec 2026): `engine/myFields.js` finds the field a question is about and
  `components/chakra/fieldBook.js` gives every field's reading (`my_fields`, `asked_field` in `api/agent.js`); a wrong name is said, never guessed. `engine/smallTalk.js` answers
  ordinary talk. An officer's Chakra also gets the farmer a question names, farms at risk, the week's forecast, district prices and markets
  (`engine/officeBook.js`, `components/chakra/officeSource.js`; never a phone number). Name a request's problem only with `symptomOf(r)` (`data/demo.js`): a photo report's disease id is not in
  `SYMPTOMS`, and one such request took the whole officer portal down. What a farmer wrote is cleaned on the server by `safeRequests()`; `R12_UNPLANNED_VISIT` stops "I will go to his field". The chat shows "Agros AI" for every model; the Traces tab keeps the real model names. A chat photo gets the Crop Doctor's own joint answer (`ai/askDoctor.js` → `engine/photoReply.js`), shared with the page. The chat never waits for a model download (34 MB each): `engine/firstUseful.js` gives the first useful opinion and
  the card is put right in place when the other comes (`late`). Before the phone's crop check is in, an online look on an unnamed crop only hints (`earlyVote`): asked with the field's crop, it called a tomato leaf rice. "Tell the officer …" is `officerMessage` / `messageTask` in
  `engine/chakra.js`. `engine/watchman.js` opens a case for a problem, waits for "done", and tells the office when time is up: by the Telegram bot only for a farmer who agreed
  (`officeOk`, `phoneOnly`), in the app by itself only in agent mode. The floating button is the plain green glass ball: no logo on it (owner's wish).
- Chakra's long memory (25 Dec 2026): `engine/fieldHistory.js` (tested) gives `field_history` for the field a question is about: winter greenness since 2001, 25 years of weather, BARC fertiliser with each split's days, and the next crops; the officer's
  `upazila_book` (`engine/officeBook.js`) counts farmers, fields and reports once. Their `in_words` are ready sentences: change the wording there, not in the prompt. The crop of an earlier year was never recorded: never guess it from greenness. Rain is IMERG; hot days are compared
  only on the same side of 2017. A registered field's passage names its owner, so every `searchRAG` for a person passes `allow: mayRead(...)`: a farmer sees only their own, an officer only their upazila's, anyone else none.
  With no AI in reach, `officeSay()` and `fertiliserSay()` answer from the same data before the brain's nearest passage (that passage once gave potato advice for a farmer's name); an order always stays the brain's.
- Chakra's chats in the cloud (26 Dec 2026): rules `engine/chatCloud.js` (tested), server `api/_memory.js` at `/api/memory`, client `components/chakra/useChatCloud.js`, table `agros_chakra_chats` (AES-256-GCM, key from `AGROS_SESSION_SECRET`).
  Only a signed-in person's own chats, in a list of their own per account (a guest's chats join only by a tap); phone, NID and passwords hidden; words 123 days, then only the summary. The summary is AI (a sentence with a number never said is dropped) or, failing that, by rule.
  Context: `CHAKRA_LIMITS` 500K estimated tokens (the models read 1,048,576). A free Gemini key refuses more than about 100K at once, so `longChat()` sends the newest turns whole and the older ones in short; `GEMINI_PAID=1` sends all. `npm run check:keys` tests every key without printing one.
- `src/voice/brain.js` answers voice and SMS from the same engine numbers; `services/voice-agent/` is a separate
  project with its own guide. After editing `src/voice/{bn,lexicon,brain}.js`, run `npm run sync:voice`; the copies in
  `services/voice-agent/lib/agent/field/shared/` are generated, never edit them. `public/radar/` is the original Ropon
  Radar prototype (Apache-2.0); `src/radar/` is the in-app radar and onset logic.
- `src/components/`: shared UI (`ui.jsx`, `Motion.jsx`, `SectionNav.jsx` with `LazyMount`), charts in `charts/`, maps in
  `map/`, and the guided tours in `tour/` (demo, farmer, officer; the farmer tour's steps are `src/data/farmer_tour.js`).
  The farmer home has two modes (`s.farmerMode`), `pages/farmer/Dashboard.jsx` and
  `components/farmer/SimpleFarmerDashboard.jsx`; a change to the farmer home usually needs both.
  Every Leaflet map needs `<StopOnLeave />` (`map/StopOnLeave.jsx`, already inside `MapFrame`); without it, a
  zoom animation still running when the page changes throws `_leaflet_pos` / `getZoom` errors after the map is gone.
- The home page's films (`ClimateScene`, `OfficerLoopScene`, `LiveStrip`, played by `components/media/Film.jsx`) are Blender scenes, not footage: change
  `scripts/build/film/` (`world.py` shared world, `shots.py` the ten shots, `cow.py`, `people.json`) and run `npm run films:home` (hours; `-- --only NAME`, `-- --pack` only
  encodes). Frames wait in `.cache/film3d/frames/<shot>`: delete a shot's folder after changing it. Every motion is a function of the loop's time, so a loop has no jump; what
  crosses the picture must come in and leave outside it. What a hand holds is fitted by touch (`Hand` in `paddy_crew.py`), never placed by eye. Keep the "3D illustration" labels.
- The home page pauses CSS and SVG animation in sections far off screen (`components/useRestOffscreen.js`, `[data-rest]` in `index.css`): it ran some 270 at once without it.
- The harvest landscape above the home footer (`components/art/PaddyHorizon.jsx`, scene in `art/paddy/`): a canvas with one
  pixel to each screen pixel; a slow device redraws the crop less often, never at a lower resolution (that looked blurred).
  The people are rendered 3D (MakeHuman, CC0): change `scripts/build/paddy_crew.{json,py}` and run `npm run paddy:crew`
  (Blender with MPFB); never hand-edit `public/art/paddy/*.webp` or `art/paddy/crew.json`.
  A `2` or `3` after a name (`carrier2`) is another person at the same work, so nobody is seen twice; narrow strips skip them. The country itself (far bank, palms, boats,
  egrets, rice, the bund, clouds) is `scripts/build/paddy_land.py` over the home films' models and in the crew's light: `npm run paddy:land`, sizes and places in `land.json`.
  In the bank, 0 m stands under the sun; the river's reflection, wind and ripples are drawn on the canvas.
  Everyone's size comes from `metre(y)` in `scene.js` (one eye height for the whole picture): never give a person or boat a size of its own. The wind blows to the right, so the sailing boat goes right, and no boat is drawn without its people.
  Who has cut what by when is `art/paddy/harvest.js` (pure, tested): a hill goes at the frame the sickle takes it, so the cutters' `CUTS`, `FREE` and
  `step` in the Blender script reach the page through `crew.json`. The doyel (footer and the home page's typed line) is `scripts/build/doyel.py`.
- The Join page's paddy photo moves in the wind (`components/art/WindPaddy.jsx`): a WebGL2 shader over the real `goldenPaddy` photo, its field line,
  tall grass and depth written for that one photo. The still `<Photo>` stays underneath and is what reduced motion, no WebGL and phones get.
- `src/game/`: Harvest Horizon (ফসলের দিগন্ত; comments still say মাঠের মানুষ), the 3D farm game for the seven
  Bangladesh farmers, one per division (three.js in `game/three/`). Its simulation (`sim.js`) is pure and
  tested like the engine; keep rendering out of them. `three/stage.js` runs the loop through `renderer.setAnimationLoop`
  (WebXR needs it), so an exception in a frame stops the game rather than being skipped; AR/VR starts there, with rules
  in `three/xr.js` / `xrlogic.js`. People (`three/people.js`, `realPeople.js`; farmers and villagers) are built facing
  +z, so an opening for the face is centred at `phi = π/2` in a `SphereGeometry` and `theta = 0` in a
  `CylinderGeometry`. Rigged GLBs in `public/models/folk/` are generated from `scripts/build/people_specs.mjs` +
  `build_people.py`; do not hand-edit them. Hair over the forehead is combed back (never deleted: that tore the hairline) and `paint_scalp` paints the roots into the skin; rebuild with `node scripts/build/people_specs.mjs` + `blender -b -P scripts/build/build_people.py -- specs.json out [ids]`, then `npx @gltf-transform/cli optimize ... --compress meshopt --texture-compress webp --texture-size 1024` (about 2 min a person). In dev, `window.__fsGame` (`{ g, buy, answerQuiz, stage() }`) and
  `window.__fsDream` let a script or headless browser drive a running game. The children's game "Tara and the Dream
  Fields" (তারা আর স্বপ্নের মাঠ, `/kids`) is separate: its story and rules are `game/dream.js` (pure, tested), its 3D
  world `game/three/dreamScene.js`, with rigged CC0 people in `public/models/people/` (see the LICENSE there).

## Rules of this project

- Where things go: training scripts in `notebooks/local/`, built Kaggle jobs only in `notebooks/kaggle/jobs/` (map: `notebooks/README.md`), a new document in
  `docs/` with a line in `docs/README.md`. No loose files in the project root. `notebooks/agros_colab_training.ipynb` stays where it is: the judges' page links to it.

- Finding NASA data: search the catalogue first with `npm run find:nasa -- <words>` (data.nasa.gov, NASA's dataset
  index; it links to where each dataset is hosted). Then write a fetch script for that host under `scripts/fetch/`,
  add it to `scripts/refresh-data.sh` if its source keeps publishing, and record it in `docs/DATA_SOURCES.md`.
  Keys: `NASA_API_KEY` (api.nasa.gov) and `EARTHDATA_TOKEN` live in `.env.local` (git-ignored; `refresh-data.sh`
  loads it) and as GitHub repository secrets for the daily Action. Read them from `process.env` in scripts only; never
  put a key in a committed file, in `src/` or behind a `VITE_` prefix.
- Real vs sample is a product rule: climate, rain, radar, soil, prices and yields are real; farmers, requests and the
  register's owners are sample. Every number carries a `<Tags list={[...]} />` label saying what produced it (`SAT`,
  `STATION`, `MODEL`, `RECORD`, `RULE`, `AI`, `DEMO`); NASA POWER weather and SoilGrids soil are `MODEL` (real data,
  not field measurements). Keep them truthful; the dataset register is
  `src/engine/provenance.js`.
- Never invent evidence. `docs/USER_TESTING.md` (filled from the `/testkit` export) and `docs/REVIEW_LOG.md` record
  only real sessions and real reviewers; claims in `docs/SUBMISSION.md` and `docs/EVIDENCE.md` must trace to a file
  or script. When something needs people, credentials or an expert, build the tooling and say what is missing.
- The redesign of the public, farmer and officer pages toward Congress Day (26 Dec 2026) follows
  `docs/REDESIGN_PLAN.md` one step at a time; tick a step only when its check passes.
- Before changing behaviour, check `docs/THRESHOLDS.md` (crop thresholds), `docs/DATA_SOURCES.md` (update it when
  data changes), `docs/RADAR.md` (onset rule), `docs/VOICE.md` and `docs/MERGE.md`; for API or deployment work,
  `docs/SECURITY.md`.
- Dates in the engine are UTC-midnight timestamps in ms. Use the helpers in `src/engine/dates.js` (`ymd`, `parseISO`,
  `addDays`, `daysBetween`, `iso`), and `todayDhaka()` for today: local-time `Date` getters give the wrong day.
- Style: ES modules and JSX as the surrounding code; PascalCase component files, lowercase engine and script files;
  match indentation and quotes. Keep calculations in `src/engine/`, not in pages.
- Automation is PAUSED (30 Dec 2026, the owner's wish: the project is finished). The `schedule:` lines of `agros-bot.yml`, `refresh-data.yml` and `doctor-queue.yml` are commented out, and the launchd jobs
  on the owner's Mac (learning loop, Telegram bot, Kaggle queue, n8n) are off. Do not start them, commit or push unless the owner asks. `bash scripts/automation.sh status | pause | resume` is for the Mac;
  data can still be refreshed by hand (`bash scripts/refresh-data.sh`). Wherever this guide says a job "runs", read "ran until then".
- Papers for pilots are in `docs/pilot/`, papers of earlier events in `docs/events/`. The README's pictures come from the live site: `npm run photos:readme -- <names>`.
- Commits: short sentence-style subjects naming the user-visible change; call out generated data or config changes.
- Secrets live in `.env.local` (see `.env.example`), never in the repo.
- Several agents edit this repo at the same time. Before editing a file, check `git status` / `git diff` for another
  agent's unfinished work, and change only the lines you need; never write a whole file back from an older copy.
- Vercel Hobby deploys at most 12 Serverless Functions (every non-underscore `api/*.js`; `api/platform.test.js`
  checks it). A light endpoint goes in `api/_<name>.js`, behind `api/platform.js` (`ROUTES`) and a `vercel.json` rewrite.
- Accounts and FosolSetu (ফসলসেতু, the trade desks at `/desk/*`, profile at `/me`): sign-up `/join`, rules in
  `src/engine/accounts.js`, server `api/_accounts.js` (scrypt, HttpOnly session cookie, lockout, office approval, DB
  rate limit when Upstash is absent), desk records `api/_trade.js` + `src/engine/deskRecords.js` (owner-only, active
  accounts, per-role kinds). Schema `db/postgres/accounts.sql`. No invented people in real accounts: every desk starts
  empty and holds only the signed-in account's own records (the one-tap sample desk accounts were removed on request,
  14 Dec 2026; do not bring them back unless asked); numbers a person types wear the `OWN` tag. Without
  `DATABASE_URL` + `AGROS_SESSION_SECRET` the server fails closed and the browser keeps accounts and records locally.
  Sign-up offers six roles (`SIGNUP_ROLES`: farmer, buyer, seller, cold storage owner, truck driver, bank; co-op removed on
  request, 14 Dec 2026) and asks what a government form does: Bangla and English name, father's/husband's name, birth
  date (18+), gender, NID (required; a 17-digit NID must start with the birth year, a format check only), mobile,
  optional email (Gmail's own name rule), union, address, post code, and a future licence expiry for cold stores and
  drivers. Profile, `verified` and `memberCode` live in the `details` jsonb (no schema change). Phone/email count as
  verified only where the caller ran the one-time code (`otpCheck`; browser demo shows the code marked DEMO, no SMS
  gateway yet); the server records them unverified. Each account gets a member code from `engine/memberCode.js`
  (`CS-DHK26-DHM14-0007-MCS-Q`: role, district and upazila letters with their BBS codes, serial per role and upazila,
  name initials, check character), printed with a QR holding only the code and account id. The office queue gets `reviewAccount` (identity to compare with the papers, the NID's last 4 digits only, `signupChecks` ok/todo/bad); `/officer/accounts` approves only when every paper in `PAPERS_TO_SEE` is ticked and no check is bad, and `approvalNote` writes "Seen: …" into the chained log. The dev server imports
  `api/_accounts.js` with Node's `import()`, so restart `npm run dev` after changing it.
- Supply network: himagar, trucks, bank (14 Dec 2026). Cold store, truck driver and bank each have their own app at
  `/coldstore`, `/driver`, `/bank` (`layouts/SupplyLayout.jsx`, same glass header and liquid-pill nav as the farmer portal;
  no link between the three), one page per feature listed in `supply/features.js` (`/coldstore/stock-in|lots|farmers|loans`,
  `/driver/requests|trips|earnings`, `/bank/escrow|loans|ledger`) plus overview, papers, samples and `sample/:id` (pages in
  `pages/public/RolePortal.jsx`; desks take a `section` prop). An opened sample is kept per tab in sessionStorage
  (`agros:supply:view:<role>`). The Login role picker shows the selected role's samples below it (`components/supply/SupplySamples.jsx`).
  The rules are pure and tested: `engine/himagar.js` (stock by crop and by farmer, stale after 24 h, licence state,
  shortages), `engine/truckBooking.js` (fare from the cited rate in `exchange.js`, offers and counter-offers, escrow,
  delivery code), `engine/verification.js` (papers from `data/support/verification_docs.js`, each with its source and
  `CHECKED` date; "verified" means the office saw the paper, never that DAM or BRTA confirmed it) and `engine/bankLedger.js`
  (money by upazila, union, month and kind; loans on a hash-checked store receipt). State is browser-only in
  `supply/SupplyProvider.jsx`. Sample stores, drivers and branches (`data/support/sample_supply.js`) end in "(নমুনা)/(sample)"
  and wear DEMO. Sample drivers answer bookings by themselves (simulated, said on screen). The officer pages are
  `/officer/himagar` (with the paper review queue) and `/officer/finance`; the farmer page is `/farmer/truck`, and buyers get the
  "Book a truck" tab on `/buyer`. No server route yet: say so before claiming one.
  Live truck tracking and trip messages (`engine/truckTracking.js`, `engine/tripTalk.js`, both tested; UI in
  `components/truck/LiveTrack.jsx`, `ShareLocation.jsx`, `TripTalk.jsx`): the driver opts in to share GPS only while the
  trip is paid to on the road (`mayShare`), fixes snap to the road route and are rejected when bad (accuracy, age, jumps),
  the ETA blends the truck's own speed with the cited 19 km/h and shows a ±25% range. Sample drivers' positions are a
  seeded simulation marked DEMO. Messages never carry the delivery code (TT1), open only between the trip's customer and
  driver (TT4) until 24 h after it ends; sample drivers' auto-replies are marked. In the demo booking, fixes and messages travel through
  `supply/trackBus.js` (BroadcastChannel + localStorage), so they reach other tabs of the same browser only; between two phones see "Live trip". Thresholds in `docs/THRESHOLDS.md`.
- **Added Tooling & Endpoints (Dec 2026):**
  - `api/_health.js` at `/api/health` via `api/platform.js` (`api/health.test.js`): read-only capability/readiness check (`GET`/`HEAD`, `Cache-Control: no-store`, never leaks secrets), reports `schemaVersion: '2026-12-enterprise'`, `platformDomains: 21`, and boolean `security` hardening flags.
  - Enterprise DB hardening (`db/postgres/enterprise_hardening.sql`, verified by `node scripts/db/verify_schema.mjs`, applied via checksum-tracked `node scripts/db/migrate_neon.mjs [--dry-run]` which now includes `accounts.sql` + `enterprise_hardening.sql`): immutable `BEFORE UPDATE OR DELETE` triggers on `agros_audit_log` & `agros_ledger_entries`, advisory-locked `agros_append_audit()`, double-entry BDT escrow ledger, transactional `agros_outbox_events` queue with `dead_letter`, `agros_orders` OTP lockout (`otp_attempts`, `otp_locked_until`), `agros_schema_migrations`, retention cleanup function, and aligned `db/warehouse/agros_analytics.sql` views.
  - `api/_platform.js` adds transient Neon SQL retry/backoff, per-domain JWKS caching, `safeEqualHex`, `newEntityId`, `attachRequestId` (`X-Request-Id`), `HSTS`/`Permissions-Policy`, `recordLedgerEntry`, and `enqueueOutboxEvent`. `api/_market.js` uses `crypto.randomInt` OTP, timing-safe comparison, 5-miss OTP lockout, compensating stock rollback on order insert failure, self-order block, and single-review enforcement. `api/_users.js` & `api/_community.js` use composite keyset pagination. `api/_escrow.js` adds optional `X-Agros-Timestamp` replay protection and finalized-escrow guard. `api/_analytics.js` parallelizes its 7 SQL queries with `Promise.all`.
  - `api/_zapier.js` at `/api/zapier` via `api/platform.js` (`api/zapier.test.js`): Zapier Catch Hook bridge (`ZAPIER_WEBHOOK_URL`), strictly gated on `approvedByHuman === true` and `detectRedLines()`.
  - `api/doctor.js`, `api/agent.js`, `api/transcribe.js`: default to Gemini 4 (`gemini-4-hydrogen`, deep mode `gemini-4-neon`/`gemini-4-argon`, fallback `gemini-3.5-flash-lite`; Chakra then `gemini-3.1-flash-lite`, each with its own free allowance of 15 a minute per key: a key refused for the minute rests as long as Google says, `restFor`); `api/_rateLimit.js` enforces a 4s Upstash fetch timeout.
  - `scripts/bot/agros_bot.mjs` (`scripts/bot/agros_bot.test.js`, `.github/workflows/agros-bot.yml`): test-gated Agros Bot restricted to `api/*.js` / `api/*.test.js` (`npm test && npm run build` with automatic rollback on failure; runs with clean hermetic test env).
  - `scripts/bot/verify_or_keep.sh` (Agros Bot and Refresh data workflows): runs `npm test && npm run build` after a refresh; a refreshed file that fails (e.g. a rebuilt Chakra knowledge base one passage under the `semanticSearch` floor) gets its committed copy back and the rest is kept. Never lower a test floor to make a run pass. The game's season test seeds `Math.random` (it failed about 1 run in 20 unseeded); keep tests that use randomness seeded.
  - Agros Bot on Telegram (`docs/TELEGRAM_BOT.md`): report wording and rules in `src/engine/farmReport.js` (pure, tested; fixed Bangla text, no dose, no diagnosis), questions (typed or voice) answered by `api/agent.js` and filtered by `src/engine/botAnswer.js`, crop photos read by Agros's own models (`scripts/bot/own_model.mjs`), checked by `api/doctor.js` and the blind second look (`api/_secondlook.js`), voted on and worded by `src/engine/botMedia.js` (asks consent once; one name only when the cloud doctor and another agent agree and nobody leans elsewhere, else suspects; measured in `src/data/models/bot_held_eval.json`, whose photos must never be used to choose a rule (use `--tune`); never a spray; a photo is kept and retried while the AI is busy), runner `scripts/bot/telegram_bot.mjs`, local n8n workflows (`workflows/n8n/agros_{telegram_daily,events,watch}.json`: timetable, the app's approved events, site and GitHub watch; office wording in `src/engine/officeNotice.js`), installed by `scripts/bot/install_telegram.sh` (launchd). Phone numbers and chat ids stay in `.agros-bot/` (git-ignored); never commit them. A farmer joins only by sharing their own contact, and one copy runs at a time.
  - `tellOffice(kind, record)` (`src/engine/n8nBridge.js`) reports a person's tap (request, booking, trip, papers, loan, account) to the office through n8n; its `NOTICES` may carry kind, crop, weight, money and place, never a name, phone, paper number or code (tested). `N8N_EVENTS` is the one list of events.
  - Container (`docs/DEPLOYMENT.md`): `deploy/server.mjs` serves `dist/` and `api/` from `vercel.json`'s rules; `deploy/Dockerfile`, `deploy/k8s/`. A new model file or a module that calls a model must be added to `docs/governance/ai_register.json`, or `scripts/ml/ai_register.test.js` fails.
  - Crop doctor GPU notebooks: `notebooks/local_gpu/make_local.py` (6 round 3 jobs) and `--new` (26 crops with no phone model, `NEW_CROPS` in `run_doctor_crops.py`, one AgML set each); each notebook runs on Colab, Kaggle or an own GPU, tries 4 settings and picks on validation photos only (results JSON carries `validation`).
  - Android APK (`capacitor.config.json`, `android/`, `agros-android.apk`): wraps `dist/` via Capacitor (`base: './'`, `HashRouter`); Gradle builds require JDK 21 (`openjdk@21`) and Android SDK (`~/Library/Android/sdk`), plus `npx cap sync android` after `npm run build`.
  - Business and impact page (`/business`, `pages/public/Business.jsx`): cost of an AI answer from tokens the provider reported (`docs/evidence/ai_cost.json`, written by `npm run evidence -- --live` through `scripts/lib/usage_meter.mjs`) times the published prices in `src/engine/costToServe.js` (re-check them with their date, never from memory); KPIs, growth gates and what travels abroad in `src/data/impactKpis.js`. A KPI with no measurement stays `pilot`, with no value.
  - Fairness (`npm run eval:fairness`, `-- --photos` re-scores the phone models): the gap by language, crop and place in `docs/evidence/fairness.json`, copied into EVIDENCE.md by `npm run evidence`. Show the weak groups too.
  - SMS (`api/_sms.js`, `/api/sms`, `npm run sms:test -- 01...`): an Android phone running SMSGate or a BulkSMSBD account; only an active officer's session, `approvedByHuman`, red-line check, no number in a log, a file or the repo. While testing set `SMS_ALLOW_ONLY`. "accepted" is the gateway's word, never "delivered".
  - Google's free tier gives 20 `gemini-4-hydrogen` requests a day for each project; `poolCall` stops after three keys that are out for the day and the caller moves to its next model.
    Every `poolCall` without its own `keys` starts at another key (`turn`), so all keys share every agent's work: do not pass `keys: geminiKeys()`. Two keys of one project share one quota; keys go only in `.env.local` and, by the owner, `scripts/setup_live.sh`. Three 503s or timeouts mean the model is busy, not the keys: it rests 45 s and `firstModel` goes on. Free keys have no Google Search (`maySearch`).
  - Context: Gemini reads the whole chat and all app data; a model with a small window (Qwen 12,000 characters, the others 24,000) gets `packMessages` (`engine/chakraPack.js`, tested): question, newest turns, a digest of the older ones, then sections by worth in one language. A new `data` section needs a line in `ABOUT` there. Never cut the data by characters. `chat_memory.told` holds what the person said about themselves.
  - First load: keep Chakra's knowledge base out of the entry chunk (`JudgeSmsQrDemo` and `@sentry/react` load on demand); a static import of `voice/brain.js` or `chakraLLM.js` from the home page, a layout or the store brings 1.4 MB back.
- Accounts, second layer (24 Dec 2026):
  - `/join` is a step-by-step wizard, `/login` one picker for eight kinds with their samples below. What the account pages share is in `components/accounts/roleUi.jsx`.
    `engine/signupAgent.js` checks each sign-up on the server (NID, licence, vehicle or plot used twice, dates); it advises, the officer decides. Land details
    are optional, reviewed on their own (`op: 'land'`), and "seen" never means ownership.
  - One-time codes: `api/_otp.js` (SMS, Telegram bot, email; on a local server only, a code on the screen marked DEMO, which can never reset a password).
    `verified.phone` is true only for a code that went to that phone. Where codes are optional (Telegram only) `/join` lets a person confirm later, on `/me` (`op: 'verify_phone'`, `ConfirmPhone.jsx`). The owner puts the live settings on Vercel with `scripts/setup_live.sh`. SMS sending is shared through `api/_smsSend.js`.
  - Who is signed in: only `readLiveSession(req, secret, accountOf)` (with `accountReader(env)` where there is no store). It reads the row again, so a changed
    password or a suspension ends the session. Never trust the cookie's own role.
  - Requests between accounts: `api/_connect.js`, `engine/connect.js`; people are named by a random `public_id`, and phone numbers open only after both agree. An officer may write first (`notice`), only inside
    the own upazila; nobody else can look up a farmer. `accounts/InboxProvider.jsx` is the one inbox: `<InboxBell>` in every portal's header, the drawer, and `open({ kind, details })` to start a filled-in request (a sold crop leads to a truck through `nextAsk`).
    "News" is a request changed since that side last opened it; your own answer is never news to you.
  - A limit for a signed-in person passes `who: me.id` to `rateLimit`; without it the limit is per internet address, which a whole hall or phone cell in Bangladesh shares.
  - A signed-in farmer's own name is for the screen only (`accounts/useSignedInFarmer.js`); never send it to an AI model.
  - Their own field (`engine/ownField.js`, tested; `op: 'field'` in `api/_accounts.js`, `components/farmer/OwnField.jsx`): marked on My field with the pin, kept in the account's `details.field` under a random `OWN-…` id,
    and laid beside the sample farmers in the store (`s.own`; `farmers` and `parcels`, the officer's lists, never hold it). The union comes from the pin, never typed. Until it is marked, and for an account outside the seven
    upazilas with a climate record, the pages show a sample field and say so. It is the farmer's own word (`OWN`): never call it registered or checked. Up to ten fields and
    their boundaries are kept (`changeOwnField`, one rule for server and demo; a boundary's `checked` is always null, and the office queue never carries the place). Outside the seven, `HereForecast.jsx` gives the live forecast and
    spray hours for the account's own upazila headquarters, never crop advice.
  - `api/_anchor.js` seals the audit log's hashes into Bitcoin through OpenTimestamps, once a day. Say "waiting" until a block confirms it.
  - Officers and admins are appointed, never self-registered: an admin at `/admin/appoint` (`op: 'appoint'`), or the database owner with
    `scripts/db/appoint_officer.mjs` (the only way to make an admin). They set a password with "Forgot password", so SMS or Telegram must work first.
  - Local database: `DATABASE_URL` in `.env.local` ends in `/agros_local`; sample sign-ins (`dev_officer`) work only there or in memory. Never point it at the live database.
- Admin portal (`/admin`, `pages/admin/AdminPortal.jsx`, rules `engine/national.js`, tested): every upazila office with its officer (`agri_offices.json`), this monsoon and spring heat,
  yields then and later (`national_crops.json`, `npm run fetch:national`), and problems. One sample admin only. 507 places (495 upazilas + 12 city areas), 482 named officers: never
  write another number. NASA POWER's rain and heat step in 2017, so a year is compared only with 2017 on (`BASE_FROM`). GDHY's rice seasons are "main" and "second": do not call
  them Aman and Boro. "No officer named" is about the website, not a vacant post. Live counts (`?op=national`) carry no names and are for admins only.
