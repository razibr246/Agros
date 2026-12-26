# Algorithms added in December 2026

Each method below is a pure module in `src/engine/` (or `native/`, `tools/`) with its own tests. Every score was
measured by a script in the repo, and each score's limits are stated with it. None of these is claimed as a
scientific first. What is new is how known methods are combined for a smallholder app, and how each was measured.

## 1. Fused field water: Kalman filter on the FAO-56 water balance, with a two-strike sensor check

`src/engine/fusedWater.js`, evaluated by `scripts/check/fused_water_eval.mjs` →
`src/data/models/colab/fused_water_results.json`.

**Problem.** The water balance knows the physics, but it drifts: its ET and rain are estimates, and it never hears
about an irrigation nobody recorded. A low-cost soil probe hears everything, but it is noisy, it sees one point, and it
fails.

**Method.** The state is root-zone depletion Dr (mm), with variance P. Each day:

1. **Predict.** `Dr += ETc − rain_eff − irrigation`. The variance grows with the input uncertainty:
   `(0.2·ETc)² + (0.25·rain)² + 1`.
2. **Update.** The probe's moisture (vol-%) is turned into depletion and blended by the Kalman gain `K = P/(P+R)`.
   R is (2.5 vol-%)² for a calibrated probe and (6 vol-%)² for one on the generic calibration.
3. **Two-strike check.** A reading more than 3 standard deviations from the prediction (`√(P+R)`) is held
   (`F1_INNOVATION`). If the next reading, within 3 days, is off in the same direction, it is an event the model
   missed, such as an unrecorded irrigation. It is accepted with the variance widened by the jump
   (`F2_UNMODELLED_EVENT`). A lone wild reading never gets a second strike, and a frozen probe is caught upstream
   (`sensors.js S2_STUCK`).
4. **Report.** Dr ± sd, and the chance the crop is under water stress today: `P(Dr > RAW)`.

**Measured.** This is a twin experiment on synthetic data: 200 seasons of 90 days per case, a known true field, half of
the irrigations unrecorded, and noise levels fixed before the first run. Error is in mm of root-zone water.

| Case | Water balance alone | Probe alone | Fused | Stress call right (fused / probe / model) |
|---|---|---|---|---|
| Calibrated probe, daily | 32.5 | 9.3 | 9.8 | 88.8% / 86.1% / 46.2% |
| Probe with wild readings (8% of days) | 31.8 | 14.5 | **10.3** | 87.8% / 83.1% / 47.3% |
| Calibrated probe, every 3 days | 32.5 | 14.0 | 17.1 | 76.4% / 81.5% / 46.5% |
| Generic calibration | 32.5 | 19.4 | 21.8 | 59.6% / 72.9% / 46.2% |
| Probe freezes mid-season | 32.5 | 14.9 | 20.1 | 73.5% / 80.3% / 46.2% |

Fusing always beat the water balance alone. It was the best of the three with a calibrated probe (on the stress call)
and with a probe giving wild readings. It was **worse than the raw probe** when the probe was uncalibrated, read only
every 3 days, or frozen. So calibrate the probe in the field's own soil (`sensors.js calibrateVwc`). These are
synthetic seasons, not field data; a season next to a reference meter is the real test.

The first version refused 22% of good readings: it treated unrecorded irrigations as sensor faults, and its error was
22.7 mm. The two-strike rule fixed this. It is recorded here because that failure is the reason for the rule.

## 2. Field sensors: signed messages and checks before anyone sees a reading

`src/engine/sensors.js`, `api/sensors.js`, `firmware/agros-field-node/`.

- **The message:** each node signs it with HMAC-SHA256 under its own key. The server refuses an unknown device, a
  wrong signature, a body that was changed after signing, and a counter that did not rise (a replayed message).
- **Checks on every value:**
  - range (`S1`);
  - stuck (`S2`): a stuck sensor's value is hidden, not replaced by an older one;
  - spike (`S3`);
  - node gone quiet (`S4`);
  - replay (`S6`);
  - time in the future (`S7`).
- **Comparison with the model:** a disagreement with the water balance is shown as a reason to look, not as proof that
  either one is wrong.
- **Placement and routes:** `spreadPoints` places nodes or soil samples inside the real boundary, and `missionPlan`
  writes the route as a QGroundControl `.plan` file for a ground robot or drone. The file is a route only; flying needs
  the operator's own permission.
- **Receipts:** the server signs `ack:<n>` for a message it holds; a station deletes its copy only on that receipt.
- **Firmware status:** the field station runs in the Wokwi simulator; nothing has run on hardware. See
  [`FIELD_DEVICES.md`](FIELD_DEVICES.md).

