# Farmer's Update (খামারির হালনাগাদ)

Source: "FieldShift360 · Farmer's Update: Complete Integrated Feature Plan" (PDF, 2 Dec 2026). FieldShift360 is
this app; the plan is built here in the app's own terms. This file is the record of what is built, where, and what is
still only planned. Nothing on the "planned" list may be shown or claimed as working.

## What is built (3 Dec 2026)

| Plan item | Where | Check |
|---|---|---|
| Quick update: crop status, soil status, work done, problem, note | `/farmer/update`, `src/pages/farmer/FieldUpdate.jsx` | `makeUpdate` tests |
| Observed time kept apart from submitted time; backdating up to 30 days; nothing in the future | `engine/farmerUpdate.js` `makeUpdate` | tests |
| The same report sent twice (offline retry) stored once, by its sync key | `addUpdate` | tests |
| Farmer's own correction keeps the key, times and source | `correctUpdate` (store action `correctFieldUpdate`) | tests |
| Plot timeline, newest observation first; a gentle day-streak | `timelineOf`, `streak`; timeline card on the page | tests |
| Weather freshness: fresh (≤6 h), delayed (≤24 h or a saved offline copy), stale, unavailable | `freshness` | tests |
| Historical baseline: the same days in each of 25 NASA POWER seasons, quartiles, needs ≥10 seasons | `rainBaseline`, `compareToRecord` | tests |
| Analysis card: one insight from fixed rules, with evidence, freshness, confidence, limitations, rule version | `analyzeUpdate`, insight card | tests |
| A stale or missing forecast never raises a warning on its own | `analyzeUpdate` | test |
| No fertiliser or pesticide dose, ever; a pest, disease or storm report is referred to the upazila office | `analyzeUpdate` (`FU_PROBLEM_REFER`, `FU_STORM_DAMAGE`); "Send to the upazila office" adds a help request | test |
| Feedback: useful or not, and what the farmer did | `addInsightFeedback`, store `updateFeedback` | test |
| Regional view for the office, each farm counted once, unions under 5 farms suppressed, no names or notes | `regionalSummary`, `components/officer/FarmerUpdateSummary.jsx` on `/officer/upazila-now` | test |

Rules (codes `FU_*`, version `FU-1.0`): water stress (dry soil, a dry week at or below the record's lower quarter, under
5 mm in the next 3 days), dry soil with rain coming, standing water before a heavy-rain day (≥44 mm, BMD class),
standing water, urea before ≥20 mm over three days, watering before rain, a weak crop, and "recorded" when nothing
applies. Thresholds are in `docs/THRESHOLDS.md` and in the engine's constants.

Confidence is not a probability: it counts the independent sources that agree (the farmer's report, a usable forecast,
the season record) and drops a step when the forecast is delayed.

Labels: the farmer's report is `DEMO` (farmer-reported, sample farmers), forecast and record are `MODEL`, the rules are
`RULE`. Reports live in this browser's saved demo state (`fieldUpdates`, `updateFeedback` in `src/store.jsx`); the office
sees only what was saved in the same browser.

## Planned, not built

These ideas are from the plan and are not in the app yet:

- Detailed update form (growth stage, plant height, canopy cover, pest severity score) and photo or voice attachments.
- Updates by SMS or by the voice line, reusing `src/voice/brain.js`.
- A server: offline queue that syncs, the raw-archive, normalise, validate, enrich, analyse, publish and observe
  pipeline, and scheduled source adapters (weather, advisories, satellite, flood) with retry and freshness monitoring.
- Expert review queue: an officer confirms, rejects, asks for more or adds verified advice; the farmer is notified with
  the expert's role and time; the next update records the outcome.
- Using consented outcomes as labels to evaluate the rules or a model (needs real farmers and consent first).
- Linking an update to the satellite field watch (`engine/fieldwatch.js`) as extra evidence.
- Real authorisation, so the office view is not limited to one browser (see `docs/SECURITY.md`; `api/plans` and
  `api/messages` stay 503 in production until then).

No user testing of this feature has been done; `docs/USER_TESTING.md` records only real sessions.
