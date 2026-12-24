# Ethical AI in Agros

What keeps the AI in Agros honest, safe and accountable, each item with the code and test that enforce it. Nothing
here is a policy that only exists on paper: if a row has no file, it is not claimed.

| Principle | What Agros does | Enforced in | Test |
| --- | --- | --- | --- |
| Human in charge | The Chakra agent may only *propose* actions; anything sent in the office's name needs an officer's tap, in every mode | `src/engine/chakra.js` (permission policy, hash-chained audit log), `api/agent.js` | `chakra.test.js` |
| No invented numbers | Every AI answer is checked against the app data it was given (rules such as `G1_UNGROUNDED_NUMBER`, `G2_UNGROUNDED_DATE` for a wrong sowing day, `R1_RAIN_OFFSET`, `R3_OWN_DOSE`); a failing answer is asked for once more, and a sentence whose figure or date is still wrong is taken out before it is sent. Try it on `/docs` | `src/engine/replyCheck.js`, `replyDates.js` | `replyCheck.test.js`, `replyDates.test.js` |
| No invented sources | A citation must be a passage retrieved for that turn, else `C1_UNKNOWN_CITATION`; passages are a source's own words with page and URL | `replyCheck.js`, `src/data/knowledge/passages.js` | `replyCheck.test.js` |
| Say "not sure" | Photo models name a problem only above a fixed confidence cut; below it the photo goes to the officer | `src/engine/answerGate.js`, `src/engine/doctorModel.js` (`CUT`) | `answerGate.test.js`, `doctorModel.test.js` |
| No doses from AI | Pesticide and fertiliser doses come only from DAE/BARI text copied exactly; the farmer's update never gives a dose | `replyCheck.js` (`R3_OWN_DOSE`), `src/engine/farmerUpdate.js` | `replyCheck.test.js`, `farmerUpdate.test.js` |
| Consent before recording | A call note cannot record until the farmer's consent is logged; the audio is never stored, only its SHA-256 hash | `src/engine/callnote.js` (`canRecord`, `verifyCallNote`) | `callnote.test.js` |
| Amounts must be heard | A call note keeps an amount only when its quoted words are in the transcript (`CN1_`–`CN3_`) | `callnote.js` | `callnote.test.js` |
| Privacy in aggregates | The office sees a union's farmer reports only when at least `MIN_CELL` (5) farms reported, with no names or notes | `src/engine/farmerUpdate.js` | `farmerUpdate.test.js` |
| No ownership claims | Land-application statuses never imply ownership; a neighbour's agree/dispute is evidence about the shared bund only | `src/engine/landApplication.js` | `landApplication.test.js` |
| Real vs sample, labelled | Every number carries a tag saying what produced it (satellite, station, model, record, rule, AI, demo) | `src/engine/provenance.js`, `<Tags>` in the UI | — |
| Equal service, measured | The gap between languages, crops and places is measured and published, including where Agros is weak | `scripts/eval/fairness.mjs`, `docs/evidence/fairness.json`, shown at `/business` | `npm run eval:fairness` |
| SMS only from the office | A message goes out only from a signed-in, active officer who approved that text; the audit log keeps a hash of the text, never a phone number | `api/_sms.js` | `api/sms.test.js` |
| Abuse limits | AI endpoints are rate-limited and fail closed in production; demo boards return 503 on hosted builds until real auth exists | `api/_rateLimit.js`, `api/_runtime.js` | `api/*.test.js` |
| Agent threats | Prompt injection, tool misuse and data exfiltration paths are written down with their mitigations | `docs/AGENTIC_THREAT_MODEL.md` | — |

## Bias: what was measured on 23 December 2026

| Group | Result | What Agros does about it |
| --- | --- | --- |
| Language | Live answers passing the check: Bangla 12/12, English 12/12; median 2.8 s and 3.0 s. Right passage in the top three on held-out questions: Bangla 9/10, English 23/25 | No gap seen, but 12 questions a language would miss a small one |
| Crop | First guess of the phone photo models on web photos they never saw: mustard 33/34, potato 10/11, mango 33/39, maize 23/33, eggplant 8/12, tomato 25/47, wheat 26/53, banana 12/25, **rice 5/11** | Not equal. Rice, the main crop, is among the weakest: the answer stays "may be", shows no spray and goes to the officer; the learning loop retrains the weakest crop once it has 60 new photos |
| Crop check | The check that stops a photo of another crop wrongly stopped 15 of 34 mustard photos | Known fault, not fixed yet |
| Place | Seven upazilas in seven divisions have their own data; none in Mymensingh | Listed as a gap; a new upazila is a data run |
| Person | **Not measured:** women and men, people who do not read, age, farm size, regional speech | The next `/testkit` sessions must include at least two women and two people who read little |

Source: `docs/evidence/fairness.json` (`npm run eval:fairness -- --photos`).

## Known limits, said plainly

- The on-phone tomato model scores 99% on lab photos but 58% on 69 field photos (sure on 25, right on 21); on 7 web
  photos it was right 2 times and sure once, wrongly. It is shown only with that record, and below the cut it defers.
- No farmer has used Agros in a field trial yet; see `docs/USER_TESTING.md`.
- Crop rules were reviewed by one upazila agriculture officer by phone (team-reported, `docs/REVIEW_LOG.md`), not by a
  panel.
