# Judging videos: one farmer, one field, one decision

- **Challenge:** Field Shift: Adapting Farms with NASA Data · **Project:** Agros · **Team:** BRM AstraX
- **Live site:** https://agroscongress.vercel.app · **Code:** https://github.com/razibr246/Agros
- **Local judging video:** 240 seconds, due 13 November 2026, 6:30 PM. **Global video:** 30 seconds, due 14 November,
  12:00 PM. Check both times in the participant portal.

> **Record of the November videos.** These scripts were written for the 13–14 November deadlines, when the app still
> had the Field Future page (`/farmer/future`, its 40-future check) and the other-country pages; both were removed on
> 27 November 2026. For Congress Day use [DEMO_SCRIPT.md](DEMO_SCRIPT.md), which follows the current pages; the
> ten-year rotation comparison is now on `/farmer/signals`.

Both videos tell one story: Rahim, a sample farmer in Godagari on the Barind, grows Boro on a field that is drying
out. Agros shows him whether to keep it, what ten years of each rotation would do to his soil and water,
and whether the answer holds in the 2040s. Everything else in the app (the games, the other countries, AR and VR)
is left out, or gets one sentence at the end.

## Rules for both videos

- **Burned-in English subtitles** for every word spoken in Bangla.
- **No faces or voices of anyone under 18.** If a child appears in a field shot, cut it.
- **Name each NASA dataset on screen as it appears**, in a lower-third: *NASA POWER*, *GPM IMERG*, *NEX-GDDP-CMIP6*,
  *MODIS*, *GRACE*.
- **Read every number off the live screen** and say it as the screen shows it. Do not add a number that is not on
  the screen. `[read from screen]` below marks where.
- Say that Rahim and his field are **samples**; the weather, soil estimate, prices and yields are real data.
- Credit any third-party photo or music on the closing card.
- Do not say: validated, field-proven, fully offline, Tier 2, a test count other than the one in
  `docs/SUBMISSION.md`, or anything about a usability score.

## The 240-second video

| Time | Part | Screen | Narration (Bangla, with English subtitle) |
| --- | --- | --- | --- |
| 0:00–0:20 | **Who** | Team on camera or the team card; then the home page | "We are BRM AstraX from Barishal. Agros helps a Bangladeshi farmer decide what to plant, field by field, with NASA data." |
| 0:20–0:45 | **Why** | Home page, "The weather is not what it used to be": the four NASA POWER cards. Lower-third: *NASA POWER, 2001–2025* | "Farmers plant by their grandparents' calendar. But in 25 years of NASA POWER data, cold nights, hot days and Rabi rain have all moved: [read the two changes from screen]. One wrong crop costs a season." |
| 0:45–1:05 | **Why** (water) | Field Future water card for Godagari; GRACE line. Lower-third: *NASA GRACE (regional, approximate)* | "On the Barind, Boro takes the most water. NASA GRACE shows the water stored under this region falling about 9 cm a decade; it is a regional figure, not a well." |
| 1:05–1:35 | **What** (this season) | `/farmer/plan` for Rahim: the answer card and score ring. Tap **Why?** | "For this field the app replays five Rabi crops at three sowing dates through 25 seasons of NASA weather, with the soil estimate and Rahim's priorities. Its answer: [read crop and date]. Here is why: [read the top reason]." |
| 1:35–2:10 | **What** (ten years) | `/farmer/future`: the strategies side by side; point at each one's water and its bare-months strip | "Then it runs every rotation on this field for ten years. Against Boro as now, the best one uses about a quarter less irrigation, [read: 1,053 → 783 m³ a bigha], and the field lies bare [read: 20] days a year instead of [read: 130]. Soil carbon is the ICBM model; water is FAO-56." |
| 2:10–2:35 | **What** (the 2040s) | The 40-future check. Lower-third: *NASA NEX-GDDP-CMIP6, 8 models* | "Will it still hold? We re-run it in eight NASA climate models for the 2040s, each with five real yield years: 40 futures. The soil ends better than Boro as now in [read: all 40] of them." |
| 2:35–2:40 | **What** (the farmer's limits) | `/farmer/plan`, priorities step: tap "Labour: short" | "And it only suggests what this farmer can manage: no labour, no tomato." |
| 2:40–2:55 | **What** (the officer) | `/officer`: the area alert and one request | "The upazila agriculture officer sees the same numbers, gets an alert when several farmers report the same problem, and approves every reply before it is sent." |
| 2:55–3:20 | **So what** | The source labels on a number; the **Data** section of `/` | "Every number says where it came from: satellite, station, model, record, rule, AI or sample. Where the data is weak, the app says so." |
| 3:20–3:45 | **Next** | `docs/SUBMISSION.md` plan, or a slide | "Next: a recorded test with farmers and officers, a local officer's review of the crop rules starting with Boro's heat limit, and soil tests on ten fields. The same engine works anywhere NASA POWER and SoilGrids reach." |
| 3:45–4:00 | **Close** | Closing card: project name, live link, team, NASA data used, credits | "Agros. The right crop, at the right time." |

Optional, one sentence only, inside "Next": "The same pages already run for sample farms in eight more countries."

## The 30-second video

| Time | Screen | Words (spoken or on screen, with English subtitles) |
| --- | --- | --- |
| 0:00–0:05 | Cracked Barind field, then the home page | "Bangladesh's farmers plant by an old calendar. The weather has changed." |
| 0:05–0:12 | `/farmer/plan` on a phone: the answer card | "Agros replays 25 years of NASA weather for one field and says what to plant, and when." |
| 0:12–0:22 | `/farmer/future`: the water figure and the bare-months strip, then the 40-future line | "A quarter less irrigation, 110 fewer bare days a year, and the soil ends better in all 40 NASA climate futures." [check each figure against the screen] |
| 0:22–0:27 | Dataset names: NASA POWER, GPM IMERG, NEX-GDDP-CMIP6, GRACE, MODIS | "Built on NASA data, in Bangla, for farmers and their officers." |
| 0:27–0:30 | Closing card | "Agros · BRM AstraX · agroscongress.vercel.app" |

## Recording

1. Use the live site, signed in as the sample farmer Rahim (Godagari), on a phone-sized window for the farmer screens.
2. Record each row as its own clip (OBS Studio or the phone's screen recorder); narrate afterwards.
3. Before exporting, check every on-screen number against the live site once more; if a number has changed, re-read it.
4. Export 1080p, burn in the English subtitles, and upload as YouTube **Unlisted**. Open the link in a private
   window before pasting it into the project page.
