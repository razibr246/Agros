# Agros: three-minute judging demo

**Competition:** CloudCamp Congress AI Builder · **Domain:** AgriSphere AI · **Challenge:** Climate Smart Farming  
**Project:** Agros  
**Live application:** https://agroscongress.vercel.app
**Repository:** https://github.com/razibr246/Agros

Use this timing only if it matches the event's submission rules. Rehearse on the actual device and deployment before
recording. The farmer and field shown are samples, not real participants or a field trial.

## Before recording

- Open the live application and confirm the exact screens and numbers shown in the recording.
- Run `npm run check:deploy` the same day. On 3 December 2026 the live site was public and its pages loaded, but the
  AI endpoints (Chakra Agent, crop doctor, voice, call notes) returned "not configured": production needs a Gemini
  key **and** an Upstash/Vercel KV rate-limit store on the `agroscongress` project. Until both are set, do not show the
  AI on the live site; record it from the local build (`npm run dev`, keys in `.env.local`) and say so on screen.
- The plans/messages boards return HTTP 503 in production on purpose (no server-side auth yet). Do not promise or
  demonstrate an online farmer-to-officer message exchange; use only a tested local demo for that flow and label it.
- Do not describe GRACE regional water-storage estimates as measurements of a well or field groundwater level.
- Reviews are team-reported (`docs/REVIEW_LOG.md`): on 4 November the Dhamrai agriculture officer said the app was
  okay (the rules he checked were not recorded); on 12 November the Dhamrai UAO went through the rules one by one by
  phone (Boro flowering heat moved to 36 °C). Say "team-reported", not independent validation. SoilGrids is a model
  estimate, not a soil test.
- Confirm the event's permitted video length and format in its participant portal.

| Time | Screen and action | Bangla narration | English subtitle |
| --- | --- | --- | --- |
| 0:00–0:20 | `/`: the live strip (Godagari, Gowainghat, Dacope). Point at today's date and the risk chips; switch on **April heat at flowering** and point at the "Simulated" marks. | এগুলো তিন জায়গার আজকের আসল পূর্বাভাস, নমুনা কৃষকের বোরো জমির নিয়মে চালানো। এই সুইচটি এপ্রিলের গরমের একটি অনুকরণ; বদলানো প্রতিটি সংখ্যায় "অনুকরণ" লেখা থাকে। | Today's real forecast at three places, run through a sample farmer's Boro rules. This switch is a simulation of April heat; every number it changes is marked Simulated. |
| 0:20–0:45 | Tap **Open this farm** on Gowainghat (Rahima, haor). Show the risk lights and the first action card; point at a source label. | রহিমা নমুনা কৃষক, জমিটি হাওরে। ঝুঁকির আলো আর করণীয় কার্ড একই হিসাব থেকে; প্রতিটি সংখ্যার পাশে লেখা আছে সেটি কোথা থেকে এসেছে। এলাকার মডেল তথ্য জমির সরাসরি মাপ নয়। | Rahima is a sample farmer on a haor field. The risk lights and action cards come from the same calculation; each number says where it came from. Area model data is not a measurement of this field. |
| 0:45–1:15 | `/farmer/plan`: at the priorities step pick **less water**, then show the decision: KEEP / ADJUST / SHIFT, tested against 25 seasons, with the crop rule that decided it. | কৃষক নিজের অগ্রাধিকার বেছে নেন—এখানে কম পানি। সিদ্ধান্তটি ২৫ মৌসুমের আবহাওয়ায় যাচাই করা, আর কোন ফসল-নিয়মে এটি এল তা লেখা থাকে। | The farmer chooses a priority, here less water. The decision is tested against 25 seasons of weather, and the crop rule behind it is shown. |
| 1:15–1:40 | `/farmer/signals` → **Compare rotations**: as now, the best rotation and the next alternative, side by side on irrigation water, ten-year soil carbon and heat risk. | এখন যেমন চাষ, সেরা ফসলচক্র আর পরের বিকল্প পাশাপাশি: সেচের পানি, দশ বছরে মাটির জৈব কার্বন, গরমে ক্ষতির ঝুঁকি। এগুলো মডেলের হিসাব, মাঠে মাপা নয়। | As now, the best rotation and the next alternative side by side: irrigation water, soil carbon over ten years, heat risk. These are model estimates, not field measurements. |
| 1:40–2:05 | `/farmer/signals` → **Risk and uncertainty**: move the warming slider to +2 °C and rain to −20 %; show irrigation and safe seasons change. | একই ফসল, সাম্প্রতিক ১৩ মৌসুমের আসল আবহাওয়া। তাপমাত্রা বা বৃষ্টি বদলালে সেচ আর নিরাপদ মৌসুম কতটা বদলায়—এটি "যদি হয়" হিসাব, পূর্বাভাস নয়। | Same crop, 13 recent seasons of real weather. Change the temperature or rain and see irrigation and safe seasons move. A what-if, not a forecast. |
| 2:05–2:30 | `/officer/triage`: farms worst first, filter by a hazard, the river flood panel, then one SMS draft: show the part counter and the **Reviewed: save in demo** button. | কর্মকর্তা দেখেন কোন জমি আগে দেখতে হবে, আর নদীর প্রবাহ তার নিজের ইতিহাসের তুলনায় কেমন। বার্তার খসড়া তৈরি হয়, কিন্তু কর্মকর্তা পড়ে চাপ না দিলে অফিসের নামে কিছুই যায় না। | The officer sees which farms to visit first and how the river compares with its own record. A message is drafted, but nothing goes out in the office's name until an officer reads it and taps. |
| 2:30–2:55 | `docs/EVIDENCE.md` (or a slide copied from it): the measured checks, then the review status. | প্রতিটি পরীক্ষার সংখ্যা রিপোজিটরির স্ক্রিপ্ট থেকে আসে। দল জানিয়েছে, ১২ নভেম্বর ধামরাইয়ের উপজেলা কৃষি কর্মকর্তা ফোনে নিয়মগুলো একটি একটি করে দেখেছেন, আর বোরোর তাপসীমা ৩৬ ডিগ্রিতে বদলেছে। এটি দলের দেওয়া তথ্য, স্বাধীন যাচাই নয়। | Every check's number comes from a script in the repository. The team reports that on 12 November the Dhamrai Upazila Agriculture Officer went through the rules one by one by phone, and Boro's heat limit moved to 36 °C. Team-reported, not independent validation. |
| 2:55–3:00 | End on project name and the live URL, agroscongress.vercel.app. | Agros—মহাকাশের তথ্যকে কৃষকের সিদ্ধান্তে কাজে লাগানোর একটি প্রোটোটাইপ; স্থানীয় যাচাই এখনো দরকার। | Agros: a prototype using Earth-observation data to support farm decisions, with local validation still needed. |

## Recording notes

- Use clear Bangla narration with readable English subtitles; keep dataset names, scale and provenance visible.
- Use only screenshots and numbers from the checked live version. Remove any claim that cannot be verified on screen
  or in the cited project evidence.
- Do not use fabricated team roles, farmer testimonials, test outcomes, carbon-credit earnings or savings figures.
- Leave the project URL visible at the end and check it again immediately before submission.
