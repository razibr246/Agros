# Scripts

Every script that makes the app's data and photos. The app itself never runs them: their output is committed, so a
build needs no network. Raw downloads are kept in `.cache/` (git-ignored) so a second run is fast. Where each dataset
comes from is in [docs/DATA_SOURCES.md](../docs/DATA_SOURCES.md).

## Training on Google Colab

`npm run colab:data` (`build/export_colab_data.mjs`) writes `notebooks/data/`: the harvest model's own table with a
12-month weather sequence per crop-year (`build/train_harvest_model.mjs --export`), the Chakra knowledge base's
retrieval chunks, and the hand-written retrieval questions (`build/chakra_retrieval_eval.json`). Open
`notebooks/agros_colab_training.ipynb` in Colab (T4 GPU) and run it top to bottom; it clones the repo or asks you to
upload those three files.

`npm run results:merge -- <target.json> <run.json> ...` (`build/merge_kaggle_results.mjs`) merges crop-doctor results
from separate Kaggle or Colab runs into one results file, crop by crop as each run wrote it (newer run wins); it
refuses runs scored at different bars.

## Evidence

`npm run evidence` recomputes every measured number in `docs/EVIDENCE.md` (retrieval, the answer check on
`build/answer_check_eval.json`, FAO-56 unit checks, harvest scores, the last browser run) and writes it between the
`evidence:start/end` markers, with raw results in `docs/evidence/`. `-- --live` also asks the live Chakra agent (keys
from `.env.local`); `-- --tests` records `npm test`. `npm run check:mobile` (`check/mobile_offline.mjs`) opens the
build at 390×844 in headless Chromium and reloads pages offline; it needs `npm i --no-save playwright`.

Other checks in `check/`, run by hand (not part of `npm test`): `kids_math_fuzz.mjs` fuzzes the children's maths
challenges (`src/engine/kidsMath.js`); `people_pose_stress.mjs` poses every game farmer to its joint limits (on 4 Dec
2026 it fails on a NaN bone position); `game_preview.html` and `folk_glb_render.html` render the 3D people and open
under `npm run dev` at `/scripts/check/<file>`.

## Keeping the data current