## 3. Next-year yield with an honest range

`src/engine/yieldForecast.js`, `notebooks/local/run_yield.py` → `yield_forecast_results.json`.

**Method.** Damped Holt smoothing was chosen from 13 methods on 2001–2012 and scored once on 2013–2024 (312
forecasts, walk-forward, no peeking). A conformal-style 95% range uses the method's own past errors. A single number is
given only when the crop's last 12 forecasts were all within ±10%.

**Measured on 2013–2024:**

- The real yield fell inside the 95% range **95.2%** of the time.
- Single numbers were within ±10% **95.2%** of the time, but they were given for only 27% of forecasts.
- Every forecast taken as a single number was within ±10% only 85.9% of the time. That is not 95%.

## 4. Chakra team: grounding rules for an on-device language model

`src/engine/agentTeam.js`, `scripts/check/agent_eval.mjs` → `agent_eval_results.json`.

The model may only call its own specialist's tools. Its answer is rejected in these cases:

- it cites a fact it never saw (`AT1`);
- it uses a number that is in no tool result (`AT2`);
- it cites no fact at all (`AT5`, added after Qwen answered "no reply from the office" while two messages were
  unread).

When an answer is rejected, the fixed crew answers instead. Tool names are matched without regard to formatting
(`check_weather()` is accepted), but never outside the specialist's own list.

**Measured on 24 hand-written questions:** Gemma 4 E2B answered 70.8% right and Qwen3 1.7B 37.5%. For both models,
every answer the checks kept was right.

## 5. Signed ledger: Merkle tree, ECDSA P-256 and receipts

`src/engine/signedLedger.js`. Each block holds a list of records, their Merkle root (with leaves and inner nodes
hashed differently, so one cannot pass for the other), a link to the previous block's hash, and the office key's
signature. The verifier catches:

- an edited record or header;
- a removed or reordered block;
- a block signed by a key that is not trusted.

A farmer's receipt (the record, its block header and a Merkle path) checks out without the rest of the ledger. This
is a permissioned ledger: there is no coin, no mining and no public network.

## 6. Visit planner in Rust/WebAssembly

`native/visit-anneal` → `public/wasm/visit_anneal.wasm` (8.6 KB), loaded by `src/engine/visitQuboWasm.js`.

It is a step-for-step port of the JavaScript simulated annealer, with the same random generator and the same moves.
On 60 random weeks it gave the same farms and the same energy as the JavaScript version. Measured on this Mac it was
×1.6 faster for 20 to 60 farms and ×4.8 for 150 farms. The JavaScript version stays as the fallback. No quantum
hardware is used.

## 7. Data refresh in Go

`tools/refresh`. It runs the steps of `scripts/refresh-data.sh` as a dependency graph:

- steps that don't depend on each other run in parallel;
- network steps are retried with backoff;
- each step has a time limit;
- a step whose input failed is skipped, and the status log says so.

It uses only Go's standard library and is tested with `go test`. It has not yet been run against the live sources, so
the shell script stays the default.

## 8. Quantum models, simulated: kernel, quanvolution and a variational classifier

`src/engine/quantum.js` (statevector simulator, tested in `quantum.test.js`), scored by `scripts/check/quantum_eval.mjs`
→ `src/data/models/colab/quantum_results.json`. Inputs come from `notebooks/local/prep_quantum_leaves.py`.

**No quantum computer is used.** The simulator keeps all 2ⁿ amplitudes, which is exact for ≤ 12 qubits and is what
ideal, noise-free hardware would compute. Real devices add noise, so these scores are an upper bound for these
circuits.

**Task.** Is a tomato leaf healthy or diseased? Models train on 940 PlantVillage lab photos and are scored once on
731 PlantDoc field photos that none of them saw (60 healthy, 671 diseased). Settings were chosen by 5-fold
cross-validation on the lab photos only. Because 92% of the field photos are diseased, read balanced accuracy and AUC,
not plain accuracy.

| Kind | Model | Inputs | Balanced accuracy (field) | AUC (field) | CV balanced accuracy (lab) |
|---|---|---|---|---|---|
| Quantum machine learning | ZZ feature-map fidelity kernel + kernel ridge | 6 colour features, 6 qubits | 49.7% | 0.53 | 81.5% |
| (classical) | RBF kernel + kernel ridge | same | 51.8% | 0.56 | 84.3% |
| Quantum computer vision | Quanvolution (2×2 patches, 4-qubit random circuit) + logistic | 8×8 grey image | 43.3% | 0.38 | – |
| (classical) | Logistic on raw pixels | same | 39.6% | 0.36 | – |
| Quantum deep learning | Variational classifier, data re-uploading, 3 layers, 36 parameters, parameter-shift + Adam | 6 colour features, 6 qubits | 44.5% | 0.39 | 73.6% |
| (classical) | Logistic regression, 7 parameters | same | 65.0% | 0.69 | – |

