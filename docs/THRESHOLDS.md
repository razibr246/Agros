# Thresholds and rules for agronomic review

Every threshold and rule the app uses to judge a crop, a date or a risk, with its basis. Most are **starting values**
from general agronomy, chosen to be reasonable and stated openly; none has yet been reviewed by an agriculture
officer. Please check each line, correct it where local experience or a BARI/BRRI/DAE guide says otherwise, and sign
the last column. The values live in `src/engine/crops.js` (crop rules), `src/engine/decision.js` (decision),
`src/engine/glut.js` (harvest glut), `scripts/build/build_aman_radar.mjs` (radar) and `scripts/onset/onset.mjs`
(rain onset).

"Consistent with" means the value agrees with the named source's general guidance; the exact number (a day count, a
window) is still our choice.

## Weather rules per crop (the 25-season backtest)

A season counts as unsafe for a crop and planting date if its rule is broken in that season's NASA POWER weather.
Days are counted from planting or transplanting.

| Crop | Rule | Window (days after planting) | Basis | Reviewed by |
| --- | --- | --- | --- | --- |
| Boro rice | 3 or more days with Tmax ≥ 36 °C during flowering cause empty grains (was 35 °C; set on the Dhamrai UAO's review, 12 Nov 2026) | 75–95 | Consistent with IRRI: spikelet sterility above 35 °C at anthesis (Yoshida 1981, *Fundamentals of Rice Crop Science*) | |
| Tomato | One day with ≥ 50 mm rain can rot the seedlings | 0–15 | Assumption | |
| Tomato | 5 or more days with Tmax ≥ 32 °C while fruit sets make flowers drop | 40–95 | Consistent with Sato, Peet & Thomas (2000), *Plant Cell Environ.* 23: fruit set fails under chronic mild heat (around 32 °C days) | |
| Wheat | 5 or more days with Tmax ≥ 32 °C while grain fills shrivel the grain | 85–115 | Consistent with Farooq et al. (2011), *Crit. Rev. Plant Sci.* 30, on terminal heat stress in wheat | |
| Lentil | One day with ≥ 40 mm rain at flowering knocks the flowers off | 55–85 | Assumption | |
| Lentil | 4 or more rainy days (≥ 5 mm) at flowering bring Stemphylium blight | 55–85 | Assumption; humid, wet weather at flowering favours Stemphylium blight (to confirm against BARI pulse guidance) | |
| Mustard | One day with ≥ 30 mm rain at flowering damages flowers and pods | 35–55 | Assumption | |
| Mung bean (rotation) | 3 or more days with Tmax ≥ 40 °C at flowering make flowers drop | 30–50 | Assumption | |
| Mung bean (rotation) | One day with ≥ 40 mm rain while pods ripen rots them | 50–65 | Assumption | |
| Sesame (rotation) | One day with ≥ 50 mm rain waterlogs the seedlings | 0–30 | Assumption | |
| Sesame (rotation) | One day with ≥ 60 mm rain while capsules ripen lodges the crop and shatters seed | 70–90 | Assumption | |
| Jute (rotation) | Less than 50 mm rain in total means it must be irrigated | 0–30 | Assumption | |
| Aus rice (rotation) | 3 or more days with Tmax ≥ 35 °C at flowering cause empty grains | 70–90 | As Boro (Yoshida 1981) | |

**Boro's flowering-heat limit (reviewed 12 November 2026).** At the old 35 °C the rule crossed in 13 of 13 seasons
2013–2025 at Godagari, 11 at Dacope and 10 at Dhamrai (station-corrected), yet Boro is the main crop there. The
Dhamrai Upazila Agriculture Officer advised 36 °C (`docs/REVIEW_LOG.md`); it now crosses in 11, 9 and 7. It still
warns more often than the crop fails, and the hindcast of real disasters (`docs/EVIDENCE.md`) shows a three-day
count does not single out the bad heat years well; this stays open. A season "counting as unsafe" here means a limit was crossed, not that the crop was lost.

The farmer plan also shows how the advice changes at 35 °C or 37 °C for 3 days, or 35 °C for 5 days
(`BORO_HEAT_SENSITIVITIES` in `src/engine/crops.js`). Questions for the reviewer are listed at the end of `docs/REVIEW_LOG.md`.

## Planting dates, duration and soil

The usual date is tested, and so are two weeks earlier and two weeks later (the planting band). A sowing day that
has already gone is not offered; when all three have gone for a crop, its latest stays in the list marked late and
ranks after every crop that can still be sown on time.

| Crop | Usual planting / transplanting | Days to harvest | Water need | Soil pH suited | Basis | Reviewed by |
| --- | --- | --- | --- | --- | --- | --- |
| Boro rice | 15 January (transplant) | 115 | High | 5.0–7.0 | Date consistent with BRRI's mid-January to early February transplanting; the rest assumption | |
| Tomato | 15 November (transplant) | 80 | Medium | 6.0–7.0 | Date consistent with BARI's October–November transplanting; the rest assumption | |
| Wheat | 20 November | 115 | Low–medium | 6.0–7.5 | Date consistent with the 15–30 November optimum sowing (BARI / Wheat Research Centre); the rest assumption | |
| Lentil | 5 November | 105 | Low | 6.0–8.0 | Date consistent with BARI's late October – mid November sowing; the rest assumption | |
| Mustard | 1 November | 85 | Low | 5.5–7.5 | Date consistent with BARI's late October – November sowing; the rest assumption | |
| Planting band | Usual date, −14 days, +14 days | — | — | — | Assumption (design choice) | |
| Well-drained crops (tomato, wheat, lentil, mustard) | Penalised on soil whose drainage is "poor" | — | — | — | Drainage class derived from the SoilGrids WRB soil group (`scripts/build/build_soil.py`); assumption | |

Yields are FAOSTAT 2024 national averages (real data), not thresholds.

## The keep / adjust / shift decision

| Rule | Value | Basis | Reviewed by |
| --- | --- | --- | --- |
| Score weights (climate, water, soil, profit, rotation, glut, earliness) | 0.30, 0.20, 0.15, 0.15, 0.10, 0.10, 0; the farmer's priorities multiply them, then they are rescaled to sum to 1 | Assumption (design choice) | |
| SHIFT | Another crop's best option scores at least 15 points above the usual crop's best | Assumption | |
| ADJUST | The usual crop at another date scores at least 10 points above its usual date | Assumption | |
| KEEP with caution | The usual crop at its usual date scores under 60 | Assumption | |

## Harvest glut (price-drop risk)

| Rule | Value | Basis | Reviewed by |
| --- | --- | --- | --- |
| Price-dip months | Months whose DAM farm-gate price is usually 10% or more below normal | Real data (DAM price history in `price_seasons.json`); the 10% cut-off is an assumption | |
| High-supply week | Planned harvest in a week above 1.3 × the normal weekly supply | Assumption | |
| Week risk | High: high supply in a dip month. Medium: high supply, or above-normal supply in a dip month | Assumption | |
| Plan risk | High if at least half the harvest falls in High weeks; Medium if at least 20% does, or half falls in High or Medium weeks | Assumption | |
| Normal crop shares (boro, tomato, wheat, lentil, mustard) | 0.35, 0.35, 0.10, 0.08, 0.12 | Assumption, to be replaced by DAE upazila crop statistics | |
| Tomato planting slots | 25 Oct – 7 Nov, 8–21 Nov, 22 Nov – 5 Dec, 6–19 Dec | Assumption | |

## Rain onset and Aman planting (radar)

| Rule | Value | Basis | Reviewed by |
| --- | --- | --- | --- |
| Rain onset | First day from 15 May starting a 5-day spell of at least the place's mean June–September 5-day rain (3+ rainy days), no 10-day window under 5 mm in the next 30 days, and at least half a monsoon month's rain in those 30 days | In the family of Stern et al. (1981) and Moron & Robertson (2014); start day from Han et al. (2024). Checked against BMD station-based onsets on 22 Oct 2026: within a week at Rajshahi, Barishal and Dinajpur (docs/RADAR.md) | |
| Transplanting detected | Sentinel-1 VH falls at least 3 dB, then rises at least 4 dB within 45 days | Assumption, in line with published Sentinel-1 rice-mapping methods | |
| Upazila date | Given only when at least 6 of 36 sample fields show transplanting | Assumption | |
| On time | Within ±7 days of the upazila's 2017–2025 median (about one radar revisit) | Assumption | |
| Drought: monsoon SPI | −1 or below = moderately to extremely dry | WMO SPI classes (McKee et al. 1993; WMO SPI User Guide 2012) | |
| Drought: rain before transplanting | Under half of normal in the 30 days before | Assumption | |
| Drought: dry spell while tillering | 15 or more consecutive days under 1 mm | Assumption | |
| Heat at flowering | Days at 35 °C or more | As Boro (Yoshida 1981) | |
| Heavy and very heavy rain | 44 mm or more, and 89 mm or more, in a day (June–September) | Bangladesh Meteorological Department rainfall classes | |
| Cold at flowering | Days with mean temperature below 20 °C | Consistent with BRRI's cold-injury guidance for rice at booting and flowering | |

## Infiltration (`ksatOf`, `infiltrationChange` in `src/engine/fieldwater.js`)

How fast rain soaks in is the saturated hydraulic conductivity of Saxton & Rawls (2006), eqs. 3–5 and 16, in mm/h,
from the field's SoilGrids sand, clay and organic matter (or the farmer's soil test). Field Future shows each
rotation's ten-year change, taking organic matter to move in proportion to its modelled soil carbon. Known limits: the
equations ignore structure and compaction, so the plough pan under puddled rice (which slows water far more below
15 cm) is not counted, and they hold only to 8% organic matter.

