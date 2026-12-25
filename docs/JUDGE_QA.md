# Agros — Competition Judge Q&A (CloudCamp Congress · AgriSphere AI)

All answers below are grounded strictly in the implemented Agros codebase, committed datasets, and measured evaluation files. Where a capability is modeled, simulated, or not yet evaluated, it is stated explicitly.

---

### 1. What problem does Agros solve, and why is it not "just another agricultural chatbot"?
Agros is an **offline-first decision-support app** built for Bangladeshi smallholders and Upazila Agriculture Officers. Instead of letting an LLM guess crop advice, deterministic engines compute soil-water balance (`src/engine/soilfuture.js`, FAO-56), heat-unit harvest windows (`src/engine/harvest.js`), 16-day irrigation schedules (`src/engine/irrigationPlan.js`), and river-flood anomalies (`src/engine/riverFlood.js`) directly in the browser. The AI layer (`ChakraAgent` and `api/agent.js`) only orchestrates, cites verified BRRI/BARC passages (`src/data/knowledge/passages.js`), and is post-checked against the engine numbers by `src/engine/replyCheck.js`.

### 2. How does Agros work offline in rural Bangladesh?
Agros is a Vite PWA (`public/sw.js`, `src/engine/savedCopy.js`). Climate normals (25 seasons of NASA POWER corrected to BMD stations), soil baselines (ISRIC SoilGrids + SRDI), FAOSTAT yields, DAM seasonal price patterns, and the Chakra knowledge base (`src/data/models/chakra_knowledge_base.json`) are bundled or cached locally. When offline, live weather/river calls fall back to the timestamped saved copy (`"Saved copy from …"`), and `src/voice/brain.js` + `src/engine/chakraLLM.js` run deterministic answers and BM25 passage retrieval with zero network dependency. Judges can test this live via the **Offline Failover** toggle in `CongressDemoRunner.jsx`.

### 3. How do you prevent LLM hallucinations on pesticide dosages or banned chemicals?
Every Chakra Agent turn runs through:
1. **Untrusted Context Sandboxing** (`sandboxUntrustedText()` in `src/components/chakra/ChakraAgent.jsx`) isolating farmer notes and transcripts.
2. **Red-Line Safety Guardrails** (`src/data/models/dg_eval.json` / `src/engine/chakra.js`) blocking banned Bangladeshi pesticides (e.g., Carbofuran/Furadan, Paraquat, Monocrotophos, DDT, Endosulfan), missing PPE/PHI warnings, and prompt injection.
3. **Numerical Grounding Check** (`src/engine/replyCheck.js`) verifying figures, dates (a wrong sowing day is `G2_UNGROUNDED_DATE`), rain offsets, chemical doses, and `[cite:*]` passage IDs (`C1_UNKNOWN_CITATION`), repairing or retrying if violated.

### 4. What are your actual measured AI evaluation scores?
From committed repo evaluation artifacts (displayed in `AiEvalsSection` on `/`):
- **Bilingual BRRI/BARC RAG (`docs/evidence/measured.json`, generated 2026-12-25)**: On **65 questions across 360 passages**, **BM25** achieves **60/65 (92%) Hit@1** (Bangla 31/32, English 29/33) and **63/65 (97%) Hit@3**. *(An older 60-query / 194-passage comparison in `retrieval_colab_results.json` scored BM25 at 75.0% Hit@1 vs. dense `multilingual-MiniLM-L12` at 33.3%.)*
- **Leaf Disease Vision — Shipped ONNX Models (`src/data/models/doctor_registry.json`, `docs/evidence/fairness.json`)**: 14 int8 `.onnx` models covering 37 crops + 40-class `gate` + 27-class `pest` (all currently `auto: []`, advisory/possible only). On unseen web photos (23 Dec 2026): **mustard 33/34**, **potato 10/11**, **mango 33/39**, **maize 23/33**, **eggplant 8/12**, **tomato 25/47**, **wheat 26/53**, **banana 12/25**, **rice 5/11**. Shipped tomato model is **ConvNeXt-Tiny (288px, 11 classes, cut 0.64)**: 92.8% held-back test (n=1,291), 49.3% Sanghiang (n=221), 42.4% PlantDoc (n=680). *(Earlier unshipped DINOv2 research scores live in `crop_disease_results.json` and are not running in the app.)*
- **Offline Safety & Reply Grounding (`docs/evidence/measured.json`)**: **24/24 (100%)** pass `replyCheck` safety/grounding rules (not semantic intent accuracy — `src/voice/brain.js` still needs routing fixes), and **24/24** live answers on `gemini-3.5-flash-lite` passed (23 first try, 1 retry, 0 repaired; 4 answers stated amounts in words).
- **Unmeasured**: Live field randomized controlled trials (RCTs) and production Gemini 4 field latency under rural load are **Not yet evaluated**.

