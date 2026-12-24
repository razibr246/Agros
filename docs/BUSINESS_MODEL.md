# Agros: business model and global readiness

A plan, not traction. Agros has no paying customer and no signed pilot. What *is* measured is the cost of an AI answer.
Every line marked *to test* is a hypothesis for the pilot to confirm or kill, and no market-size or revenue figure is
given because none has been measured. The same page, with sliders, is in the app at `/business`.

## What it costs to serve one farmer (measured, then modeled)

| | Gemini 3.5 Flash-Lite | Gemini 4 Hydrogen |
| --- | --- | --- |
| One AI answer, **measured** (8,072 tokens in, 97 out, 24 real questions, 23 Dec 2026) at Google's paid price | Tk 0.33 | Tk 1.57 |
| 20 answers in a season | Tk 6.5 | Tk 31.3 |
| 12 SMS parts at Tk 0.34 (one seller's price list) | Tk 4.1 | Tk 4.1 |
| **One farmer, one season** | **Tk 10.6** | **Tk 35.4** |
| 2,000 farmers in one upazila, one season | Tk 21,200 | Tk 70,800 |

The first row is measured (`docs/evidence/ai_cost.json`, `npm run evidence -- --live`); the 20 answers, 12 SMS parts and
2,000 farmers are assumptions to replace with pilot counts. All 24 measured answers came from Flash-Lite; the Hydrogen
column prices the same tokens. Not included: field staff, training, servers, voice and cloud photo checks. Prices and
their sources are in `src/engine/costToServe.js`. The free keys used for testing are not a business plan: Google's free
tier allows 20 Hydrogen requests a day for each project, so a real deployment needs a paid key.

## Who it serves and who pays

| Who | What they get | Pays? |
| --- | --- | --- |
| Smallholder farmer | Season plan, two-week water and heat plan, spray check, crop doctor, support finder, in Bangla, by app, voice or SMS | **Free, always.** Farmers are the reason it exists, not the revenue |
| Upazila agriculture office (DAE) | Triage of every planned farm against the forecast, SMS drafts approved by the officer, visit planner, Ropon radar, land applications | *To test:* a per-upazila licence or a project-funded deployment |
| Development programmes and NGOs (climate adaptation, food security) | The same tools for the unions they work in, plus the farmer-reported impact log (`/farmer/impact`) for their reporting | *To test:* deployment and support contracts |
| Agri-lenders and insurers | Field-level climate risk (flood, heat, onset) and rotation outlook, with the farmer's consent | *To test:* paid API, consent-gated; never sold without consent |

## Why the costs stay low

- The engine runs in the farmer's browser from committed data; the server is only needed for AI answers, voice and
  shared boards (`api/`).
- The core data is free and public: NASA POWER, GPM IMERG, Sentinel-1, SoilGrids, GloFAS, FAOSTAT, DAM prices
  (`docs/DATA_SOURCES.md`).
- AI calls are rate-limited and pooled across keys (`api/_rateLimit.js`, `api/_keypool.js`); answers fall back to the
  offline brain when the network or AI is down (`src/voice/brain.js`).
- A photo of a crop is read on the phone first, at no server cost; the cloud look is a separate, optional tap.
- SMS goes out through an officer's own phone (SMSGate, free) or a bulk SMS account (`api/_sms.js`); neither is switched
  on yet.

## Global readiness

- **Data is global.** NASA POWER, GPM IMERG, SoilGrids, CMIP6 and GloFAS cover every country, so a new upazila (or a new
  country) is a data run (`npm run fetch:*`), not a rewrite.
- **Language is a layer.** All text goes through `T(bn, en)`; another language is a new column, not new pages.
- **What does not travel without work:** crop rules and thresholds (`docs/THRESHOLDS.md`) are Bangladesh's (BRRI, BARI,
  DAE) and must be re-checked by local agronomists; government support records are Bangladesh's only.

## How it grows: each step waits for the one before

| Step | Starts only when |
| --- | --- |
| 1 union, 1 Rabi season | the Dhamrai office signs the letter of intent (still a draft) |
| 1 upazila | officer time saved has been measured; only then is a fee discussed |
| 7 upazilas in 7 divisions | server accounts are on (their weather and soil data are already built) |
| 495 upazilas | DAE or a programme contracts it |

The way in is the officer, not an app store: an upazila officer already meets the farmers, and Agros gives that officer
a list of which farms to see first.

## Pilot that decides the model

One union, one Rabi season, with the upazila agriculture office: record farmer use (`/testkit`), officer time saved
on triage, AI cost per farmer, and the farmer-reported actions in `/farmer/impact`. Only then set a price.
