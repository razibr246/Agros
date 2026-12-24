# Agros: three-minute judging demo

**Competition:** CloudCamp Congress AI Builder · **Domain:** AgriSphere AI · **Challenge:** Climate Smart Farming
**Project:** Agros · **Live application:** https://agroscongress.vercel.app · **Repository:** https://github.com/razibr246/Agros

One farmer, one field, one decision. Each step below names the judging criterion it earns marks on; do not add a
step that does not. The farmer and field are samples, not real participants or a field trial; say so once, early.

## The one sentence (say it first, word for word)

> "In 25 years of NASA data the Rabi cold, heat and rain have all moved, but farmers still pick the crop and the
> sowing day by habit. Agros tells one farmer, for one field, what to plant, when, and why, and her agriculture
> officer checks it before anything is sent."

## Before going on stage (same day)

1. `npm run check:deploy` and open https://agroscongress.vercel.app/api/health: `"ok": true` and `"rateLimitReady": true`.
   Production limits the AI with Upstash, or, without it, with the Postgres counter table (`api/_rateLimit.js`).
   If `ok` is false, the AI steps (Chakra, crop doctor) will fail: run them from the local build and say so on screen.
2. Google's free tier gives 20 Gemini 4 Hydrogen requests a day for each project. Practise early, and use a paid key on the
   day; when Hydrogen is used up, Flash-Lite answers. Ask Chakra the exact question you will use on stage once, on the stage phone, and keep that answer on screen
   as a fallback screenshot.
3. Load every page in the script once online, so the service worker has them for the offline step.
4. Put the phone in airplane mode once and walk the offline step.
5. The plans/messages boards return HTTP 503 in production on purpose (no server-side auth yet): the officer step
   uses the triage page and the signed receipt, not an online message exchange.

| Time | Screen and action | Criterion | What to say (English; Bangla narration in the recording) |
| --- | --- | --- | --- |
| 0:00–0:15 | `/`: the climate section, scene moving between a dry and a wet Rabi season | Impact | The one sentence above. |
| 0:15–0:35 | `/`: live strip. Point at today's real forecast and Rahima's risk chip; flip **April heat at flowering** and point at the "Simulated" marks | Ethics · Technical | "Real forecast, sample farmer. This switch is a simulation, and every number it changes says so." |
| 0:35–1:05 | **Open this farm** (Gowainghat, Rahima) → `/farmer/plan`: pick **less water**; show KEEP / ADJUST / SHIFT, tested against 25 seasons, with the rule that decided it | Innovation | "Five crops, three sowing dates, 25 seasons of NASA weather, her soil, water and prices. The answer comes with the rule that decided it." |
| 1:05–1:35 | Chakra (header button): ask the rehearsed question in Bangla, for example "এবার সেচ কবে দেব?" Point at the source chips under the answer | Technical · Ethics | "The AI only words the answer. Every number it writes is checked against the calculation; if one does not match, it is asked again or repaired. 24 of 24 test answers passed." |
| 1:35–1:55 | `/docs`, "Make the AI wrong": tap **A wrong date**, then **A spray dose**; let the judge type their own mistake. Then `/farmer/doctor`: an unclear leaf photo → "not sure", sent to the officer | Ethics | "This is the same check every answer goes through. A wrong date never reaches her. And when a photo is unclear, it says so and sends it to the officer." |
| 1:55–2:20 | `/officer/triage`: farms worst first; open one SMS draft, show the Bangla part counter, tap **Reviewed**; then `/verify` shows the signed receipt as authentic | Impact · Ethics | "Nothing goes out in the office's name until the officer reads it. Every message is signed, and anyone can check it." |
| 2:20–2:35 | Airplane mode on, reload the plan: it still opens. Show the SMS page with a 70-character Bangla part | Scalability | "It runs on the phone from saved data, and answers by SMS on a basic phone." |
| 2:35–2:55 | `/business`: move the "AI answers" slider once; point at the taka per farmer, then at the four growth gates. The NRB member's contribution in one line | Business · NRB | "Farmers never pay. One AI answer costs us between 33 paisa and 1 taka 57, measured. A farmer costs about 11 to 35 taka a season. The office pays only after we show it saved time." Say the letter of intent's real status, signed or not. |
| 2:55–3:00 | Project name and the live URL | Presentation | "Agros. One field, one season, one honest answer." |

**In late December** most sample farmers get Boro rice with a January date, marked as a modest fit, because the better
crops' sowing days have passed. That is the honest answer for the day; say so. The guided tours open only from the
compass button, so no dialog covers the first screen. The Demo button in the header runs the same six steps, 30 seconds each.

## Questions to expect (answers in `docs/JUDGE_QA.md`)

- *Has a farmer used it in a season?* No field trial yet; testing sessions are in `docs/USER_TESTING.md`.
- *Who checked the crop rules?* The Dhamrai Upazila Agriculture Officer, rule by rule by phone on 12 November
  (team-reported, `docs/REVIEW_LOG.md`); the office's received stamp of 13 December is on `/team`.
- *What does it cost to run?* Tk 0.33 to 1.57 an AI answer, measured; SMS is extra; the rest runs in the browser from
  public data (`/business`).
- *Is it fair to every farmer?* Bangla and English come out equal; crops do not (rice photos 5 of 11 right first time).
  We publish that, and a weak answer goes to the officer.
- *Is the soil measured?* No, it is a SoilGrids estimate unless the farmer enters a soil test.

## Recording notes

- Clear Bangla narration with readable English subtitles; dataset names and source labels visible.
- Only screens and numbers from the checked live version. Remove any claim that cannot be verified on screen or in
  `docs/EVIDENCE.md`. Say "team-reported" for the reviews, never "validated".
- No invented testimonials, outcomes, carbon earnings or savings figures. The home page's ROI calculator is a
  modeled estimate and must be called one if shown.
- Leave the URL on screen at the end and check it again just before submission.