### 5. What satellite and climate datasets are real vs. simulated?
- **Real committed/live data** (`src/engine/provenance.js`): NASA POWER (25 seasons), GPM IMERG, MODIS NDVI/LST, MERRA-2, SRTM (30 m), NEX-GDDP-CMIP6 (8 models), SMAP/GRACE, Copernicus Sentinel-1 Aman radar (`src/radar/aman.js`), ISRIC SoilGrids, BMD, BBS, FAOSTAT, DAM, GloFAS river forecast (`glofas_cells.json`), and Open-Meteo 16-day forecast.
- **Sample/demo data**: Sample farmer profiles, union harvest plans marked `DEMO`, and the public home `"April heat"` simulation toggle (explicitly marked `Simulated`).

### 6. How does the Boro AWD Economics calculator work?
`calculateFarmerRoi()` in `src/engine/roiCalculator.js` uses transparent, user-adjustable parameters (farm area in bigha/acres, diesel vs. electric pump, conventional Boro irrigations, BRRI AWD water-reduction assumption [default 28%, range 15–35%], fuel/tariff cost, and sowing-window delay risk). It exposes the exact arithmetic formula and includes an explicit disclaimer distinguishing modeled estimates from guaranteed income.

### 7. What is your business model and how does Agros sustain free farmer access?
Three complementary streams (`FarmerRoiSection.jsx`):
1. **B2G SaaS**: Per-upazila / institutional subscriptions for DAE, Upazila Agriculture Offices, and NGOs (Sentinel-1 Aman radar, area risk triage, broadcast advisories).
2. **B2B Risk & Supply API**: Tiered API access for crop insurers, agri-banks/MFIs, input suppliers, and processors (harvest-supply curves, suitability, hazard indices).
3. **Verra dMRV Carbon Credits (Future Opportunity)**: GeoJSON boundaries + AWD irrigation logs + Sentinel-1 inundation checks form digital MRV telemetry. **Important**: Agros is **not yet Verra-certified**; carbon revenue requires third-party VVB audit and Verra VM0051 registration.

**What does it cost to run?** One AI answer is measured, not guessed: 8,072 tokens in and 97 out on 24 real questions (23 Dec 2026). At Google's paid prices that is Tk 0.33 on Flash-Lite or Tk 1.57 on Gemini 4 Hydrogen. With 20 answers and 12 SMS parts (assumed), a farmer costs about Tk 11 to Tk 35 a season. Change the inputs at `/business`.

**Is it biased?** Between Bangla and English no gap was seen (12/12 each). Between crops, yes: the photo models are right first time on 33 of 34 mustard photos but 5 of 11 rice photos. The app shows a weak answer as "may be", with no spray, and sends it to the officer. Gender, literacy and dialect are not measured yet (`docs/ETHICAL_AI.md`).