## Spraying weather (`src/engine/spray.js`)

Each daylight hour (6:00–18:00) of the next two days with daylight, from the live Open-Meteo forecast, is marked
"good", "take care" or "not now" before a pesticide, fungicide or foliar feed goes on (Today and the crop doctor).
The product label always decides; this only reads the weather.

| Rule | Good | Take care | Not now | Source |
| --- | --- | --- | --- | --- |
| Wind at 10 m | 3–15 km/h | under 3 km/h (still air, possible inversion) | over 15 km/h (drift) | GRDC "Managing spray drift"; Ontario OMAFA "Pesticide drift from ground applications" |
| Delta T (air minus wet-bulb, Stull 2011) | 2–8 °C | 8–10 °C (use coarse drops), under 2 °C (run-off) | over 10 °C (drops evaporate) | GRDC |
| Rain chance, this hour and the next 4 | under 30% | 30–49% | 50% or more (washed off) | Common label rain-fast advice; the label's own rain-fast time overrides |

A good window is two or more good hours in a row; the longest (then earliest) is named. Known limits: the forecast
wind is at 10 m over a 9–11 km grid cell, not at boom height in the field; the 4-hour rain window is a single rule
for products whose rain-fast times range from under an hour to a day.

## What a reviewer should send back

For each line: agree, or the corrected value with its source (a BARI/BRRI/DAE guide, a crop calendar, local
experience), and your name and post in "Reviewed by". Corrections go into the files named at the top; the tests
(`npm test`) show if a change breaks anything.

