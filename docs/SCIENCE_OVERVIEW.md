# Science Overview

A single, drift-tested map of the scientific evidence inside Agros, organised by research domain. Every headline count
below is verified automatically by [`src/data/knowledge/passages.test.js`](../src/data/knowledge/passages.test.js) so
this page cannot drift from the data files.

> **Scope note:** Agros combines published agronomy, hydrology, climate, plant-pathology, and chemical-safety sources
> with browser-side calculation and field-tested ML models. It is a decision-support tool for smallholder farmers and
> agriculture officers—not an official government advisory, not a replacement for laboratory diagnosis, and not a
> pesticide-dosing tool.

## Domain summary

| Science domain | Status in Agros | Verified repo count | Primary source files | Shown to farmers? |
| --- | --- | --- | --- | --- |
| **Scientific Literature & Citation Grounding** | Integrated & tested | **24** verbatim passages (`0` human-reviewed) | [`src/data/knowledge/passages.js`](../src/data/knowledge/passages.js), [`src/engine/replyCheck.js`](../src/engine/replyCheck.js) | Indirectly (through checked Chakra citations `[cite:<id>]`) |
| **Structural Biology** | Research reference only | **3** RCSB PDB X-ray structures (`73` TNAU disease entries) | [`src/data/knowledge/pathogen_structures.json`](../src/data/knowledge/pathogen_structures.json), [`docs/PATHOGEN_STRUCTURES.md`](PATHOGEN_STRUCTURES.md) | No (kept off farmer Crop Doctor cards) |
| **Chemistry & Crop-Medicine Safety** | Integrated & tested | **19** allowed active ingredients (`12` fungicides, `7` insecticides), **13** brand regexes, **13** `NEVER` excluded chemicals | [`src/data/knowledge/medicines.js`](../src/data/knowledge/medicines.js), [`src/engine/replyCheck.js`](../src/engine/replyCheck.js) | Active ingredients only, with `MEDICINE_RULES`; never brands, doses, or `NEVER` items |
| **Genomics & Pathogen Lineage** | Literature only | **2** verbatim passages (*Islam et al. 2016*, wheat blast) | [`src/data/knowledge/passages.js`](../src/data/knowledge/passages.js) | No raw DNA/VCF pipeline; literature citation only |
| **Mass Spectrometry** | Not integrated | **0** MS/MS spectra or metabolite libraries | — | Outside smallholder crop-advisory scope |

## Verified Scientific Literature (`passages.js`)

Last checked: `2026-12-02` (`24` passages total, `reviewedBy: null` for all pending human sign-off):

| Source | Passages | Read via | Topic |
| --- | --- | --- | --- |
| **BRRI** (2022, Publication No. 338) | 7 | scanned page read by eye | Rice technology, stress, and agronomic findings |
| **CCAFS / IRRI** (2014 Practice Brief) | 7 | pdf text | Alternate wetting and drying (AWD) in irrigated rice |
| **FAO-56** (1998) | 5 | html | Evapotranspiration, readily available water (`RAW`), depletion fraction `p` |
| **Nature Communications** (*Ray et al. 2015*) | 2 | html | Climate variation and global crop yield variability |
| **BMC Biology** (*Islam et al. 2016*) | 2 | html | South American lineage of wheat blast in Bangladesh |
| **Hydrology and Earth System Sciences** (*Shamsudduha et al. 2009*) | 1 | pdf text | Groundwater trends in the Ganges–Brahmaputra–Meghna Delta |

Verification breakdown: **9** HTML, **8** PDF text, **7** scanned page read by eye.

Automated guardrails in [`src/engine/replyCheck.js`](../src/engine/replyCheck.js):
- `C1_UNKNOWN_CITATION` rejects any `[cite:<id>]` not retrieved for that turn.
- `C2_UNSOURCED_SOURCE` rejects naming BRRI/BARI/BMD/FAO without a retrieved passage or source.
- `R3_OWN_DOSE` blocks pesticide doses and mixing rates.

## Structural Biology (`pathogen_structures.json`)

Three experimental X-ray structures from the **RCSB Protein Data Bank** (usage policy:
https://www.rcsb.org/pages/usage-policy; recorded in [`.licenses/pdb_database_LICENSE.txt`](../.licenses/pdb_database_LICENSE.txt)):

- **`3STD`** (`1.65 Å`, *Pyricularia grisea*, `tnau-rice-1` rice blast): scytalone dehydratase + cyanocinnoline inhibitor `MQ0` (`DOI: 10.1021/bi981848r`).
- **`1IDP`** (`1.45 Å`, *Pyricularia grisea*, `tnau-rice-1` rice blast): scytalone dehydratase F162A mutant, unligated (`DOI: 10.1107/S0907444901017371`).
- **`3UGM`** (`3.0 Å`, *Xanthomonas oryzae* pv. *oryzae* PXO99A, `tnau-rice-3` bacterial leaf blight): TAL effector PthXo1 bound to DNA target (`DOI: 10.1126/science.1216211`).

Full reproducible queries and context: [`docs/PATHOGEN_STRUCTURES.md`](PATHOGEN_STRUCTURES.md).

## Chemistry & Crop-Medicine Safety (`medicines.js`)

Last checked: `2026-12-25`.

- **19 allowed active ingredients** (`12` fungicides, `7` insecticides), each mapped from the government picture guide pages via `scripts/build/crop_problems.mjs`.
- **13 brand-to-ingredient regexes** used strictly to normalize guide text to active ingredient names—brands are never recommended to farmers.
- **13 `NEVER` excluded chemicals** (including **carbofuran**, banned in Bangladesh in 2023, and **chlorpyrifos**, listed for elimination by the Stockholm Convention in May 2025, decision SC-12/9) are blocked even when mentioned by older guides.
- **Enforced by `R13_UNLISTED_MEDICINE`** in [`src/engine/replyCheck.js`](../src/engine/replyCheck.js), and every medicine line carries `MEDICINE_RULES` (officer/16123 verification, label-only dosing, PPE, pre-harvest waiting period).

## Reproducing the checks

```bash
node --test src/data/knowledge/passages.test.js
npm test
```

## Related science & data documentation

- [`DATA_SOURCES.md`](DATA_SOURCES.md) — every dataset, origin, dates, and whether it is real, rule, or sample.
- [`PATHOGEN_STRUCTURES.md`](PATHOGEN_STRUCTURES.md) — RCSB PDB structure notes and reproducible queries.
- [`THRESHOLDS.md`](THRESHOLDS.md) — crop limits and agronomic assumptions with sources.
- [`RADAR.md`](RADAR.md) — Aman rain-onset rule and Sentinel-1 Ropon Radar.
- [`REVIEW_LOG.md`](REVIEW_LOG.md) — human expert reviews of crop rules and soil assumptions.
- [`AGROS_LLM.md`](AGROS_LLM.md) — Chakra council, RAG, and measured evaluation records.
- [`TRAINING_DATA.md`](TRAINING_DATA.md) — public training datasets and measured sizes.

## Honest gaps

1. **Human review of verbatim passages:** `0` of `24` passages in `passages.js` have `reviewedBy` set yet (in particular, the `7` scanned-page BRRI passages need eye verification against the original page images).
2. **Genomics & Mass Spectrometry:** No raw sequencing/VCF analysis or MS/MS spectral tooling is integrated; those workflows remain out of scope for Agros's smallholder advisory product.
3. **Field validation:** See [`docs/EVIDENCE.md`](EVIDENCE.md) and [`docs/USER_TESTING.md`](USER_TESTING.md) for measured photo-model limits and remaining season-long pilot work.