`bash scripts/refresh-data.sh` re-fetches every dataset whose source keeps publishing (NASA POWER climate and soil
wetness, MODIS and MERRA-2 via GIBS, GRACE/SMAP, DAM prices, the Sentinel field watch, Aman radar, rain onset),
retrains the stress model and the Chakra knowledge base, and syncs the voice copies. `full` adds the long MODIS
per-field and South Asia trend pulls. Fixed releases (SoilGrids, SRTM, CMIP6, historical Landsat, boundaries) are left
alone. The GitHub Action `.github/workflows/refresh-data.yml` ran it every day at 03:30 Dhaka time until 30 December 2026, when every
schedule was paused (`bash scripts/automation.sh status` for the Mac's jobs); started by hand, it runs the script, the tests and
the build, and opens a pull request with the new data. Start it from the Actions tab. Keys come from `.env.local` locally (loaded by the script) and from the repository secrets `NASA_API_KEY` and `EARTHDATA_TOKEN` in the Action; with `EARTHDATA_TOKEN` set, the Giovanni rain check runs too. To find a new NASA dataset, `npm run find:nasa -- <words>` searches data.nasa.gov.
The live forecast and the Sentinel-2 pictures on the Today page are fetched in the browser, so they are always current.

| Folder | What is in it |
| --- | --- |
| `fetch/` | Downloads from NASA and others, written straight into `src/data/` (Node, no login unless noted) |
| `build/` | Rebuilds boundaries, places, land use, soil, prices, field watch and the radar from public sources (Python and Node; [build/README.md](build/README.md)) |
| `onset/` | The rain-onset rule (`onset.mjs`, also used by the app's tests) and its check against BMD station onsets |
| `photos/` | Photo tools in Python: the upscaler, NASA images ([photos/README.md](photos/README.md)) |
| `lib/` | Shared helpers: NASA GIBS image decoding (`gibs.mjs`) |
| `sync-voice.mjs` | Copies the voice brain into `services/voice-agent` |

| npm | Script | Writes |
| --- | --- | --- |
| `fetch:power` | `fetch/power.mjs` | NASA POWER + GPM IMERG daily weather, `src/data/climate/climate_<upazila>.json` |
| `fetch:land` | `fetch/gibs-land.mjs` | NASA MODIS NDVI and land surface temperature and MERRA-2 evaporation, monthly since 2001, via GIBS: `src/data/land/land_sat.json` |
| `fetch:terrain` | `fetch/srtm.mjs` | NASA SRTM and ASTER 30 m heights averaged, hollows and slope at every registered field: `src/data/land/field_terrain.json` |
| `fetch:fields-ndvi` | `fetch/modis-fields.mjs` | NASA MODIS 250 m NDVI at every registered field, January–February since 2001 (ORNL DAAC, about half an hour): `src/data/land/field_ndvi.json` |
| `fetch:landsat` | `fetch/landsat-fields.mjs` | NASA/USGS Landsat WELD 30 m NDVI at every registered field, December–March of the 1984–86, 1988–91 and 1998–2001 epochs (NASA GIBS, no login): `src/data/land/field_landsat.json` |
| `train:stress` | `build/train_stress_model.mjs` | Trains and tests (leave one season out) ridge, logistic and decision-tree models of Rabi greenness and stress on NASA POWER weather and soil wetness: `src/data/models/stress_model.json` |
| `fetch:cmip6` | `fetch/cmip6.mjs` | NASA NEX-GDDP-CMIP6 change per month, 8 models, `src/data/climate/cmip6_deltas.json` |
| `fetch:wetness` | `fetch/soil-wetness.mjs` | NASA POWER root-zone soil wetness, `src/data/water/soil_wetness.json` |
| `fetch:water` | `fetch/gibs-water.mjs` | GRACE and SMAP through NASA GIBS, `src/data/water/water_sat.json` |
| `fetch:trend-fields` | `fetch/trend-fields.mjs` | GRACE, SMAP and MODIS NDVI for every pixel of South Asia, year by year, computed like the Trends map points (engine/trends.js) and drawn in its colours: `public/trends/` (pass `grace`, `smap` or `green` to build one) |
| `fetch:earth` | `fetch/earth-globe.mjs` | NASA Blue Marble, VIIRS Black Marble and one day of VIIRS true-colour clouds through NASA GIBS, for the Science page globe: `public/textures/earth/` (pass a date to pick the cloud day) |
| `fetch:sedac` | `fetch/sedac.mjs` | NASA SEDAC density, low coast, cropland per upazila, `src/data/region/sedac.json` |
| `fetch:giovanni` | `fetch/giovanni.mjs` | NASA Giovanni IMERG monthly rain check, `src/data/climate/giovanni.json` (needs `EARTHDATA_TOKEN` in `.env.local`) |
| `fetch:hats` | `fetch/hat-bazars.mjs` | Every hat and bazar of the seven upazilas, union by union, from the upazila and union pages of the national portal (bangladesh.gov.bd), with lease, area and source URL: `src/data/market/hat_bazars.json`. Keeps an upazila's previous list when a portal returns under 70% of it. Weekly in `refresh-data.sh full` |
| `fetch:national` | `fetch/national.py` | Yields 1981–2016 (GDHY) and monsoon rain and spring heat since 2001 (NASA POWER) for all 507 places, for the admin portal: `src/data/region/national_crops.json` |
| `fetch:offices` | `fetch/dae-offices.mjs` | Every upazila agriculture office (507): the head officer, title and phones exactly as the DAE upazila page publishes them (email only if .gov.bd; no other staff, no photos), placed at the upazila headquarters: `src/data/region/agri_offices.json`. Keeps an office's earlier reading when its page fails. Weekly in `refresh-data.sh full` |
| `fetch:dam-prices` | `fetch/dam-district-prices.mjs` | Daily farm-product retail prices (low–high, trend) from the price ticker on each district DAM office portal (dam.<district>.gov.bd): `src/data/market/dam_district_prices.json`. Keeps a district's last list, marked `stale`, when its portal fails |
| `fetch:fert-prices` | `fetch/fert-prices.mjs` | Government fertiliser prices from the ministry's and BADC's own pages: `src/data/market/fert_prices.json`. A doubtful figure keeps the old price and is listed under `review` |
| `data:build` | `build/build_godagari_*.py`, `build/build_bangladesh_crops.py` | Boundaries, places, land use, national crop map, `src/data/geo/` |
| `data:soil` | `build/build_soil.py` | ISRIC SoilGrids per union and field, `src/data/soil/` |
| `data:field-shapes` | `build/sample_field_shapes.mjs` | Sample outlines for the demo fields: a real field's edge in the Esri photo near each pin (found by `src/engine/fielddetect.js`, or hand-traced in `build/sample_field_traces.json`), `src/data/fields/sample_shapes.json`. `--debug <dir>` writes each photo with the outline and a pixel grid |
| `data:srdi` | `build/build_srdi_frs.mjs` | SRDI fertilizer doses per union, `src/data/soil/srdi_frs.json` |
| `data:fields` | `build/build_field_watch.py` | Sentinel-2 field watch, `src/data/fields/field_watch.json` |
| `data:field-around` | `build/build_field_around.py` | Land cover and green cover 300 m round each field, `src/data/fields/field_around.json`; after `data:fields` |
| `data:prices` | `build/build_market_prices.py` | DAM weekly prices, `src/data/market/market_dhaka.json` |
| `data:seasons` | `build/build_price_seasons.py` | Price-dip months and FAOSTAT yields, `src/data/market/` |
| `data:aman` | `build/build_aman_radar.mjs`, `build/build_aman_hazards.mjs` | Sentinel-1 Aman radar and hazards, `src/data/radar/`, `public/aman/` |
| `data:onset` | `onset/onset.mjs` | Rain onset per year for the seven upazilas, `src/data/radar/onset_<upazila>.json` |
| `data:onset-bmd` | `onset/compare_bmd.mjs` | The onset rule against BMD station onsets, `src/data/radar/onset_validation.json` |
| `data:smap-check` | `build/check_smap_power.mjs` | SMAP L4 against POWER root-zone wetness, per upazila (prints r; writes nothing) |
| `data:events` | `build/check_events.mjs` | Documented Boro disasters against the app's NASA signals at the nearest upazila, `src/data/climate/event_check.json` |
| `photos:nasa` | `photos/nasa_images.py` | NASA Image and Video Library photos, `src/assets/images/nasa/`, `src/data/media/nasa_images.json` |
| `photos:crops` | `photos/crop_photos.mjs` | One credited Wikimedia Commons photo per crop, `public/crops/*.webp`, `src/data/media/crop_photos.json` |
| `photos:chatal` | `photos/chatal_photos.mjs` | 19 credited Commons photos of farming in Bangladesh for Krishi Chatal, `public/chatal/*.webp`, `src/data/media/chatal_photos.json` |
| `photos:paddy` | `photos/golden_paddy.mjs` | the home gallery's golden paddy photo (no people) from Wikimedia Commons, 900–3200 px WebP |
| `photos:readme` | `photos/readme_screens.mjs` | One picture of every panel of the live site for the README, `docs/screenshots/app/*.jpg` (about 4 minutes for all; give names for only some) |
| `photos:cards` | `photos/game_cards.py` | The two real game-card pictures on the play hub: a CC BY-SA farmer photo from Wikimedia Commons and NASA Terra MODIS true colour of Bangladesh (GIBS), `src/assets/images/{season-showdown,seven-fields}-*.webp` |
| — | `photos/enhance_public_gallery.py` | Rebuilds all 10 public-home carousel photos with 4× Real-ESRGAN and high-quality WebP variants |
| `sync:voice` | `sync-voice.mjs` | The voice brain, into `services/voice-agent/` |
| — | `build/crop_problems.mjs` | Write `src/data/knowledge/crop_problems.json`: the wider problem list, steps and medicine kinds of 37 crops, from the government picture guide and the sources in `build/crop_problem_extra.mjs` |
| — | `eval/guide_photos_eval.mjs`, `eval/find_crop_eval.mjs` | How often the online look names the guide's problems, and the crop when the farmer says nothing |
| — | `fetch/krishoker_janala.mjs`, `fetch/bari_handbook.mjs` | Check that every step in `src/data/knowledge/disease_remedies.js` is on its page in the government guide (`--check`) or BARI's handbook (needs the read text in `.cache/bari_handbook/`) |
| `design:voice` | `design-bangla-voice.mjs` | Creates a reusable Gemini voice persona for conversational Bangladeshi female Bangla; saves a preview WAV to `.cache/voice/` and prints the voice ID to configure |
| `films:home` | `build/home_films.mjs`, `build/film/` | The home page's 3D films (Blender and ffmpeg, hours): `public/film/`, `src/data/media/home_films.json` |
| `paddy:crew` | `build/paddy_crew.mjs`, `build/paddy_crew.py`, `build/doyel.py`, `build/paddy_crew.json` | The people and the doyel in the home footer landscape (and the typed line's doyel), posed and rendered in Blender: `public/art/paddy/*.webp`, `src/components/art/paddy/crew.json` |
| `paddy:land` | `build/paddy_land.mjs`, `build/paddy_land.py`, `build/film/world.py` | The country round them: far bank, palms, boats, egrets, rice hills, the bund and clouds: `public/art/paddy/land-*.webp`, `src/components/art/paddy/land.json` |
| (run by hand) | `build/exchange_models.py` | The truck, sacks, racks and trees of the 3D maps, made in Blender: `public/models/exchange/exchange.glb` |
| (run by hand) | `build/build_exchange_ground.mjs` | The country's satellite picture, night lights and outline: `public/geo/bd_ground.webp`, `bd_night.webp`, `bd_outline.json` |
| (run by hand) | `fetch/osm_roads.mjs`, `build/build_roads_fine.mjs` | The fine lines of the main roads: `public/geo/roads_fine.bin` |
