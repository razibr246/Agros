# Agros at DIU AI Fest–2026 (CIS, AI Project Showcasing, 12 December 2026)

A side entry the day before; the main target stays CloudCamp Congress (`CLOUDCAMP_CONGRESS.md`). Every number below is
measured by this repo or labelled as not checked. Say "Agros" on stage: the name lives in `src/config/brand.js`.

## Before you leave (check these, they decide whether you can present)

1. **Entry.** Confirm with the organisers (CIS Club / AIRIS) that the team is registered, and the team-size limit for
   the showcase. A strategy note we received says the form closed on 10 December and allows 3 members; that is *not
   checked* here, so ask them.
2. **Phone ready offline.** On the demo phone, with internet: open `/farmer/doctor`, pick Tomato, choose a photo and
   tap "Check on this phone" once (downloads ~17 MB and keeps it). Then turn on airplane mode, reload, and run it again:
   it must answer (0.55 s in our offline test, production build).
3. **Live AI.** The cloud doctor and Chakra need `GEMINI_API_KEYS` on the deployment (`npm run check:deploy`); if the
   live site has no key, present from the local build on the laptop with a phone hotspot.
4. Charge laptop and phone; keep a 90-second screen recording of the whole demo as a backup.

## Five-minute demo (pages that exist today)

| Time | Show | Say (measured facts only) |
| --- | --- | --- |
| 0:00–0:40 | Home, one farmer: Razib Miah's field in Dhamrai | One farmer, one field, one season decision: what to sow and when, from 25 seasons of NASA weather |
| 0:40–2:00 | **Airplane mode on.** `/farmer/doctor` → Tomato → photo → "Check on this phone" | The model runs in the browser, no server, no internet. It shows its top 3 and stays silent below 70% sure: tested on 69 field photos, sure on 25, right on 21 of those |
| 2:00–3:00 | Airplane mode off. Same photo → cloud doctor | The API key stays on the server (`api/doctor.js`); the AI may only use the crop's known-problem list, and it says when the photo is not the crop. On 41 openly licensed Wikimedia Commons photos (labels are Commons categories, not an expert's diagnosis) its first answer was right on 35; it named a problem on 35 and all 35 were right (tomato 6 of 7, rice 14 of 19, wheat 4 of 4, mustard 11 of 11). The other 6 it marked "not sure", never a wrong problem. 35 of 35 means at least 91.8% right with 95% confidence on this small sample (`scripts/check/doctor_web_eval.mjs`, `src/data/models/doctor_web_eval.json`, 11 Dec 2026) |
| 3:00–3:50 | `/farmer/guardian` (Crop Guardian) | The live forecast against published rules: the Hutton criteria for late blight, the wheat-blast rule at heading |
| 3:50–4:30 | Chakra agent: ask a dose question | It will not invent a dose: `R3_OWN_DOSE` blocks any dose not from DAE/BARI text; anything sent in the office's name waits for an officer |
| 4:30–5:00 | `docs/ETHICAL_AI.md`, test count | 997 tests pass; every number in the app says what produced it (satellite, station, model, record, rule, AI, sample) |

## Judge questions, honest answers

- **"Is this just a Gemini wrapper?"** No. The season plan, water plan, flood and disease-weather risks are computed in
  the browser from NASA, Open-Meteo, GloFAS and SoilGrids data with fixed rules; the AI explains and checks, and every
  AI answer is tested against the app's own numbers (`replyCheck.js`) before it is shown.
- **"How accurate is your vision model in a real field?"** Lab photos 99%; field photos 58% overall. That is why it
  names nothing below 70% sure (then: 21 right of 25 answered) and hands the photo to the cloud doctor or the officer.
  On our crop sets, 52 of 73 reach 95% right on the photos they answer (`answerGate.test.js`).
- **"Where do the doses come from?"** Only from DAE/BAMIS/BARI text, copied exactly; the AI is not allowed to write one.
  Tomato has no DAE dose in the app yet because the source page could not be opened.
- **"No internet in the field?"** The app opens offline after the first visit, keeps the last forecast as a labelled
  saved copy, answers voice and SMS from the same engine, and the photo model runs in airplane mode.
- **"Who pays?"** Free for farmers; the plan (`BUSINESS_MODEL.md`) is to test office and programme licences in one
  union pilot. No paying customer yet; say so.

## Do not say on stage unless someone checks the source first

The strategy note's statistics (smartphone and internet shares, "1 officer per 3,000 farmers", GDP shares), its
fungicide doses and trade names, its per-bigha ROI and "22 paisa per scan" figures, and its "Neuro-Symbolic Edge-LLM"
links to faculty papers were written by an AI tool and are not checked in this repo. Agros already uses the same idea
(rules decide, the model explains), but cite our files, not the note.