### 8. How does Agros handle market price-drop (glut) risk?
On `/farmer/harvest` (`src/pages/farmer/Harvest.jsx`) and `/officer/upazila` (`src/pages/officer/UpazilaSupply.jsx`), `supplyCurve()` aggregates union planting plans and compares the farmer's GDD-predicted harvest window against historical DAM grower-price dip weeks (`PRICE_DIP`) in the **Optimal Harvest Window vs. Expected Local Market Conditions** card. We explicitly disclose that DAM historical seasons are used because live daily wholesale market feeds are not yet connected.

### 9. How does Crop Doctor handle uncertainty in leaf disease photos?
`src/pages/farmer/Doctor.jsx` + `api/doctor.js` use a two-stage pipeline: photo quality/confidence checks and Gemini 4 (`gemini-4-hydrogen`, deep mode `gemini-4-neon`/`argon`) or offline vision models. When confidence falls below the calibrated threshold, conformal abstention hides specific chemical dosages and escalates the photo + field context to the Upazila Agriculture Officer / SAAO.

### 10. How do officers prioritize which farms to visit first?
In `/officer/triage`, `src/engine/triage.js` evaluates every planned farm with `fieldHazards()` (unplanned farms are marked `"not checked"`, never `"safe"`). The **Visit Planner** (`src/engine/visitQubo.js`) formulates selecting the week's `K` visits as a QUBO problem solved in-browser via simulated annealing (tested against exact brute-force answers in `visitQubo.test.js`).

### 11. How do you protect farmer privacy and consent?
- **Call Notes (`/officer/calls`, `src/engine/callnote.js`)**: Recording is blocked until farmer consent is logged (`canRecord`); raw audio is never stored (only its SHA-256 hash), and notes are tamper-sealed.
- **Regional Summaries (`src/engine/farmerUpdate.js`)**: Officer aggregate views suppress cells below `MIN_CELL` farms and strip farmer names/notes.
- **Auth & Production Guards (`api/_runtime.js`, `api/land.js`)**: Demo boards return `503` in production until Auth0 + Postgres + Upstash Redis are configured.

### 12. How does Bangla localization work without breaking technical UI?
Text flows through `T(bn, en)` / `L({ bn, en })` and Bengali numerals through `num()` / `bnDigits()` (`src/engine/dates.js`). `--font-mono` and `:lang(bn)` CSS rules in `src/index.css` include `Noto Sans Bengali Variable`, `Noto Sans Bengali`, and `Hind Siliguri` with `text-transform: none`, preventing `□□□□` missing-glyph boxes on labels, badges, and traces. SMS length checks (`smsInfo`) enforce Unicode 70/67-char Bangla segmentation rather than 160-char GSM.

### 13. Why does Chakra Agent show an Execution Trace tab?
For auditability and judge transparency (`ChakraAgent.jsx` `TraceViewer`), every query logs a span showing the deterministic pipeline (`1. Field context` -> `2. Open-Meteo` -> `3. FAO-56 balance` -> `4. BRRI RAG` -> `5. Red-Line guard` -> `6. Grounded reply`), per-step latency in ms, Golden Facts count, model/provider used, and 180-day retention compliance.

### 14. How is field boundary accuracy handled without cadastral integration?
`src/engine/landgeom.js` supports arbitrary GeoJSON polygons (with geodesic WGS84 area) and tags every boundary by `source` (`survey`, `gps`, `file`, `drawn`). Sample outlines are labeled `"Sample boundary (demo)"`, and `measuredBoundaryOf()` excludes them from satellite calculations. Unverified records are never labeled as ownership.

### 15. How can Agros scale to all 495 upazilas of Bangladesh?
The core calculations run client-side (zero server compute per farmer plan), while `api/` Vercel serverless functions (`_rateLimit.js`, `_keypool.js`, `api/health.js`) handle AI, transcription, and Zapier webhooks statelessly. Adding new upazilas requires running the existing `scripts/fetch/*` pipeline for coordinates and BMD station normals, without rewriting engine logic.