## Farmer constraints (assumptions for local review)

The farmer says what they have to work with (`/farmer/plan`, "What you have to work with"; `src/engine/constraints.js`).
A crop that cannot work without a missing resource leaves the plan and Field Future; one that only gets harder is
flagged. Water access is not here: it is the field's irrigation source, which the plan already reads. None of these
has been checked locally, except the power-tiller and labour rules, reviewed by the Dhamrai UAO on 12 November 2026.

| Constraint | Crop | Effect | Why (assumption) |
| --- | --- | --- | --- |
| No power tiller, none to hire | Mustard | Flagged first | Must go in by about 25 November; late mustard pushes the Boro after it into the April–May heat (Dhamrai UAO, 12 Nov 2026) |
| No power tiller, none to hire | Wheat | Flagged | Needs a ploughed seedbed soon after the Aman harvest, and threshing (was "left out"; changed on the same review) |
| No power tiller, none to hire | Boro | Flagged | Puddling by oxen or by hand is possible but heavy work |
| Labour short | Tomato | Left out | Staking, regular watering and many pickings |
| Labour short | Jute | Left out | Many hands to cut, ret and strip the fibre |
| Labour short | Boro | Flagged | Many hands at transplanting and harvest |
| Labour short | Mungbean | Flagged | Picked in several rounds |
| No vegetable market nearby | Tomato | Left out | Spoils fast; cannot be sold at a fair price far away |
| No water to ret jute | Jute | Left out | The stalks must soak for weeks to free the fibre |

## When the field lies bare

`src/engine/fieldcalendar.js` lays each rotation year's Rabi crop, Kharif-1 crop and T. Aman on the calendar, from
the same sowing and harvest dates Field Future uses (T. Aman on the upazila's radar-measured transplanting day where
it exists, 120 days to harvest). A day between a harvest and the next sowing counts as **bare**, or as **under straw**
when the rotation keeps its straw. The strip under each strategy shows the twelve months from November and the bare
days a year (averaged over a two-year cycle). It assumes the crops go in on those dates; seedbeds, weeds and
volunteer growth are not counted.

## Two-week field plan (Today page, `src/engine/irrigationPlan.js`, `src/engine/heatWatch.js`)

