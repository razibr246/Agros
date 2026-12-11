# Agros: business model and global readiness

A plan, not traction. Agros has no paying customer, no pilot contract and no measured cost per farmer yet; every
line below marked *to test* is a hypothesis for the pilot to confirm or kill. No market-size or revenue figure is
given because none has been measured.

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
- AI calls are rate-limited and pooled across keys (`api/rateLimit.js`, `api/_keypool.js`); answers fall back to the
  offline brain when the network or AI is down (`src/voice/brain.js`).
- The real cost per farmer per season is *not yet measured*: measure it in the pilot from the AI call logs.

## Global readiness

- **Data is global.** NASA POWER, GPM IMERG, SoilGrids, CMIP6 and GloFAS cover every country, so a new upazila (or a new
  country) is a data run (`npm run fetch:*`), not a rewrite.
- **Language is a layer.** All text goes through `T(bn, en)`; another language is a new column, not new pages.
- **What does not travel without work:** crop rules and thresholds (`docs/THRESHOLDS.md`) are Bangladesh's (BRRI, BARI,
  DAE) and must be re-checked by local agronomists; government support records are Bangladesh's only.

## Pilot that decides the model

One union, one Rabi season, with the upazila agriculture office: record farmer use (`/testkit`), officer time saved
on triage, AI cost per farmer, and the farmer-reported actions in `/farmer/impact`. Only then set a price.
