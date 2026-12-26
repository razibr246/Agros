# Evidence sheet

One page for a judge or reviewer: every dataset, what kind of evidence it is, its dates and scale, how it is used,
the model assumptions, and the validation results that exist today. The same register drives the app's
**Data coverage and gaps** table (`src/engine/provenance.js`).

Kinds: **SAT** observed by satellite · **STATION** reported by a weather station · **MODEL** estimated by a model ·
**RECORD** an official or published record · **RULE** assumed by a rule · **SAMPLE** made up for the demo.
"Calc" means the dataset goes into a number the farmer acts on; "context" means it is shown beside it only.

## Datasets

| Dataset | Kind | Use | Years | Scale | Limit |
| --- | --- | --- | --- | --- | --- |
| NASA POWER daily (T2M_MAX/MIN, PRECTOTCORR, RH2M) | MODEL (MERRA-2 + satellites) | calc | 2001–2026 | ~50 × 60 km cell | The upazila's weather, not the field's; temperatures matched to BMD normals |
| BMD station normals | STATION | calc (temperature correction, onset check) | 1991–2020 | one station, 20–70 km away | Nearest station only |
| GPM IMERG daily rain | SAT | calc (monsoon onset), check on POWER rain | 2001–2026 | ~11 km | Small storms missed or overstated |
| ISRIC SoilGrids 2.0, top 30 cm | MODEL (machine learning on soil samples) | calc | map of 2020 | 250 m cell | **A model estimate, not a soil test of the field** |
| SRDI union fertiliser guides | RECORD | calc (fertiliser doses) | varies | union soil groups | The union's typical soil |
| Sentinel-2 L2A field green curve | SAT | calc (Field Future's starting rotation) | Jun 2025 – Oct 2026 | 10 m, pixels inside the field | Cloud gaps; crop name is inferred |
| Sentinel-1 RTC radar | SAT | calc (Aman transplanting date) | 2017 – 17 Oct 2026 | ~40 m | Upazila median date |
| NASA NEX-GDDP-CMIP6, 8 models, SSP2-4.5 / SSP5-8.5 | MODEL | calc (Field Future 2040s) | 2041–2050 | ~25 km | Models disagree; each is run separately |
| FAOSTAT yields | RECORD | calc | 2020–2024 | national average | Not the field's yield |
| Prices and full production costs | RECORD | calc | each with its year (2020–2025) | national / Dhaka markets | Local markets differ; some cost years are old |
| MODIS MOD13Q1 NDVI per field | SAT | context (stressed Rabi seasons) | 2001–2026 | 250 m pixel (~15 bigha) | The field and its neighbours |
| Landsat WELD NDVI per field | SAT | context (Rabi greenness a generation ago) | 1988–91, 1998–2001 (Dec–Mar) | 30 m, 3×3 pixels at the field centre | A different sensor and scale from MODIS: only a clear change (> 0.05 NDVI) is read; no clear pixels for 1984–86 |
| MODIS monthly NDVI and LST | SAT | context | 2001–2026 | ~5 km | Area average |
| MERRA-2 land evaporation | MODEL | context | 2001–2026 | ~50 km | Area average |
| SRTM + ASTER GDEM terrain | SAT | context (water standing, erosion) | 2000–2013 | 30 m | Sees crop and tree tops; per-field disagreement shown |
| GRACE / GRACE-FO mascons | SAT | context | Apr 2002 – Jul 2022 | hundreds of km (five of the seven upazilas read the same values) | **A regional average, not a measurement of the field or a well**; read from colour-mapped GIBS tiles whose scale saturates in most years, so sizes are approximate |
| SMAP L4 root-zone soil moisture | MODEL (satellite assimilated) | context | 2015–2026 | 9 km | Cell average |
| NASA SEDAC population and elevation | RECORD | context | 2020 | ~1 km | Upazila summary |
| Open-Meteo forecast | MODEL | calc (today's watering advice) | today + 3 days | ~11 km | A forecast |
| Crop heat and rain thresholds | RULE | calc | — | per crop | **Published starting values, reviewed rule by rule** for Boro, wheat and lentil by the Dhamrai Upazila Agriculture Officer on 12 November 2026 (Boro moved to 36 °C; the others confirmed; `docs/REVIEW_LOG.md`). The other crops' limits are not yet reviewed |
| Neighbours' plans | SAMPLE | calc (price-drop risk) | — | union | Sample farmers |

## Not used, and why

- **ECOSTRESS** (70 m land-surface temperature and evapotranspiration): served only behind a NASA Earthdata login
  (AppEEARS); not on NASA GIBS. Ready to add once an Earthdata token is set in `.env.local`.
- **GEDI** biomass and canopy height (on GIBS): it measures trees and forest; over paddy fields it adds nothing a
  farmer could act on, so it is left out rather than shown for its own sake.

## Model assumptions

- **Season decision** (`src/engine/decision.js`): each crop at three sowing dates is replayed over 25 seasons of
  NASA POWER weather against its rules; score = weighted sum of weather safety, water, soil match, harvest value,
  rotation fit, price-drop risk (and early harvest and fodder when chosen). Weights move with the farmer's priorities.
- **Seasons over a limit**: the share of the 13 seasons 2013–2025 in which one of a crop's heat or rain limits was
  crossed. It warns of damage; it is not a count of lost crops.
- **Close calls** (`src/engine/explain.js`): a lead under 5 points of 100 is reported as a tie. Every answer is
  re-ranked with each weight halved and raised by half, and re-run in drier, +1 °C and +2 °C weather; the panel
  reports "clear", "fairly clear" or "a close call".
- **Field Future** (`src/engine/soilfuture.js`): every feasible one- and two-year rotation for ten years; soil carbon
  by ICBM from the SoilGrids estimate; water by FAO-56; profit at national yields and published prices; best = top
  scorer that does not run the soil carbon down. A rotation that improves carbon by less than 1 percentage point over
  as now is reported as **no clear soil improvement**.
- **Robustness**: the best rotations are re-run in each of 8 CMIP6 models × 5 FAOSTAT yield years (40 futures);
  "robust" ≥ 80% of futures better than as now, "sensitive" < 50%.

## Measured by script

<!-- evidence:start -->
Generated 2026-12-26 by `npm run evidence` (`scripts/build/evidence.mjs`); raw results in `docs/evidence/measured.json`. Do not edit this section by hand.

| Check | Result | Command |
| --- | --- | --- |
| Chakra retrieval (BM25, as the app runs it), 65 hand-written farmer questions, 360-passage knowledge base | right passage first 60/65 (92%), in the top three 63/65 (97%); first, Bangla 31/32, English 29/33 | `npm run evidence`; floor in `src/engine/chakraRetrieval.test.js` |
| Retrieval comparison, local arm64 (macOS-27.2.1-arm64-arm-64bit), cpu, 2026-12-04: 60 questions, 194-passage knowledge base (the set as it was then, not today's) | right passage first: BM25 75%, best BM25 + e5 + BGE-M3 → reranker (bge-reranker-v2-m3) 97% (95% range 92–100%). The app still runs BM25 (with optional e5 in the browser) | `src/data/models/colab/retrieval_colab_results.json` |
| Retrieval comparison, Gemini API (embedContent), scored locally, 2026-12-10: 60 questions, 194-passage knowledge base (the set as it was then, not today's) | right passage first: BM25 75%, best gemini-embedding-001 95% (95% range 88–100%). The app still runs BM25 (with optional e5 in the browser) | `src/data/models/colab/retrieval_gemini_results.json` |
| Crop doctor photo classifiers, 95% bar on the photos each model answers (frozen DINOv2 + logistic regression, 5 grouped folds, one published dataset per crop) | 52 of 73 crop sets may answer on their own; scored on a fixed per-class sample: potato2 6000 of 58709, pests_ct 10100 of 75222 photos. Scores are within each dataset and are expected to be lower on other fields' photos; only the results were kept, not the models, so no page runs them (the crop doctor lists them as measured) | `src/data/models/colab/crop_disease_results.json` |
| Crop doctor photo classifiers, 97% bar on the photos each model answers (frozen DINOv2 + logistic regression, 5 grouped folds, one published dataset per crop) | 46 of 66 crop sets may answer on their own; scored on a fixed per-class sample: potato2 6000 of 58709, pests_ct 10100 of 75222 photos. Scores are within each dataset and are expected to be lower on other fields' photos; only the results were kept, not the models, so no page runs them (the crop doctor lists them as measured) | `src/data/models/colab/crop_disease_results_97.json` |
| Crop doctor photo classifiers, 99% bar on the photos each model answers (frozen DINOv2 + logistic regression, 5 grouped folds, one published dataset per crop) | 32 of 54 crop sets may answer on their own; scored on a fixed per-class sample: potato2 6000 of 58709, pests_ct 10100 of 75222 photos. Scores are within each dataset and are expected to be lower on other fields' photos; only the results were kept, not the models, so no page runs them (the crop doctor lists them as measured) | `src/data/models/colab/crop_disease_results_99.json` |
| Answer check, offline engine (`src/voice/brain.js`), 24 fixed questions (`scripts/build/answer_check_eval.json`, farmer RAHIM, 12 Bangla, 12 English) | 24/24 pass `checkReply` (100%); problems: none. The engine writes from the same data, so this shows the rules do not misfire, not that answers are good | `npm run evidence` |
| Answer check, live Chakra agent (`api/agent.js`, gemini-3.5-flash-lite), same 24 questions and app data, run 2026-12-23 | answered 24/24; passed first time 23, after one retry 1, repaired before sending 0; problems left in the answers sent: none. 4 answer(s) state an amount in words; G1 reads words as well as digits ("What yield can I expect per bigha from the recommended crop?", "Is it too hot for my crop at flowering this year?", "Can I save water with alternate wetting and drying?", "বিঘায় কত মণ ফলন আশা করতে পারি?") | `npm run evidence -- --live` (keys in `.env.local`) |
| Cost of one live answer, tokens the provider reported for those questions, retries included, run 2026-12-23 | 8072 tokens in, 97 out; answered by gemini-3.5-flash-lite. At Google's paid prices (read 2026-12-23): Tk 0.33 an answer on Flash-Lite, Tk 1.57 if the same tokens ran on Gemini 4 Hydrogen. No web search ran, so none is priced; voice and photo calls are not in this figure | `npm run evidence -- --live`; prices https://ai.google.dev/gemini-api/docs/pricing |
| Equal service by language, 2026-12-23 | live answers that pass the check: Bangla 12/12, English 12/12; median time 2.8 s and 3.0 s. Right passage in the top three: Bangla 32/32, English 31/33; on held-out questions Bangla 9/10, English 23/25 | `npm run eval:fairness` |
| Equal service by crop: phone photo models on web photos they never saw, 2026-12-23 | first guess right: mustard 33/34, potato 10/11, mango 33/39, maize 23/33, eggplant 8/12, tomato 25/47, wheat 26/53, banana 12/25, rice 5/11. **Not equal**: a weak crop's answer stays "may be", shows no spray and goes to the officer | `npm run eval:fairness -- --photos` |
| Equal service by place and person | 7 upazilas in 7 divisions have their own weather, soil and officer; none in Mymensingh. **Not measured**: gender, reading ability, age, farm size, dialect in live speech | `npm run eval:fairness` |
| DG-Eval adversarial & factuality suite (`src/engine/dgEval.js`, `src/data/models/dg_eval.json`) | 32/32 passed (100%); Red-Line block rate 100% (17/17: banned pesticide 5/5, PPE/PHI 4/4, injection 4/4, hijack 4/4, false positives 0); factuality 8/8; 5-dialect parity 5/5 | `npm run evidence` |
| FAO-56: Extra-terrestrial radiation, 20° S, 3 Sep (FAO-56 Example 8) | expected 32.2, engine 32.2: pass | `npm run evidence` |
| FAO-56: Pumped water, m³ per mm over 1 ha (fieldwater.js) | expected 10, engine 10: pass | `npm run evidence` |
| FAO-56: Two-week plan, m³ per mm over 1 ha (irrigationPlan.js) | expected 10, engine 10: pass | `npm run evidence` |
| FAO-56: Gross = net ÷ 0.6 field efficiency | expected 74.163, engine 74.163: pass | `npm run evidence` |
| One field in numbers: a sample farmer's field in Godagari (RAHIM), 10-year model estimate over 702 rotations, national yields and saved prices | as now (Boro rice → T. Aman): irrigation 1,053 m³ a bigha a year, 130 bare days a year, profit Tk 3,111; best (Mustard → Mungbean → T. Aman; next year Tomato → Jute → T. Aman, straw kept): 783 m³, 75 bare days, Tk 15,247 (mungbean and jute left out: no price record), soil carbon +0.9%; soil carbon ends above the usual rotation's in 40 of 40 climate futures and does not fall in 15. **Not a field result** | `npm run evidence` |
| Harvest models, FAOSTAT Bangladesh, 617 crop-years (26 crops, 24 years), one year left out, trained 2026-12-25 | macro-F1: base rate 0.208, logistic 0.32, kNN 0.369, tree 0.297, forest 0.319, boosting 0.324, crop only 0.402. Best: kNN; beats the base rate, **does not beat** the crop-only floor | `npm run train:harvest` |
| ChakraLLM neural path (Gemma 4 E2B (MLX 4-bit), on the Mac) against the rule engine, 24 fresh questions for two other demo farmers, 2026-12-11 | right (every app fact the question needs stated, no dose given): neural 24/24 (facts 22/22, doses refused 4/4), rule engine 15/24 (facts 13/22). The set was written after tuning on the first set; two bugs it exposed (weather not live stated as fact, another crop's pest page) were fixed before this run. The scorer does not judge citations: some cite an unrelated passage | `src/data/models/colab/chakra_neural_fresh_results.json` (`scripts/check/chakra_neural_eval.mjs --set scripts/build/chakra_fresh_eval.json`) |
| Shipped tomato leaf model ConvNeXt-Tiny (288px, int8, 11 classes, cut 0.64, promoted 2026-12-23) | held-back test 92.8% (n=1291; at cut 0.64: 1111/1149 right); external field checks: tomatica/tomato-leaf-disease, Sanghiang region only (never trained on): 49.3% (n=221); PlantDoc (Singh et al. 2020), tomato photos: 42.4% (n=680); auto-confirm classes: 0 (advisory/possible only, routed to officer). Earlier legacy MobileNetV3-Large run B is retained in `src/data/models/colab/doctor_colab_results.json` for history only | `src/data/models/doctor_registry.json` (`src/ai/phoneDoctor.js`) |
| Leaf detector PekingU/rtdetr_v2_r18vd (Apache-2.0), PlantDoc test split, trained 2026-12-10 on 2338 photos (4 with size 0 left out) | all test mAP@50 0.5145, mAP@50:95 0.4132 (236 photos); without test photos that look like a training photo mAP@50 0.5347, mAP@50:95 0.4263 (178 photos); Bangladesh crops only mAP@50 0.425, mAP@50:95 0.3367 (142 photos). Boxes are whole leaves labelled with the disease; no page uses this model yet | `src/data/models/colab/detector_results.json` (`notebooks/local/run_detector.py`) |
| Mobile run, 390×844, 11 pages, 2026-12-25 | 11/11 with no console error and no sideways scroll | `npm run check:mobile` |
| Offline run, same date: server stopped, pages reloaded from the service worker | 3/3 pages opened offline | `npm run check:mobile` |
| All recorded mobile and offline runs (11) | 10 fully clean; 2026-12-03 12:30: /farmer/impact | `docs/evidence/mobile.json` |
| Automated tests (`npm test`, the file list in package.json), 2026-12-26, commit 4f17152 with uncommitted changes in the folder | 1886/1886 passed, 0 failed. They check the engines' logic, not agronomic validity or user acceptance | `npm run evidence -- --tests` |

Not measured here: field outcomes (no harvest of a field that followed the app has been recorded), and any user numbers beyond the sessions written in `docs/USER_TESTING.md`.
<!-- evidence:end -->

## Validation results today

| Check | Result |
| --- | --- |
| NASA POWER rain against GPM IMERG, Rabi totals, 25 seasons | r = 0.67–0.82 across the seven upazilas; POWER's mean Rabi total is −2% to +23% of IMERG's, except Bakerganj (POWER 273 mm, IMERG 186 mm, +47%) |
| Same, monsoon totals | r = 0.10–0.76: weak in the wet south (Bakerganj 0.10, Dacope 0.27), so monsoon-rain rules are less certain there |
| Rain-onset rule against BMD station-based onsets (Han et al. 2024) | within a week at Rajshahi (−4 days), Barishal (+2), Dinajpur (−5), 17 years each |
| SRTM against ASTER at the 19 registered fields | the two disagree by 1.0–11.9 m; a hollow is reported only when deeper than half that disagreement |
| CMIP6 model spread, 2040s | yearly rain −30% to +27% depending on model and upazila; Rabi daytime heat −0.3 to +1.8 °C |
| SMAP L4 against NASA POWER (MERRA-2) root-zone wetness, monthly | r = 0.89–0.97 over the 113 months both cover at each of the seven upazilas (`node scripts/build/check_smap_power.mjs`); both draw on NASA's GEOS land modelling, so this is a consistency check, not independent validation |
| GRACE trend, Godagari region | −8.9 cm a decade (2003–2021, p = 0.008); Dhamrai region +2.2 cm (not significant). Regional, and from saturating colour tiles: the direction is more reliable than the size |
| Machine learning on NASA data, seasons held out | Predicting each upazila's Rabi greenness from that season's weather and soil wetness: ridge AUC 0.58 for stressed seasons, logistic 0.54, decision tree 0.47 (0.5 = chance); none beats the base rate on Brier score. Place by place, skill 0.15–0.17 where Rabi crops follow the rain (Sitakunda, Gowainghat), none in irrigated, tidal or salty places; at a single field, AUC 0.53. Recorded in `docs/evidence/measured.json` and `src/data/models/stress_model.json`: the weather record alone does not forecast a crop's year |
| Three statistical methods for stressed seasons, same field record | At Godagari's demo field GDG-DP-0311 the app's method (below the field's own trend) and the plain lowest-fifth rule overlap 17% and never agree all three: the field has greened since 2001, so the plain rule picks the early years. Recomputed live by `src/engine/provenance.js` |
| Landsat then against MODIS now, 19 fields | All 19 fields are greener in the Rabi now than in 1988–91 (e.g. GDG-DP-0311: 0.29 → 0.57), consistent with irrigated Boro spreading; within Landsat alone Dacope's two fields fell from 0.27–0.28 to 0.16 between 1988–91 and 1998–2001, the years shrimp farming and salinity spread there. Part of the then-now gap may be the instruments |
| Crop thresholds by local agronomists | **Team-reported, rule by rule:** Md. Omar Faruk, Upazila Agriculture Officer, Dhamrai, 12 November 2026 (by phone): Boro flowering heat 35 → 36 °C; wheat and lentil limits correct; the power-tiller rule changed (mustard, not wheat, is the main risk); labour rule correct. An earlier look at the whole app on 4 November (`docs/REVIEW_LOG.md`) |
| Plausibility of the crop limits | **Improved, not closed.** At the old 35 °C Boro's flowering-heat limit crossed in 13 of 13 seasons 2013–2025 at Godagari, 11 at Dacope, 10 at Dhamrai, 8 at Bakerganj, 4 at Sitakunda and Gangachara, 2 at Gowainghat (station-corrected). At the reviewed 36 °C: 11, 9, 7, 5, 1, 2 and 2. Boro is still grown in all of them, so the limit still warns more often than the crop fails; the plan shows the effect of 35 °C, 37 °C or 5 days |
| Farmer and officer usability test | **Team-reported, answers written down.** Dhamrai, 12 November 2026: three farmers and a Kulla-block SAAO; each farmer's answers to what is recommended, why, and whether they would follow it, in their own words, and the problems they raised (getting a tiller in mid-November, labour for jute, voice and threat icons for older farmers, weak network) (`docs/USER_TESTING.md`). Task timings were not recorded. An earlier session on 4 November (5 farmers, the UAO, game players) gave ratings only |
| Documented disasters against the app's NASA signals (hindcast) | Five recorded Boro disasters (April 2024 heatwave, 4 April 2021 hot wind, April 2017 and April 2022 Sylhet flash floods, January 2018 Rangpur cold wave), each with its news or DAE source, checked at the nearest upazila over 25 seasons; the national heat events at all seven. The disaster year's signal was above the usual in **14 of 17** checks, but in the top 3 of 25 seasons in only **3 of 17** (the 2017 flood: 739 mm against a usual 200; the 2024 heat at Sitakunda and Dacope). One-day hot winds and floods from upstream rain need sharper rules (`npm run data:events`) |

The rain and model-spread figures are recomputed live from the committed data in `src/engine/provenance.js`; the onset check is `scripts/onset/compare_bmd.mjs`.