| Value | Setting | Source / status |
|---|---|---|
| Forecast length | 16 days from Open-Meteo (its maximum); the plan uses 14 | Open-Meteo API limit |
| Rain-outcome weights (as forecast / half / none) | days 1–3: 0.60 / 0.25 / 0.15; days 4–7: 0.40 / 0.30 / 0.30; days 8+: 0.25 / 0.35 / 0.40 | Assumption: forecast rain skill falls with lead time; to be fitted to Open-Meteo hindcasts at BMD stations |
| Cost of one irrigation (pump hire, labour) | 8 mm-equivalent | Assumption |
| Water missing after the last planned day | owed at the pump cost, plus one trip if below the stress point | Rule (23 Dec 2026): before it, water missing at the end looked free and the plan watered days too early |
| Cost of 1 mm the crop goes short ((1 − Ks)·Kc·ET₀) | 15 × the cost of 1 mm pumped | Assumption from FAO-33 (Ky ≈ 1): wheat ≈ 3.5 t/ha over ≈ 300 mm seasonal ET ≈ 12 kg/ha per mm ≈ Tk 450/ha, against ≈ Tk 30/ha to pump 1 mm from a shallow tube well |
| Urea top-dress: heavy rain | 20 mm or more on the day and the next two, or 5 mm on the day itself | Assumption; urea on the surface before heavy rain washes off or leaches (to confirm against BARC Fertilizer Recommendation Guide 2018) |
| Heat watch | The crop heat rules above (Boro 36 °C × 3 days at days 75–95, wheat, tomato, mung, Aus) applied to the forecast; "near" = one hot day short, or a hot day within 3 days before the window | Same sources as the crop rules |
| Heat-watch advice | Water before the heat, irrigate late afternoon/evening, no midday spraying, tell the SAAO | General practice, not a crop-specific dose |
| Warm nights (rice: Boro, Aus, Aman; `src/engine/nightHeat.js`) | Forecast night lows (Open-Meteo daily minimum) against the same dates' normal low at the place (NASA POWER 2001–2025, station-corrected); mean anomaly ≥ 2 °C = warm, 1–2 °C = a little warm, under 1 °C = normal; needs 5+ forecast nights on or after planting | Levels are assumptions (two different products, so under ~1 °C may be the products). Context only: Peng et al. (2004), *PNAS* 101: 9971–9975, about 10% less dry-season rice yield per 1 °C of season-mean night low at IRRI; a slope, not a cut-off, so no yield loss is computed. A fixed "nights above 25 °C" rule was not used: no source, and Bakerganj's normal mid-April night is already 25.4 °C |

## One hazard list per field (`src/engine/hazards.js`)

The field's hazards in one list, built from the rules above and the live 16-day forecast. Most limits are borrowed,
not new: heat from the crop's own rules (`crops.js`, first table), rain, heat-wave and cold-wave classes from BMD
(`weatherRisk.js` `BMD`), water from the FAO-56 balance (`fieldwater.js`, readily available water `RAW`). The new
ones are listed here.