**What this shows.**

- On the lab photos the quantum kernel learns the task: 81.5% in cross-validation, close to the RBF kernel's 84.3%.
- On field photos every model here is near a coin toss. The cause is the move from lab photos to field photos, not the
  quantum part.
- The quanvolution features came out slightly above raw pixels, but both are below chance in AUC, so that difference
  means nothing.
- The variational classifier did worse than a 7-parameter logistic regression, and its training loss did not fall
  (0.59 → 0.64).
- None of these models is used for any advice in the app. The crop doctor uses the trained MobileNetV3 instead.

Quantum methods stay in the repo as a tested, measured simulation. They should only be claimed as useful once one beats
its classical baseline on field data.

### 8b. Field photos with deep features (4 Dec 2026)

Learning from lab photos alone fails on field photos, so a second protocol trains on field photos:
- `notebooks/local/prep_quantum_deep.py` passes all 731 PlantDoc tomato photos through a frozen DINOv2-small, averaging
  each photo with its mirror image.
- Near-duplicate photos (cosine above 0.95; 31 photos joined a group) stay in one fold.
- In each of the 5 folds, the scaler and the PCA to 8 numbers (one per qubit) are fitted on the training photos only.
- Each model's settings (the quantum kernel's bandwidth and λ, the RBF's γ and λ) are chosen by 3-fold CV inside the
  training photos.
- Kernel ridge weighs the classes equally, because only 60 of the 731 photos are healthy.

| Model | Accuracy | Balanced accuracy | AUC |
|---|---|---|---|
| Quantum kernel, ZZ map, 8 qubits | 90.6% | 84.2% | 0.918 |
| Classical RBF kernel, same 8 numbers | 90.0% | 89.2% | 0.962 |
| Variational quantum net, 8 qubits, 32 parameters | 57.6% | 67.0% | 0.766 |
| Logistic regression, same 8 numbers | 88.4% | 89.9% | 0.962 |
| Logistic regression, all 768 numbers | 93.7% | 91.3% | 0.971 |

- Good features and field training lift the quantum kernel from chance (49.7% balanced) to 84.2% balanced.
- The quantum kernel needed a small bandwidth. At full angles, 8-qubit states of different photos are nearly orthogonal,
  and the kernel tends to the identity.
- It still trails both classical models that see the same 8 numbers, so no quantum model is used for advice.
- No model reaches 95% balanced accuracy on field photos. The best is 91.3%, with AUC 0.971.

The crop doctor (8 tomato diseases, PlantDoc test split, 69 photos) moved the same way:
- MobileNetV3 trained on lab photos only: 31.9%.
- Trained with PlantDoc's field training photos added (run B): 58.0% (95% CI 46–69%).
- A logistic probe on frozen DINOv2-small features, with field photos: 58–61%. Its C was not chosen in advance, so read
  this as a range.

### 8c. Answering only when sure (95% target, 4 Dec 2026)

`notebooks/local/run_leaf_selective.py` (output: `src/data/models/colab/leaf_selective_results.json`) adds DINOv2-base to
DINOv2-small and lets the model decline when unsure:
- The 95% target was set before any test photo was seen.
- The confidence threshold is chosen inside the training photos: the lowest threshold at which cross-validated answers
  are at least 95% right, overall and for each class.

| Task | All photos | Answered when sure | Share answered |
|---|---|---|---|
| Healthy vs diseased (731 field photos, grouped 5-fold CV) | 94.8% (balanced 91.9%, AUC 0.977) | **98.0%** (95% CI 96.6–98.9%); diseased 98.4%, healthy 92.7% (41 photos, CI 81–98%); balanced 95.6% | 84% |
| Which of 8 diseases (PlantDoc test, 69 photos) | 60.9% (CI 49–72%) | No threshold reached 95% in training CV, so there is no honest "sure" setting | – |

- Healthy vs diseased clears 95% on the photos it answers. The other 16% should go to a person.
- Telling the 8 diseases apart from field photos does not reach 95% with 662 labelled training photos. That needs more
  labelled field photos, ideally from Bangladeshi fields, labelled by plant pathologists.
