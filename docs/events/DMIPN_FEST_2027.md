# Agros at Dr. M. I. Patwari National FEST 2027 (Project Showcasing)

**Event:** Dr. M. I. Patwari National FEST 2027 · Dhaka International University (Satarkul, Dhaka)
**Segment:** Project Showcasing 2027 (`https://dmipn-fest-2027.diucpc.com/contests/project-showcasing-2027/`)
**Registration closes:** 31 December 2026, 11:59 PM BST (initial entry free; `BDT 1,500` after selection for the 10 onsite slots)
**Event dates:** 23–24 January 2027 (Schedule: Day 2, 9:00 AM–1:00 PM; verify venue `Room 502, BECL Building` vs `STC 1st Flool` with coordinators after selection)
**Team size:** 1–3 members (prize pool `BDT 16,000`: 1st `8,000`, 2nd `5,000`, 3rd `3,000`)

## Judge alignment (from official fest page)

| Judge specialty on fest page | What to show live in Agros |
| --- | --- |
| Computer Vision + IoT | Offline ONNX ConvNeXt-Tiny Crop Doctor (`0` auto-confirm below 95% field precision) + `/officer/devices` (8 designs, Wokwi firmware, fail-closed valve/grain simulators, Hyper-Local Field Digital Twin) |
| AI / ML / Data Science | 25-season NASA POWER replay corrected to BMD normals, Sentinel-1 radar transplanting, FAO-56 water balance, ICBM 10-year soil carbon, honest harvest model metrics in `docs/EVIDENCE.md` |
| LLM / Multimodal / Trustworthy AI | Chakra Agent guarded by `replyCheck.js` (`24/24` live answers, `32/32` DG-Eval, `17/17` red-line blocked), officer approval gate before anything leaves in the office's name |
| NLP / Explainable AI (XAI) | Every recommendation shows KEEP/ADJUST/SHIFT, the deciding rule, close-call sensitivity, and exact source badges (`SAT`, `STATION`, `MODEL`, `RECORD`, `RULE`, `AI`, `SAMPLE`) |

## 5-minute onsite demo plan (+ 3-minute Q&A)

1. **0:00–0:45 — One field, one decision (`/` → `/farmer/plan`):** Open one sample farmer's field, show 25-season NASA replay, KEEP/ADJUST/SHIFT and the rule that decided it.
2. **0:45–1:45 — Trustworthy AI (`Chakra` + `/docs` "Make the AI wrong"):** Let a judge enter a wrong date or pesticide dose; show `replyCheck.js` blocking it before it reaches the farmer.
3. **1:45–2:45 — Offline Edge Vision (`/farmer/doctor`):** Switch to airplane mode, run the tomato model offline, explain why uncertain photos go to the officer.
4. **2:45–4:00 — Hybrid Field Digital Twin & Safety (`/officer/devices`):** Show satellite-vs-sensor deltas (`computeFieldTwin`), fail-closed paddy valve & grain store guard, and union outbreak cluster watch (`clusterOutbreakAlerts`, strictly human-approved). If the ESP32 bench prototype is built before 23 Jan 2027, stream a real signed reading into `/api/sensors`.
5. **4:00–5:00 — Cost & Officer Approval (`/officer/triage`, `/business`):** Show Bangla SMS part counter, officer approval gate, and measured AI cost (`BDT 0.33–1.57` per answer).

## Onsite hardware checklist (honest scope before 23 Jan 2027)

- Do **not** fly a drone indoors at the showcase venue.
- Build **one** safe, bench-mounted ESP32 prototype (field station or grain store guard) powered by a certified 5 V USB supply / protected pack (no loose lithium cells).
- Test `api/sensors` signature + monotonic counter live before leaving for campus.
- Keep a recorded 90-second fallback video + cached offline PWA on the demo phone in case venue Wi-Fi drops.
