# Crop-pathogen structural biology reference (RCSB PDB)

Experimental 3D protein structures from the [RCSB Protein Data Bank](https://www.rcsb.org) for two major rice pathogens already tracked in Agros's disease dataset ([`src/data/knowledge/tnau_diseases.json`](../src/data/knowledge/tnau_diseases.json)). Data is recorded verbatim in [`src/data/knowledge/pathogen_structures.json`](../src/data/knowledge/pathogen_structures.json) (fetched 27 December 2026).

> **Scope & usage:** This is a **research and judge reference** only — Agros never shows protein structure jargon or drug-design suggestions on farmer-facing Crop Doctor cards. Please review the RCSB PDB usage policy at https://www.rcsb.org/pages/usage-policy (notice recorded in `.licenses/pdb_database_LICENSE.txt`).

## Structures mapped to Agros disease entries

| PDB ID | Agros Entry | Pathogen (NCBI taxid) | Title | Method / Resolution | Primary Citation |
| --- | --- | --- | --- | --- | --- |
| [`3STD`](https://www.rcsb.org/structure/3STD) | `tnau-rice-1` (Rice blast) | *Pyricularia grisea* (`148305`) | Scytalone dehydratase and cyanocinnoline inhibitor (`MQ0`) | X-ray diffraction, 1.65 Å | *Biochemistry* 1998 (`10.1021/bi981848r`) |
| [`1IDP`](https://www.rcsb.org/structure/1IDP) | `tnau-rice-1` (Rice blast) | *Pyricularia grisea* (`148305`) | Crystal structure of scytalone dehydratase F162A mutant (unligated) | X-ray diffraction, 1.45 Å | *Acta Crystallogr D* 2002 (`10.1107/S0907444901017371`) |
| [`3UGM`](https://www.rcsb.org/structure/3UGM) | `tnau-rice-3` (Bacterial leaf blight) | *Xanthomonas oryzae* pv. *oryzae* PXO99A (`360094`) | Structure of TAL effector PthXo1 bound to its DNA target | X-ray diffraction, 3.0 Å | *Science* 2012 (`10.1126/science.1216211`) |

## Queries used (reproducible)

1. **Search API (`POST https://search.rcsb.org/rcsbsearch/v2/query`):**
   - *Scytalone dehydratase:* `struct.title` `contains_phrase` `"scytalone dehydratase"`, sorted ascending by `rcsb_entry_info.resolution_combined` (`rows: 5`). Returned `1IDP`, `3EF8`, `3STD`, `6STD`, `7STD`.
   - *TAL effector:* `rcsb_entity_source_organism.taxonomy_lineage.name` `exact_match` `"Xanthomonas oryzae"` AND `struct.title` `contains_phrase` `"TAL effector"`, sorted ascending by resolution. Returned `3UGM`.
2. **Data GraphQL API (`POST https://data.rcsb.org/graphql`):**
   - Fetched `struct.title`, `exptl.method`, `rcsb_entry_info` (`resolution_combined`, `deposited_atom_count`, `polymer_entity_count_protein`), `rcsb_primary_citation` (`title`, `rcsb_journal_abbrev`, `year`, `pdbx_database_id_DOI`), `rcsb_accession_info.initial_release_date`, and `polymer_entities` organism/description fields for `3STD`, `3UGM`, and `1IDP`.