| Hazard | Rule | Basis | Reviewed by |
| --- | --- | --- | --- |
| Heat at flowering | The crop's own heat rule breached in the forecast → high; one day short, or hot days just before the window → medium | `crops.js` rules (first table) via `heatWatch.js` | |
| Cold | Forecast minimum ≤ 10 °C for Boro or tomato → medium; < 8 °C → high (moderate and severe cold wave) | BMD cold-wave classes (`weatherRisk.js`) | |
| Heavy rain / flood | A forecast day ≥ 44 mm → medium, ≥ 89 mm → high; one level higher on a haor field | BMD rainfall classes; the haor step-up is an assumption (early flash floods on haor Boro, e.g. Gowainghat, The Daily Star, 5 Apr 2017) | |
| Water shortage | The FAO-56 balance reaches the readily available water (RAW) on a forecast day → medium; already past it → high | FAO-56 (`fieldwater.js`) | |
| Salinity | Soil test EC 4–8 dS/m → medium (saline), ≥ 8 dS/m → high (strongly saline) | Saline soil above 4 dS/m: US Salinity Laboratory (1954), USDA Agriculture Handbook 60; 8 dS/m: "strongly saline" in the usual soil-salinity classes. Only a soil test sets it; no place default (Dacope's salinity could not be confirmed from a readable source, 27 Nov 2026) | |
| No drying (AWD off) | A Boro field that is saline (EC ≥ 4 dS/m) or marked as in a haor keeps 2–5 cm of water all season | Assumption, from the SMART-A blueprint (IRRI caution on AWD in saline soils and deep haor basins; not yet checked against IRRI/BRRI text) | |
| Late planting | Planted 21 days or more after the crop's usual date → medium (the hot or flood months move closer to flowering and harvest) | Assumption | |
| River flood | GloFAS 30-day forecast flow at the upazila's river cell ≥ that cell's own 90th percentile of daily flow since 1997 → medium; ≥ the median of its yearly highest flows (the 2-year return level) → high; one level higher on a haor field. Flow (m³/s) is never compared with danger levels (metres). Not checked in tidal upazilas (Dacope, Bakerganj) or where no cell carries a river (median flow under 25 m³/s, an assumption); a river under 100 m³/s median is checked but marked "small river, less reliable" (assumption). Points to BWDB FFWC (ffwc.gov.bd) and the 1090 warning line | 90th percentile: the plan's rule; 2-year return level: the usual GloFAS reporting threshold. Both from the cell's own simulated history (`riverFlood.js`, `scripts/fetch/glofas.mjs`) | |
| Haor flash flood (`haorWatch`, Gowainghat and fields marked haor) | Forecast rain over the wettest two days in a row at Cherrapunji or Dawki, up to 3 days ahead: ≥ 60 mm → medium, ≥ 120 mm → high; or the river check above → high. A forecast that could not be fetched is "not checked", never safe. No gauge and no radar is read; the practice flood in the demo control is marked Simulated | Assumption: the rain steps and the two points are the app's own and have not been checked against past flash floods | |

## Farmer home and impact (`src/engine/farmerHome.js`)

| What | Value | Basis | |
|---|---|---|---|
| Pump cost | Tk 30 per hectare per mm pumped | Assumption, shallow tube well (the same figure as the irrigation plan's cost ratio above) | |
| Water saved | The two-week plan's pumped water against watering every 7 days, over the plan's days; 1 mm over 1 ha = 10 m³ | Model estimate from `irrigationPlan.js` | |
| Paddy methane, flooded | 0.85 kg CH₄/ha/day × the crop's days (Boro 115), no straw ploughed in | IPCC 2019 Refinement, Vol. 4 Table 5.11A (as `soilfuture.js` CH4) | |
| AWD methane cut | 45% (IPCC 2019 scaling factor 0.55) to 48% (2006 IPCC method) | `soilfuture.js` CH4.sfw; CCAFS/IRRI 2014 p. 2 (`ccafs2014-awd-methane`) | |
| N₂O offset | 15–20% of the methane gain | CCAFS/IRRI 2014 (`ccafs2014-n2o`) | |
| Range shown | low = 45% × (1 − 0.20), high = 48% × (1 − 0.15); Boro only, never where AWD is off (saline or haor) | Projection, not a measurement | |
| Warned ahead | A hazard counts once its date has come, if the app first showed it at least 1 day before | The app's own log on this phone (`hazardLog`); it does not record whether the hazard happened | |

## Officer triage and the public demo (`src/engine/triage.js`, `src/engine/demoPlaces.js`)

| What | Value | Basis | |
|---|---|---|---|
| Triage forecast | Open-Meteo 16 days at each union centre, shared by its farms | One call per union; a field may differ from its union centre | |
| Ranking | worst severity, then number of high risks, then number of risks, then soonest | Same hazard rules as the farmer's own list (`hazards.js`) | |
| Group to message | 2 or more farms with the same hazard in one union | Rule | |
| SMS part limit | Bangla (Unicode): 70 characters in one part, 67 a part when split; English (GSM-7): 160, 153 when split | GSM 03.38 / 3GPP TS 23.040 concatenated SMS | |
| River flood outlook | flow ≥ the cell's 90th percentile = high; ≥ its 2-year level = may flood | GloFAS v4 history since 1997 at that cell | |
| April heat demo | "today" = Boro planting + 72 days (3 days before the day-75 heat window); window days 1–3 set to the limit + 0.5, 1.2, 2.0 °C; other days capped 1 °C under the limit | SIMULATED, never a forecast; each changed number is labelled | |

## Farmer's update (`src/engine/farmerUpdate.js`, rule version FU-1.0)

| Rule | Threshold | Source | Note |
|---|---|---|---|
| Forecast freshness | fresh ≤ 6 h old, delayed ≤ 24 h (or any saved offline copy), stale after | Assumption | A stale or missing forecast never raises a warning on its own |
| Dry week | last 7 days' rain at or below the lower quarter of the same 7 days in 25 NASA POWER seasons (≥ 10 usable) | NASA POWER record, this app | A week that is nearly always dry is "usual", not "below" |
| No real rain coming | under 5 mm over the next 3 days | Assumption | |
| Heavy-rain day | ≥ 44 mm in a day, in the next 3 days | BMD heavy-rain class | Used with a "waterlogged" report |
| Urea before rain | ≥ 20 mm over the day and the next two | Same as the two-week plan's top-dress rule | |
| Weak crop | "slow" or "poor" | Farmer's report | |
| Office view | a union shows numbers only with ≥ 5 different farms in 7 days | Small-cell suppression, assumption | |

## Photo check before the crop doctor (`src/engine/photoQuality.js`, page `/farmer/guardian`)

Measured on the phone on a copy shrunk to 320 px on its long edge; the photo is not sent anywhere for this check. All
limits are this app's assumptions, set with `node scripts/build/photo_quality_calibrate.mjs` (macOS `sips`) on the 23
field photos in `src/assets/images/` and box-blurred copies of them: on 4 Dec 2026 every original passed (none
"retake"), and every copy blurred with a 3 px radius was "retake". They say whether a photo is clear enough to look
at, never what disease it shows.

| Measure | Retake | Warn | Note |
|---|---|---|---|
| Mean luma (Rec. 601) | < 45 or > 235 | < 70 or > 215 | |
| Share of pixels near black (< 16) or white (> 245) | > 35% | > 15% | |
| Focus: variance of the 4-neighbour Laplacian, mean of the 3 sharpest of 16 tiles | < 100 | < 300 | Pech-Pacheco et al. (2000), ICPR. Tiles, so a sharp leaf on a soft background passes |
| Plant pixels (excess green 2G−R−B > 20, or leaf yellow/brown) | | < 5% | Woebbecke et al. (1995), *Trans. ASAE* 38(1): 259–269 |
| Shorter side of the original | < 240 px | < 480 px | |

Disease weather on the same page uses the rules above (`weatherRisk.js`: Hutton for late blight on tomato and potato,
the wheat-blast rule in February–March); rice has no sourced weather rule in the app, so none is shown.

## National exchange (`src/engine/exchange.js`, simulation `src/engine/exchangeSim.js`)

| Value | Setting | Source or reason |
|---|---|---|
| Truck rate | $0.095 per ton-km (range $0.06–0.12), Tk 122.032/$ | World Bank 2020, p. 69; ADB TA 59189-001, p. 9 |
| Truck speed | 19 km/h (40 km/h free-flow shown beside it) | World Bank 2020, p. 73 (GPS data) |
| Truck size | 7 t | World Bank 2020, p. 69 |
| Tomato keeping time | 7 days from harvest (listing time) | Nasrin et al. 2008 |
| Perishable trip limit | the drive may use at most half of the keeping time left; checked at request, accept and dispatch, and a waiting request that fails it expires | rule: leave time to sell on arrival |
| Request waiting | 24 h, then it expires and frees its tons | rule |
| Listing life | 7 days without the office reconfirming | rule |
| Road access | straight line from headquarters to the nearest mapped road × 1.3; over 15 km = no truck route | rule (local roads are not mapped) |
| National plan | min-cost max-flow each morning: every kilo moved scores Tk 100/kg, then the margin per kg, plus Tk 0.5/kg per day the deficit waited (up to 7); each deficit looks at its 8 nearest reachable surpluses | rule |

Simulation assumptions (all invented, for comparing versions only): four crops with harvest months; 12–25% of
offices grow a surplus and 5–10% run short of each; an office posts on 6% (surplus) / 5% (deficit) of in-season
days; officers open the exchange on 70% of days and 4% of absences last 3–10 days; 4% a day a surplus office sells
part of its stock without updating the listing; 6 hartal days; 25 road closures of 3–10 days in the last quarter;
trip speed 0.6–1.4 × 19 km/h. Results are SIMULATED, never field evidence.

## Grain drying (paddy, `engine/grainDrying.js`)

- Equilibrium moisture of rough rice from Table D of University of Arkansas FSA-1074 (US long-grain rice, bilinear
  interpolation; humidity above 90 % is beyond the table and treated as "will not dry"). Not measured on Bangladeshi
  varieties: shown as `MODEL`.
- Target 12 % wet basis: FSA-1074 Table 1, rough rice, short-term storage in warm weather (BRRI's sun-drying advice is
  also 12 %).
- Drying hours: 09:00 to 16:59, EMC at or below the target, chance of rain under 30 %. A day is good with 5 or more
  such hours, fair with 3 or 4, and poor with fewer or when any daylight hour's rain chance reaches 60 %. The window
  is the first run of 2 or more good or fair days. The 30 %, 60 %, 5 h and 3 h limits are the app's own rules (`RULE`).

## Safe-harvest passport (`engine/safeHarvest.js`)

- Safe day = latest spray date + that product's pre-harvest interval (PHI), typed by the farmer from the label. The
  app supplies no PHI. A PHI above 120 days is refused as a likely typing slip. Farmer-reported (`OWN`), never a
  residue test.

## Machine hire and straw value

- Machine costs are scaled linearly by area from the per-hectare study figures; 1 bigha = 33 decimal (Islam & Kabir
  2017). A quote is "within/above/below" the 2017 survey range; no combine range exists, so combines are not judged.
- Straw value = nutrient content x the fertiliser grade (urea 46% N, TSP 46% P2O5, MoP 60% K2O) x the subsidised price.
  It is the straw's content, not a dose cut: the next crop does not get all of it in one season.

## Live truck tracking and trip messages (`engine/truckTracking.js`, `engine/tripTalk.js`)

Design choices of Agros, not cited standards; change them here and in `TRACK` together.

| Rule | Value |
|---|---|
| Reject a GPS fix | accuracy worse than 250 m, older than the last fix, or a jump faster than 100 km/h |
| Progress | snapped to the road route; never moves back on jitter under 0.3 km; held while off route |
| Off route | more than 1 km from the route on 2 fixes in a row |
| Stopped | per-fix speed under 3 km/h for 10 minutes or more |
| Status | live under 90 s since the last fix, stale under 10 min, lost after |
| ETA | km left ÷ a blend of the truck's own speed (EWMA) and 19 km/h (World Bank 2020, `exchange.js`), weighted by km covered / 20; shown ±25% |
| Alerts | first fix, halfway, near (10 km left), arrived (0.5 km), off route, back on route; each once |
| Messages | 1–280 characters or a quick message; any 6-digit run matching the delivery code is refused; open from driver assigned to 24 h after the trip ends |


## The live trip map (`engine/localRoads.js`, `tripRoute.js`, `onTheWay.js`, `liveTrip.js`, `townShape.js`)

| What | Value | Kind |
|---|---|---|
| Way between two places | main roads on the OSM graph, village roads from the map tiles at each end; village roads alone under 9 km when they are not over 1.25 × the main way | rule |
| Cost of a small road | minor 1.1, service lane 1.4, earth track 2, unpaved × 1.4; footpaths never | assumption |
| Road ends that meet | within 4 m (5 m at the side of another road); a place may lie up to 1.2 km from a road | rule; the rest is drawn dashed, never as a road |
| Turn told to the driver | a main-road junction where the way bends 35° or more, or the road's number changes | rule |
| Beside the road | pump 0.25 km, hospital and police 0.4 km, town 2.5 km; the next 12 km | rule; names from OpenStreetMap |
| Sample driver's way to the pickup | played faster so it takes about 40 s; the page says how much | demo |
| Two phones | sent every 4 s, read every 3 s, at most 12 s of movement guessed ahead of a fix; deleted on stop, at the trip's end and after 24 h | rule (`api/_track.js`) |
| House heights | OSM's where given, otherwise guessed from the outline's size; walls, roofs, windows and trees are drawn | drawn, said on the page |

## Truck trips: vehicle, pickup day and freshness (`src/engine/truckBooking.js`, `src/engine/tripPlus.js`)

| Rule | Value | Source |
|---|---|---|
| Vehicle class suggested by weight | auto/van up to 500 kg, pickup up to 1.5 t, truck above | Assumption (usual loads); a driver's own capacity still decides the match |
| Fare for a pickup or auto/van | none shown; the customer names a price | No cited rate in our sources; only the truck rate (World Bank 2020) is cited |
| Book ahead | up to 14 days | Rule (the forecast covers 16 days) |
| Wet pickup day | rain ≥ 10 mm or chance ≥ 70% | Assumption |
| Watch pickup day (keep a tarpaulin) | chance ≥ 40% or rain ≥ 2 mm | Assumption |
| Freshness | the trip may use at most half of the crop's keeping time | `PERISHABLE_SHARE_LIMIT` and `KEEPS_HOURS` in `exchange.js` (tomato only) |
| Pickup PIN | 4 digits; the driver needs it to mark the crop loaded | Rule (as a ride app's trip PIN) |
| Emergency number | 999 | Bangladesh national emergency service |

## Agros Bot on Telegram (`src/engine/farmReport.js`, `scripts/bot/telegram_bot.mjs`)

| Rule | Value | Source |
|---|---|---|
| First report | 2 hours after the farmer joins | Rule (the owner's choice) |
| Daily report | 08:00 in Dhaka, at least 12 hours after the last one | Rule |
| Look for new risks | every 3 hours, never 21:00–06:00 | Rule |
| Same warning again | after 3 days, or sooner if it got worse | Rule |
| Questions, photos | 15 and 6 a day per farmer; voice up to 60 s | Rule (keeps the AI keys within their limits) |
| Photo suspects shown | likelihood 0.3 or more, at most two; one name alone only when `cropDoctor.js` does not abstain | Assumption; not measured in the field |
| Site and job faults | site: 2 misses in a row (15 min apart); data refresh late after 36 h | Rule |

## Accounts, codes and the sign-up agent (`api/_accounts.js`, `api/_otp.js`, `src/engine/signupAgent.js`)

| Rule | Value | Source |
|---|---|---|
| Wrong passwords | 5 lock the account for 15 minutes | Rule |
| One-time code | 5 minutes, 5 tries; 3 codes in 10 minutes and 8 a day for one number; 300 a day in all (`OTP_DAILY_MAX`) | Rule (SMS costs money) |
| Per internet address | sign-up 40/h, codes 60/h, code checks 200/h, sign-in 60 in 15 min, password reset 10/h, appoint 60/h | Assumption: one address is often a whole mobile cell or office |
| Very large plot | over 3,300 decimals (about 100 bigha) is sent back to check the unit | Assumption |

## Admin portal (`src/engine/national.js`)

| Rule | Value | Source |
|---|---|---|
| Normal | mean of 2017–2025 for the same NASA POWER cell | Data check, 24 Dec 2026: the country median of June–September rain steps from about 1,260 mm (2001–2015) to 1,750 mm (2017–2025) |
| Low / high monsoon rain | under 80% / over 120% of normal | Assumption |
| Unusual spring heat | hottest March–May day at least 1.5 °C over normal | Assumption |
| Rice yield grew slowly | main-season mean of 2007–2016 less than 25% above 1981–1990 | Assumption |
| Yield change in percent | left out when the first ten years average under 0.5 t/ha | Rule |
| Queue too old | an account waiting over 3 days | Rule |

## The story of a field (`src/engine/fieldStory.js`, 24 Dec 2026)

| Rule | Value | Why |
|---|---|---|
| A crop stands / is young / the ground is bare | NDVI 0.45 and over / 0.30–0.45 / under 0.30 | The app's own choice, from the bare and full-cover ends of the season curves in `fieldwatch.js`; not a published limit |
| Water on the field | open water on 40% of it, or NDVI under 0.2 with NDWI over 0.05 | The same water signs as `fieldwatch.js` |
| Which crop | this winter's fit and last winter's fit on the same field, multiplied with weights: last winter weighs 0.8 when this winter's green runs within 0.10 NDVI of the same dates a year ago, 0.5 within 0.18, else 0.2; a pattern that has no crop in the ground counts a tenth on a green field | Few clear passes exist early in winter; last winter's whole curve is the stronger evidence |
| "Likely" / "probably" / not named | 50% and over / 30–50% / under 30% (then the two likeliest are named if together they reach 50%) | An estimate from space, never a field visit |
| Growing since | the last pass with NDVI under 0.30, up to 150 days back | Almost bare ground; tiny seedlings look the same, so it is never called the sowing date |

## The watchman (`src/engine/watchman.js`)

Rules of this app, not agronomy: every one is an assumption, to be set with the office in a pilot.

| Rule | Value |
|---|---|
| Time to answer before the office is told it was not done | 24 h (high), 48 h (medium) |
| A case answered "done" is not opened again for | 3 days, unless it got worse |
| A satellite picture opens a case only when it is at most | 12 days old |
| An empty field is asked about | 7 to 45 days after Boro's usual planting day (15 January, `crops.js`), only with no crop told |
| In the app, an unconfirmed plan goes to the officer | 7 days after its planting day |

## GPS during a solar storm

A warning from Kp 7 up (NOAA G3: "intermittent satellite navigation ... problems may occur"). It stays 12 hours after a Kp 7 reading, 24 after Kp 8 and 72 after Kp 9: our own choice, following NOAA's "for hours" and "for days". Kp is a figure for the whole Earth, not measured in Bangladesh; trees, walls and the phone itself also spoil GPS, which the ± metres on the page show.
