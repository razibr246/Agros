# Data sources

Every dataset AgroVision uses, whether it is real or sample, where it comes from and where the app uses it.
All files are committed, so the Vercel build needs no network access or credentials. In the app every number carries
a tag: **NASA/real data**, **rule** (our calculation or threshold), **AI**, or **sample/demo**.

"Real" means downloaded from the named source, unchanged except for the processing described in the build script.
"Sample" means made up for the demonstration and labelled so in the interface.

## Climate and rain (NASA)

| Dataset | Real/Sample | Source | URL | Date fetched | Used where |
| --- | --- | --- | --- | --- | --- |
| `src/data/climate/climate_godagari.json`: daily T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M, ALLSKY_SFC_SW_DWN, 1 Oct 2000 – 9 Nov 2026, at 24.4667 N, 88.3306 E | Real | NASA POWER daily point API v2.10, community AG | https://power.larc.nasa.gov/api/temporal/daily/point (exact requests in the file's `provenance.url` and `rainUrl`; rain is fetched a year at a time and checked against IMERG) | 2026-11-13 | Season planner, KEEP/ADJUST/SHIFT decision and 25-season backtest, harvest timing, voice answers, officer pages (Godagari) |
| `src/data/climate/climate_dhamrai.json`: same parameters at 23.93 N, 90.14 E | Real | NASA POWER daily point API v2.10, community AG | as above | 2026-11-13 | Same, for Dhamrai |
| IMERG rain in all seven climate files (`prec_imerg`) | Real | NASA/JAXA GPM IMERG daily (IMERG_PRECTOT, UTC days) served by NASA POWER | https://power.larc.nasa.gov/docs/ | 2026-11-13 | Cross-check of POWER rain; rain-onset dates |
| `src/data/climate/climate_{sitakunda,dacope,bakerganj,gangachara,gowainghat}.json` | Real | NASA POWER (T2M_MAX, T2M_MIN, PRECTOTCORR, IMERG_PRECTOT) | as above | 2026-11-13 | The five other division farmers in the app and the game |
| `src/data/radar/onset_<upazila>.json` (the seven app upazilas): rain-onset date per year, 2001–2026, with trend | Real data, our rule | Computed by `scripts/onset/onset.mjs` from the IMERG and POWER rain above | — | 2026-10-21 (Godagari and Dhamrai 2026-10-28) | `/officer/radar` "Rain onset" card, officer voice "radar" answer. The rule is an assumption (docs/RADAR.md) |
| `src/data/climate/cmip6_deltas.json`: future temperature and rain change per upazila | Real | NASA NEX-GDDP-CMIP6 v2.0 (Thrasher et al. 2022), NCCS THREDDS | https://www.nccs.nasa.gov/services/data-collections/land-based-products/nex-gddp-cmip6 | 2026-10-19 | Field future: climate-change panel, every rotation's 2040s, and the eight-model robustness test (each model on its own) |
| `src/data/water/soil_wetness.json`: monthly GWETROOT (root zone) and GWETTOP (surface) soil wetness, 0–1, 2001–2026 (2026 observations available through September) at each of the seven upazila centres | Real | NASA POWER monthly point API (community AG), from NASA GMAO MERRA-2 | https://power.larc.nasa.gov/api/temporal/monthly/point (`scripts/fetch/soil-wetness.mjs`) | 2026-11-13 | Field future "Soil water": Rabi-season (Nov–Mar) wetness per season, before against now, Mann–Kendall trend |
| `src/data/land/land_sat.json`: monthly NDVI (MODIS Terra, MOD13C2 family; Aqua MYD13C2 from Dec 2026, Terra having ended on 1 Dec 2026) and daytime land surface temperature (MODIS Terra, MOD11C3 family, °C; Aqua from Dec 2026), Jan 2001 – Oct 2026; land evaporation (NASA GMAO MERRA-2, mm a day), Jan 2001 – Aug 2026, at the seven upazila centres | Real | NASA GIBS WMS colour-mapped layers turned back into values with each layer’s published colour map; median of 3×3 pixels (0.05°) | https://nasa-gibs.github.io/gibs-api-docs/ (`npm run fetch:land`) | 2026-11-06 | Field Future “From space”: the year’s green cycle and leanest months, each Rabi’s greenness against the area’s trend (stress years), March–May ground heat then and now, evaporation |
| `src/data/land/field_terrain.json`: height, relief (field minus the mean 500 m round it), slope (a least-squares plane through 25 points out to 500 m) and spread (how far the two models disagree) at each of the 19 registered fields | Real | NASA SRTM 1 arc-second (SRTMGL1) and NASA/METI ASTER GDEM v3, both about 30 m, averaged, via Open Topo Data | https://www.opentopodata.org/ (`npm run fetch:terrain`) | 2026-10-29 | Field risks and strategy briefs: waterlogging and erosion for local review. Both models see crop and tree tops with metres of error; a hollow is named only when deeper than half the models’ disagreement |
| `src/data/land/field_ndvi.json`: each registered field’s own NDVI, January–February of every year since 2001 | Real | NASA MODIS Terra MOD13Q1 v6.1 (250 m, 16-day) to 2026, Aqua MYD13Q1 v6.1 from 2027 (Terra ended 1 Dec 2026; each refresh also fetches the years after the last one on file), ORNL DAAC MODIS web service: one grid per upazila per year, each field’s pixel picked out (MODIS sinusoidal); each month keeps its highest composite | https://modis.ornl.gov/data/modis_webservice.html (`npm run fetch:fields-ndvi`) | 2026-10-29 | Field risks: this field’s own stressed Rabi seasons and its greenness against the area. A 250 m pixel is about 15 bigha: the field and its near neighbours |
| `src/data/land/field_landsat.json`: each registered field’s Rabi NDVI a generation ago, December–March of the Landsat WELD epochs 1984–86, 1988–91 and 1998–2001 | Real | NASA/USGS Web-Enabled Landsat Data (WELD) global monthly NDVI, 30 m, via NASA GIBS (`Landsat_WELD_NDVI_Global_Monthly`); colour-mapped tiles decoded to the nearest colour-map stop (0.03 NDVI apart), median of 3×3 pixels; Landsat and MODIS are different sensors and scales, so only the direction of change is compared | `scripts/fetch/landsat-fields.mjs` |
| `src/data/models/stress_model.json`: machine-learning models of Rabi greenness and stressed seasons, with their scores on seasons they never saw | Rule (trained on real data) | Trained by `scripts/build/train_stress_model.mjs` on NASA POWER weather and GWETROOT soil wetness and MODIS greenness; validation leave-one-season-out | `npm run train:stress` |
| `src/data/water/glofas_history.json`: daily river discharge (m³/s) since 1 Jan 1997 (the API returns nothing earlier, although its docs say 1984) at each upazila's river cell; `src/data/water/glofas_cells.json`: the cell, its levels (median, 90th and 99th percentiles, 2-year return level) and whether the flood check applies | Real (model) | Copernicus EMS GloFAS v4 (seamless: consolidated reanalysis, then forecast), 0.05° (~5 km), via the Open-Meteo flood API. Cell: the largest 2021–2023 median flow among the cells inside the upazila box. Tidal upazilas (Dacope, Bakerganj) and places with no river cell are marked not applicable | https://open-meteo.com/en/docs/flood-api (`npm run fetch:glofas`, daily in `scripts/refresh-data.sh`) | 2026-12-02 | River flood hazard (`engine/hazards.js` via `engine/riverFlood.js`). The live 30-day forecast is fetched in the browser at the saved cell and not stored. A simulated flow, not a measured river level |
| `src/data/water/water_sat.json`: GRACE/GRACE-FO water stored on and under the land (monthly, cm against 2004–2009, 2002–2022) and SMAP L4 root-zone soil moisture (m³/m³, sampled on the 8th and 22nd since April 2015; November 2026 has the available 8th only), at the seven upazilas | Real | NASA GIBS WMS layers GRACE_Tellus_Liquid_Water_Equivalent_Thickness_Mascon_CRI and SMAP_L4_Analyzed_Root_Zone_Soil_Moisture; pixel colours turned back into values with each layer's GIBS colour map | https://nasa-gibs.github.io/gibs-api-docs/ (`scripts/fetch/gibs-water.mjs`) | 2026-11-13 | Field future "Soil water" page. GRACE cells are ~300 km and the GIBS scale stops at ±30 cm |
| `src/data/radar/onset_validation.json`: this app's onset and the same-rule IMERG onset against BMD station-based mean onsets | Real data, published values | Han et al. 2024, Climatic Change 177:77 (BMD rain 1981–2017); Stiller-Reeve et al. 2015; Ahmed & Karmakar 1993 | https://doi.org/10.1007/s10584-024-03736-z (`scripts/onset/compare_bmd.mjs`) | 2026-10-22 | Ropon Radar "Checked against BMD"; docs/RADAR.md |
| IPCC 2019 Refinement, Vol. 4 Ch. 5, Tier 1 rice methane (South Asia factor 0.85 kg CH₄/ha/day; water-regime and straw scaling factors); IPCC AR6 GWP100 of 27 for non-fossil methane | Published method | IPCC | https://www.ipcc-nggip.iges.or.jp/public/2019rf/vol4.html | 2026-10-22 | Field future "Climate account" (`climateLedger` in `src/engine/soilfuture.js`) |
| `src/data/climate/stories_climate.json` | Real | NASA POWER + IMERG + ISRIC SoilGrids for the story upazilas | as above | 2026-10-19 | Climate stories pages |
| `src/data/climate/station_normals.json` | Real | NOAA NCEI / WMO Climate Normals 1991–2020 for the nearest BMD stations | https://www.ncei.noaa.gov/products/wmo-climate-normals | 2026-10 | Corrects POWER temperatures to the nearest station before use (`stationCorrect` in `src/engine/climate.js`) |
| Last ~80 days of weather (not stored) | Real | NASA POWER, called live from the browser; falls back to the files above | as above | live | "This season so far" |
| HLS 30 m satellite photos (not stored) | Real | NASA GIBS WMTS, `HLS_S30_Nadir_BRDF_Adjusted_Reflectance` | https://nasa-gibs.github.io/gibs-api-docs/ | live | Field map photos |
| `public/trends/{grace,smap,green}/<year>.png` and `meta.json`: the Trends map's yearly fields over 19.2–31.8° N, 66.5–97.5° E (GRACE 2003–2022 at 0.25°, SMAP 2016–2026 at 0.1°, MODIS Rabi 2001–2026 at 0.05°), Web Mercator | Real | NASA GIBS WMS `GRACE_Tellus_Liquid_Water_Equivalent_Thickness_Mascon_CRI` (monthly; yearly mean, 8+ months, cm against 2004–2009), `SMAP_L4_Analyzed_Root_Zone_Soil_Moisture` (8th and 22nd of each month; yearly mean with 10+ months against each pixel's own mean, %), `MODIS_Terra_L3_NDVI_Monthly`, then `MODIS_Aqua_L3_NDVI_Monthly` after Nov 2026 (December–March mean against each pixel's own linear trend, z; Rabi NDVI under 0.15 left blank); pixels turned back into values with each layer's GIBS colour map, as for the points | https://nasa-gibs.github.io/gibs-api-docs/ (`npm run fetch:trend-fields`) | 2026-11-11 | Science "Trends" map, under the points. GRACE mascons are about 3° (300 km) blocks: the field shows regions, not fields |
| `public/textures/earth/{day,night,clouds}.jpg`: whole-Earth pictures, 4096×2048 (clouds 2048×1024), and `meta.json` (cloud day) | Real | NASA GIBS WMS global images: `BlueMarble_NextGeneration` (day), `VIIRS_Black_Marble` (2016 night lights), `VIIRS_NOAA20_CorrectedReflectance_TrueColor` for one day (clouds; the globe shader keeps only bright colourless pixels, and drops Blue Marble ice) | https://nasa-gibs.github.io/gibs-api-docs/ (`npm run fetch:earth`) | 2026-11-11 (clouds of 2026-11-09) | Science page satellite simulator globe. A picture, not data the engine reads |

## Radar, satellites and land

| Dataset | Real/Sample | Source | URL | Date fetched | Used where |
| --- | --- | --- | --- | --- | --- |
| `src/data/radar/aman_radar.json`, `public/aman/<upazila>.json`: Aman transplanting date per season (2017–2026) on 36 sample fields per upazila; June–July rain 2001–2026 and its trend | Real | Copernicus Sentinel-1 RTC (Microsoft Planetary Computer); NASA/JAXA GPM IMERG via NASA POWER; Esri/Impact Observatory land cover | https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc | 2026-10-19 (through 2026-10-17) | `/officer/radar`, officer voice "radar" answer, Home |
| `src/data/radar/aman_hazards.json`: drought, heat, flood and cold indices per upazila (SPI, dry spells, heavy-rain days, Rx5day, sample fields under water on radar) | Real data, WMO/agronomic rules | IMERG via POWER; Sentinel-1 | as above | 2026-10-19 | `/officer/radar` hazards section |
| `src/data/fields/field_watch.json`: NDVI and water readings for each registered field | Real | Copernicus Sentinel-2 L2A, 10 m (Microsoft Planetary Computer) | https://planetarycomputer.microsoft.com/dataset/sentinel-2-l2a | 2026-10-19 | Field watch on farmer and officer pages |
| `src/data/geo/*_boundary.json`, `*_places.json` | Real | geoBoundaries gbOpen BGD ADM3/ADM4 (BBS / OCHA ROAP 2020, CC BY 3.0 IGO); GeoNames (CC BY 4.0) | https://www.geoboundaries.org, https://download.geonames.org/export/dump/ | 2026-10-18/19 | All maps, union lists, demo farm placement |
| `src/data/geo/*_landcover.json` and maps | Real | Esri / Impact Observatory / Microsoft Sentinel-2 10 m land cover (CC BY 4.0) | https://livingatlas.arcgis.com/landcover/ | 2026-10-19 | Upazila land-use panels, sample-field selection |
| `src/data/region/sedac.json`: each upazila's population density class, share of land below 10 m, cropland share | Real | NASA SEDAC GPW v4.11 population density 2020, LECZ v3 urban and rural land below 10 m, Global Agricultural Lands croplands 2000 (Ramankutty et al. 2008), read through NASA GIBS WMS inside each BBS/OCHA upazila boundary (`scripts/fetch/sedac.mjs`) | https://sedac.ciesin.columbia.edu, https://nasa-gibs.github.io/gibs-api-docs/ | 2026-10-24 | Home "Who it is for" |
| `src/data/region/census.json`: people per upazila; farm households in Bangladesh | Real | BBS Population and Housing Census 2022 (via City Population); BBS Agriculture Census 2019 final report (via The Financial Express) | https://www.citypopulation.de/en/bangladesh/admin/ | 2026-10-24 | Home "Who it is for", submission |
| `src/data/media/nasa_images.json`, `src/assets/images/nasa/`: four photographs of Bangladesh with NASA's credits | Real | NASA Image and Video Library: sts066-92-013, iss070e005997, iss063e107090 (NASA JSC), PIA26282 (NASA/METI/AIST/Japan Space Systems, U.S./Japan ASTER Science Team) (`scripts/photos/nasa_images.py`) | https://images.nasa.gov | 2026-10-24 | Home "Bangladesh through NASA's eyes" |
| `src/data/geo/bangladesh_crops.json` | Real | BBS Yearbook of Agricultural Statistics 2023 (district rice), FAOSTAT 2024, geoBoundaries ADM2 | https://bbs.gov.bd, https://www.fao.org/faostat | 2026-10-19 | National crop map |
| `public/radar/` (Ropon Radar prototype, Rangpur) | **Sample (synthetic)** | Seeded random data (mulberry32, seed 42) | — | — | Only behind the "synthetic demo" link in the radar page's method notes; not used for any number in the app |

## Soil

| Dataset | Real/Sample | Source | URL | Date fetched | Used where |
| --- | --- | --- | --- | --- | --- |
| The farmer's own soil test (`soilTests` in the saved state; not a file): pH, organic matter %, total N %, SRDI land type and test date, typed in from an SRDI or other lab report | Real when the report is real (hand-entered; checked for typing slips, `src/engine/soiltest.js`) | The farmer's lab report | — | entered by the user | Replaces SoilGrids pH, organic matter and N for that field in every calculation; the SRDI land type picks the fertiliser row; the estimate is shown beside it on My field |
| `src/data/soil/soil_godagari.json`, `soil_dhamrai.json` (and the five other upazilas): pH, organic carbon/matter, total N, texture, CEC, bulk density, WRB soil group per union | Real (model estimate, not a soil test) | ISRIC SoilGrids 2.0, 250 m, thickness-weighted 0–30 cm (CC BY 4.0) | https://soilgrids.org | 2026-10-19 | Crop suitability (pH, drainage), soil panels, voice answers |
| `drainage` in the soil files | Rule | Derived from the dominant WRB group (`scripts/build/build_soil.py`: Gleysols/Planosols/Stagnosols/Histosols = poor; Arenosols/Regosols/Leptosols = good; else imperfect) | — | — | Well-drained crop check |
| `src/data/soil/soil_fields.json` | Real (model estimate) | ISRIC SoilGrids at each registered field | as above | 2026-10-19 | Field pages |
| `src/data/soil/srdi_frs.json`: fertilizer recommendation per union and crop | Real | Soil Resource Development Institute (SRDI) Fertilizer Recommendation System | http://frs-bd.com/ | 2026-10-19 | Fertilizer advice and cost |
| Upazila Nirdeshika (SRDI land and soil resource guide) values | **Not used yet** | SRDI | — | — | Would replace the SoilGrids estimates per union if supplied |

## Crops, prices and costs

| Dataset | Real/Sample | Source | URL | Date fetched | Used where |
| --- | --- | --- | --- | --- | --- |
| Crop thresholds, planting dates, durations (`src/engine/crops.js`) | **Rule (assumptions)** | General agronomy starting values; each listed with its status in `docs/THRESHOLDS.md` | — | — | Backtest and decision |
| Yields (`price_seasons.json`, `yield_history.json`) | Real | FAOSTAT Production_Crops_Livestock, Bangladesh, 2020–2024 national average | https://www.fao.org/faostat | 2026-10-19 | Yield and income estimates |
| Harvest records (`src/data/harvest/harvest_records.json`, `npm run data:harvest`) and the good/bad-year model (`src/data/models/harvest_model.json`, `npm run train:harvest`) | Real records; model scores measured held-out | FAOSTAT Production_Crops_Livestock bulk file, Bangladesh, 26 crops, 1961–2024; NASA POWER season weather for the model | https://bulks-faostat.fao.org/production/Production_Crops_Livestock_E_Asia.zip | 2026-11-27 | `/science#harvest`, Chakra knowledge base, crop doctor context. No Bangladesh series for green chili, watermelon or mung bean. The 30 starter rows in `harvest_dataset.csv` are SYNTHETIC and not used for any score |
| Yields per upazila (`src/data/harvest/gdhy_upazila.json`, `scripts/fetch/gdhy.py`) and the per-upazila forecast test (`src/data/models/upazila_yield_model.json`, `scripts/build/train_upazila_yield.py`) | Model (satellite vegetation index scaled to FAO national yields); scores measured walk-forward | GDHY v1.2+v1.3 aligned (Iizumi & Sakai 2020, Sci. Data 7:97), CC BY 4.0, 0.5° cells, rice main/second season and wheat, 1981–2016 | https://doi.org/10.1594/PANGAEA.909132 | 2026-12-05 | Evidence only, not shown as a forecast: on 2004–2016 the best method was within ±10% for 53% (rice main), 40% (rice second), 43% (wheat) of 91 forecasts each; weather did not help. The cell series swing 25–35% a year, mostly estimate noise |
| Monthly weather and soil wetness 1981 onward (`src/data/climate/power_monthly.json`, `scripts/fetch/power-monthly.mjs`) | Real (reanalysis/satellite, MODEL) | NASA POWER monthly point API, community AG: T2M_MAX, T2M_MIN, PRECTOTCORR, RH2M, ALLSKY_SFC_SW_DWN, GWETROOT, at the seven upazila centres | https://power.larc.nasa.gov/api/temporal/monthly/point | 2026-12-05 | Per-upazila harvest test above |
| Which rice season the climate suits (`src/data/models/rice_season_fit.json`, `scripts/build/train_rice_season_fit.py`) | Real records and climate normals; scores measured | Label: BBS Yearbook of Agricultural Statistics 2023 district rice areas (in `bangladesh_crops.json`); clues: NASA POWER climatology point API (AG) at district centres | https://power.larc.nasa.gov/api/temporal/climatology/point | 2026-12-09 | Evidence: main season right for 49/64 districts leaving whole regions out (always-Aman: 38/64); 56/64 leaving one district out |
| Cited passages for the Chakra agent (`src/data/knowledge/passages.js`, indexed by `npm run train:chakra`) | Published text, copied word for word (RECORD); not yet checked by a person (`reviewedBy: null`) | FAO-56 (Allen et al. 1998, chapters 6 and 8, HTML); CCAFS Practice Brief on AWD (Richards & Sander 2014, PDF); BRRI Publication No. 338, 50 Years of Technological Advances in Rice (2022, scanned, read by eye) | https://www.fao.org/4/x0490e/x0490e0e.htm ; https://hdl.handle.net/10568/35402 ; BRRI PDF linked from brri.gov.bd | 2026-12-02 | Chakra agent citations (`[cite:id]`, checked by replyCheck C1). SRDI and DAE documents left out: could not be opened |
| `src/data/market/price_seasons.json`: monthly farm-gate prices and the usual price-dip months | Real | Department of Agricultural Marketing (DAM) price graphical report | https://market.dam.gov.bd/price_graphical_report | 2026-10-18 | Harvest-glut warning, income |
| `src/data/market/market_dhaka.json`: Dhaka retail prices for the newest DAM week (week of 2026-11-24 at the last run) | Real | DAM weekly report (PDF), read by `scripts/build/build_market_prices.py`; rows taken by DAM's serial number and checked against name fragments that survive the PDFs' legacy Bangla font | https://dam.gov.bd | 2026-12-09 | Market page; Agros MCP tool `get_dhaka_market_prices` (always with the week and its age) |
| `src/data/market/crop_economics.json`: price a farmer gets and full cost per kg | Real (published figures; years differ, each shown) | Government procurement prices, Ministry of Agriculture cost estimates and news reports, each with its own URL in the file | see file | 2026-10-18 | Profit per bigha |
| `src/data/support/bd_support.js`: government support programmes (input aid, credit, insurance, machinery, procurement price, soil tests, advice) for Bangladesh (13), each with who it is for, documents, where to apply and its status (running, pilot, announced, check) | Real (published notices and news; hand-entered, one URL per programme) | Bangladesh: DAE, Bangladesh Bank, Ministry of Agriculture, Directorate General of Food, Sadharan Bima Corporation, SRDI, IDCOL, AIS, via The Business Standard, Financial Express, ADB and BSS reports. India: pmkisan.gov.in, pmfby.gov.in, soilhealth.dac.gov.in, pmksy.gov.in, agriwelfare.gov.in, MSP notice | each entry's `src` | 2026-11-04 (`CHECKED`) | `/farmer/support` and the India help tab, matched by `src/engine/support.js`. Amounts and dates change by season; the page says to confirm with the officer or bank. The idea of a scheme advisor comes from AgriAgent AI; the content is our own |
| Chakra reference library (`src/data/knowledge/krishigyan_bn.json`, `node scripts/fetch/krishigyan.mjs`; vectors `node scripts/build/library_embed.mjs`) | **AI-drafted text** (AI tag): answers written by an AI model (Claude Sonnet 4.5, per the card) from named Bangladeshi sources and reviewed; a 200-entry human check found 96.5% accurate. 2,992 grounded entries kept; 2,094 `synthetic`, 6 marked inaccurate and 437 filler/under-80-character answers left out. Background for search only, never cited | KrishiGyan (কৃষিজ্ঞান), AROY76, CC BY 4.0, pinned revision b2fb5a7 | https://huggingface.co/datasets/AROY76/KrishiGyan | 2026-12-05 | Chakra agent (sent as `type: library`, not citable); search measured in `src/engine/library.test.js` |
| Disease and pest control, DAE (`src/data/knowledge/bamis_diseases.json`, `bamis_pests.json`; `node scripts/fetch/bamis.mjs`) | **Official record** (RECORD tag): each disease's or pest's favouring weather, control measures (common name, dose, trade name) and attacked crop stages, copied word for word from the page. 66 diseases with text from 30 crop pages and 68 pests from 32; 61 diseases and 62 pests give only a picture and are listed in `imageOnly` with no text. `reviewedBy` empty until a person checks an entry | Bangladesh Agro-Meteorological Information System (BAMIS), Department of Agricultural Extension | https://www.bamis.gov.bd/en/diseases, https://www.bamis.gov.bd/en/pests | 2026-12-10 | Crop doctor (`engine/diseaseControl.js` `controlFor`, `engine/cropDoctor.js` `daeControl`); tests in `src/engine/diseaseControl.test.js` |
| Hats and bazars of the seven upazilas (`src/data/market/hat_bazars.json`, `npm run fetch:hats`) | Real (RECORD): names, address, lease value, area, managing office and stalls as each portal writes them; a union only where the source names it, otherwise "union not stated" | Upazila hat-bazar lists (`<upazila>.<district>.gov.bd/pages/hatbazar`) and the হাটবাজারের তালিকা pages of union portals on the national portal. Some unions have no portal or list none; the page shows that status | one per upazila and union; every market keeps its own source URLs | 2026-12-14 | Officer page `/officer/bazar` ("Bazar trade" in the officer menu); `engine/hatBazar.js`. Markets an officer adds and prices an officer notes are OWN and stay on that device |
| District farm-product prices (`src/data/market/dam_district_prices.json`, `npm run fetch:dam-prices`, daily) | Real (RECORD): retail low–high per item and the office's trend, for the district, not any one hat | Price ticker on each district office portal of the Department of Agricultural Marketing (dam.dhaka, dam.rajshahi, dam.chittagong, dam.khulna, dam.barisal, dam.rangpur, dam.sylhet .gov.bd). market.dam.gov.bd's daily report returned empty tables and is not used | https://dam.rajshahi.gov.bd/ | 2026-12-14 | Same page; it shows the list's date and warns when it is over a week old (Sylhet's was 2026-11-26) |
| Upazila agriculture offices and their head officers (`src/data/region/agri_offices.json`, `npm run fetch:offices`) | Real (RECORD): name, title, office phone and work mobile of the Upazila Agriculture Officer as each page publishes them; 482 of 507 offices named (2026-12-14); city corporations have no upazila office | Department of Agricultural Extension upazila pages on the national portal (`dae.<upazila>.<district>.gov.bd/pages/officers`); office point = upazila headquarters (`upazilas_bd.json`), approximate | https://dae.gov.bd/ | 2026-12-14 | "Find your agriculture officer" on `/farmer/help` (`components/farmer/OfficerFinder.jsx`, `engine/agriOffices.js`). Idea from KrishiLoop (Apache-2.0), rebuilt |

## Speech recognition benchmark

| Dataset / result | Real/Sample | Source | URL | Date fetched | Used where |
| --- | --- | --- | --- | --- | --- |
| `src/data/models/colab/voice_results.json`: speech recognition model comparison and Whisper Small fine-tuning; 400 Bangla OpenSLR 53 test utterances, 1,035 held-out Bangladesh Bengali OpenSLR 37 (`bn_bd`) utterances, 396 speaker-held-out English utterances | Real recordings; model scores measured on held-out test splits | OpenSLR 53 and 37 copies by `santhi99`, Google FLEURS `bn_in` training audio, and OpenSLR 83 English dialects copied by `ylacombe`; fine-tuned and evaluated on a Kaggle T4 with `notebooks/local/run_voice.py` | https://huggingface.co/datasets/santhi99/bengali_data_openslr53 ; https://huggingface.co/datasets/santhi99/bengali_data_from_openslr37bn_bd ; https://huggingface.co/datasets/google/fleurs ; https://huggingface.co/datasets/ylacombe/english_dialects | 2026-12-05 | Research/evidence only; the browser voice recognizer is unchanged. Dataset licenses and split caveats are in the result JSON and `docs/VOICE.md` |

## Upazilas, roads and the national exchange

| Dataset | Real/Sample | Source | Used where |
| --- | --- | --- | --- |
| `src/data/region/upazilas_bd.json`: 507 units (495 upazilas + 12 city corporations), 64 districts, 8 divisions, BBS codes, headquarters point, area | **Real** | OCHA COD-AB Bangladesh (HDX `cod-ab-bgd`, CC BY-IGO; admin3 polygons, capitals, points), Bangla names and gov.bd portals from nuhil/bangladesh-geocode (MIT), joined on the BBS code. `npm run data:upazilas -- <hdxDir> <geocodeDir>` (`scripts/build/build_upazilas.mjs`). City corporations have no Bangla name in that list and stay blank | National exchange, officer registry |
| `src/data/region/roads_bd.json`: motorway, trunk, primary and secondary roads and links, one connected network | **Real** | OpenStreetMap via the HOT raw-data API (`/v1/snapshot/`), six tiles overlapping by ~10 km (the API refuses areas over 80,000 km²), © OpenStreetMap contributors, ODbL 1.0. `npm run data:roads -- <tileDir> <bgd_admin0.geojson>` (`scripts/build/build_roads.mjs`): border clip, overlap dedupe, loose ends within 50 m joined, largest network kept. Island upazilas (Bhola, Hatiya, Sandwip, Monpura) are over 15 km from it and get no truck route (ferries are not modelled) | Exchange routing, quotes, truck positions |
| Truck rate, speed, tomato and potato keeping | **Real** (cited) | World Bank 2020 *Moving Forward: Connectivity and Logistics…* (p. 69: $0.095/t-km for the 7-ton truck; p. 73: 19 km/h average); ADB TA 59189-001 (2025, p. 9: $0.06–0.12/t-km; $1 = Tk 122.032 on 1 Aug 2025); Nasrin et al. 2008, *Bangladesh J. Agril. Res.* 33(4), doi:10.3329/bjar.v33i4.2291 (untreated tomato 7 days at ambient) | `src/engine/exchange.js` |
| `src/data/region/exchange_sim.json`: two seasons of the exchange at every upazila | **Simulated** | `npm run sim:exchange` (`scripts/build/run_exchange_sim.mjs`); real headquarters and roads, invented listings, prices, absences (assumptions in `src/engine/exchangeSim.js`, `docs/THRESHOLDS.md`) | Exchange page (labelled SIMULATED) |
| Officer registry (who is appointed where) | **Sample** until DAE supplies it | `src/engine/officerRegistry.js`; officers are appointed by a ministry or DAE administrator, never self-registered | Ministry admin page |

## People and requests (sample)

| Dataset | Real/Sample | Source | Used where |
| --- | --- | --- | --- |
| `src/data/demo.js`: farmers, plans, problem reports, officer actions | **Sample** (seeded, deterministic), placed inside real union outlines | — | Every farmer and officer screen; labelled "sample/demo" |
| `src/data/fields/parcels.json`: the land registry | Positions real cropland; owners, sizes, names, registry numbers **sample** | Esri land cover and Sentinel-2 for positions | Field pages |
| `src/data/advice.js`, `story.js`, `stories.js` | Sample text (default advice, game story) | — | Advice templates, stories |
| `src/data/crop_problems.js` | Real reference text: common problems per crop, from BARI Krishi Projukti Hatboi, BRRI Adhunik Dhaner Chash and DAE crop protection guides | — | Problem reports (picking one names the request; it is not a diagnosis) |
| `src/data/crop_photos.js` | Real photos from Wikimedia Commons; author and licence fetched live from Commons and shown with each photo | https://commons.wikimedia.org | Crop pages |

## Not yet real

- **Field soil tests**: SoilGrids is a 250 m model estimate. SRDI Upazila Nirdeshika or field test values per union would
  replace it; send the values (pH, OM %, texture, drainage class per union) and they go into `scripts/build/build_soil.py`.
- **Crop thresholds** are starting values that an agriculture officer still has to review (`docs/THRESHOLDS.md`).
- **Rain-onset rule** is our own stated rule. It agrees with BMD station-based onsets (Han et al. 2024) within a week at
  Rajshahi, Barishal and Dinajpur (`scripts/onset/compare_bmd.mjs`); Sylhet and Chattogram are not yet checked.
- **Giovanni rain check** (`scripts/fetch/giovanni.mjs`) is written but needs an Earthdata token to run.
- **Farmers and requests** are sample people.
- **Field boundaries**: no field in `parcels.json` has a real (measured) boundary. For the demo each sample field is drawn
  with a **sample outline** (`src/data/fields/sample_shapes.json`, `npm run data:field-shapes`): the edge of a real field
  seen in the Esri photo near its pin, found by `src/engine/fielddetect.js` or hand-traced along visible edges where the
  finder picked a bad patch (`scripts/build/sample_field_traces.json`). The app labels it "নমুনা সীমানা (ডেমো)" and never
  calls it measured; the satellite reading still covers the window round the pin. A boundary enters only through the field's "real boundary and size" card (walked with phone
  GPS, traced on the satellite photo (tapping the field finds its edge in the Esri photo for the person to check, `src/engine/fielddetect.js`),
  a surveyor's coordinates, or a GeoJSON/KML file), is stored with its source and
  position error, and is "verified" only when surveyed and checked by the office (`src/engine/landgeom.js`). No
  cadastral (mouza / dag) GIS data is bundled: DLRS mouza maps are not openly available as GIS files, so surveyed
  boundaries need the land office or a surveyor. Boundaries live in this browser's demo state until a database is
  connected (schema in `db/postgis/parcels.sql`).

## Supply network papers (cold store, truck driver) — hand-entered, checked 14 Dec 2026

`src/data/support/verification_docs.js` lists the papers the upazila office checks, each with its source URL:
Agricultural Marketing Act 2018 s.6(1) (DAM licence for a cold store, leap.unep.org), the 2021 Business Post report on
DAM licence fees, the DHL Bangladesh trade-licence page, the BRTA Service Portal (bsp.brta.gov.bd) and the Daily Star
report on Road Transport Act 2018 fines for lapsed papers. No official BRTA checklist of goods-vehicle papers was found;
papers asked for by Agros alone (insurance, selfie, store photo, NID) are marked `rule`, not law. Re-check before relying
on them. Truck fares use the cited rate already in `src/engine/exchange.js`. Stores, drivers, branches, trips and loans
in `src/data/support/sample_supply.js` are invented samples (DEMO).

## Rough rice equilibrium moisture (grain drying)

- University of Arkansas Cooperative Extension, FSA-1074 "Grain Drying Tools: Equilibrium Moisture Content Tables and
  Psychrometric Charts", Table D (long-grain rice EMC by °F and RH) and Table 1 (safe storage moisture):
  https://www.uaex.uada.edu/publications/pdf/FSA-1074.pdf. Copied by hand into `src/data/harvest/rice_emc.js`
  (checked 14 Dec 2026); read with the live Open-Meteo hourly forecast by `engine/grainDrying.js`.

## Harvest machine costs (`/farmer/machines`)

- Nath BC et al. (2022), Agricultural Sciences 13, Tables 7 and 9 (BRRI field trial, Gazipur, Boro 2016-18): total
  harvesting cost and labour per hectare by hand, reaper + thresher and combine.
  https://www.scirp.org/journal/paperinformation?paperid=115219
- Islam & Kabir (2017), Bangladesh Rice Journal: rental charges per bigha paid in 2017 (reaper, thresher, hired hand
  cutting). https://banglajol.info/index.php/BRJ/article/view/37376/25300
- Bakhtiar et al. (2025), CGIAR Climate Change x Agriculture Working Paper 001: labour cost fell BDT 10,357/ha (38%)
  where many combines were allotted.
- Copied by hand into `src/data/support/machine_hire.js` (checked 14 Dec 2026). No register of machine owners exists in
  the app; bookings are the farmer's own records (OWN).

## Rice straw nutrients (Harvest page)

- Linquist (2020) UC Davis fact sheet 1, Table 1 (concentrations from Dobermann & Fairhurst 2000, IRRI): straw N 0.65%,
  P 0.1%, K 1.4%, S 0.075%; straw about equal to grain yield; burning loses most N and S. Fertiliser prices: the
  `fert_price` record in `src/data/support/bd_support.js`. In `src/data/harvest/straw_nutrients.js`.

## Crop photos

- One Wikimedia Commons photo per crop (CC0, public domain, CC BY or CC BY-SA), hand-picked to show the crop and no
  people; `npm run photos:crops` (`scripts/photos/crop_photos.mjs`) fetches the files, author and licence and writes
  `public/crops/*.webp` and `src/data/media/crop_photos.json`. The credit is shown on every picture.

### Golden paddy gallery photo

`npm run photos:paddy` (`scripts/photos/golden_paddy.mjs`) fetches *Ripened paddy.jpg* by G.Kiruthikan (CC BY-SA 4.0,
https://commons.wikimedia.org/wiki/File:Ripened_paddy.jpg; taken in Sri Lanka) and writes `src/assets/images/golden-paddy-*.webp`.
It replaced the harvest scene with farmers on the home gallery and /join (14 Dec 2026). Credited on `/credits` and in the image tooltip.
