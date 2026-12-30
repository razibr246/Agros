# Documentation

Start with the project [`README`](../README.md): what Agros is, the challenge line by line, how to run it. Then, by what you need:

## For judges

| Document | What it covers |
| --- | --- |
| [`CLOUDCAMP_CONGRESS.md`](CLOUDCAMP_CONGRESS.md) | The CloudCamp Congress entry sheet |
| [`JUDGE_QA.md`](JUDGE_QA.md) | Questions judges ask, with answers |
| [`DEMO_SCRIPT.md`](DEMO_SCRIPT.md) | The three-minute demo |
| [`EVIDENCE.md`](EVIDENCE.md) | The evidence sheet: datasets, assumptions, and what was measured |
| [`BUSINESS_MODEL.md`](BUSINESS_MODEL.md) | Business model and global readiness |
| [`PROJECT_MENTOR_GUIDE.md`](PROJECT_MENTOR_GUIDE.md) | A guide for mentors and judges |

## AI

| Document | What it covers |
| --- | --- |
| [`AGROS_LLM.md`](AGROS_LLM.md) | Agros's own language model, the Chakra council, and what each training round scored |
| [`TRAINING_DATA.md`](TRAINING_DATA.md) | The public datasets the training jobs download, and their size |
| [`ALGORITHMS.md`](ALGORITHMS.md) | Algorithms added in December 2026 |
| [`VOICE.md`](VOICE.md) | The Bangla voice assistant for farmers and officers |
| [`MCP.md`](MCP.md) | Agros tools for other AI agents (Model Context Protocol) |
| [`MCP_OPS_SERVER.md`](MCP_OPS_SERVER.md) | The field operations MCP server |
| [`ETHICAL_AI.md`](ETHICAL_AI.md) | Ethical AI in Agros |
| [`AGENTIC_THREAT_MODEL.md`](AGENTIC_THREAT_MODEL.md) | Threats to an AI agent (OWASP Top 10 for Agentic Applications) and what stops each |

## Science and data

| Document | What it covers |
| --- | --- |
| [`SCIENCE_OVERVIEW.md`](SCIENCE_OVERVIEW.md) | Drift-tested index of Agros's scientific evidence by domain (literature, structural biology, chemistry, genomics, and honest gaps) |
| [`DATA_SOURCES.md`](DATA_SOURCES.md) | Every data file: source, dates, whether it is real, rule or sample, and the script that makes it |
| [`DATA.md`](DATA.md) | A short overview of the data |
| [`PATHOGEN_STRUCTURES.md`](PATHOGEN_STRUCTURES.md) | Verified RCSB PDB 3D structures for rice blast and bacterial leaf blight pathogens (research reference) |
| [`THRESHOLDS.md`](THRESHOLDS.md) | Every crop limit and assumption behind the advice, with its source |
| [`RADAR.md`](RADAR.md) | The Aman rain-onset rule and Ropon Radar |
| [`REVIEW_LOG.md`](REVIEW_LOG.md) | Who has reviewed the crop rules and soil assumptions |
| [`USER_TESTING.md`](USER_TESTING.md) | Testing with farmers and officers |

## Running and building

| Document | What it covers |
| --- | --- |
| [`PRODUCTION.md`](PRODUCTION.md) | Going live for a large public audience |
| [`SECURITY.md`](SECURITY.md) | Security and deployment status |
| [`CHANGELOG.md`](CHANGELOG.md) | Dated changes |
| [`REDESIGN_PLAN.md`](REDESIGN_PLAN.md) | The redesign of the public, farmer and officer pages |
| [`DESIGN.md`](../DESIGN.md) | Extracted design system tokens (palette, typography, motion, brand mark) for Stitch and UI contributors |
| [`FARMER_UPDATE.md`](FARMER_UPDATE.md) | The Farmer's Update page: plan and unbuilt ideas |
| [`MOBILE_APP_DESIGN.md`](MOBILE_APP_DESIGN.md) | Mobile app design specification |
| [`MOZARK_QA_PLAN.md`](MOZARK_QA_PLAN.md) | QA plan |
| [`MEMORY_BANK.md`](MEMORY_BANK.md) | The AI development memory bank |
| [`MERGE.md`](MERGE.md) | How the three projects became one repository |

## Field pilots and partners

| Document | What it covers |
| --- | --- |
| [`FIELD_DEVICES.md`](FIELD_DEVICES.md) | Our own field devices: how they connect, circuits, 3D designs, what was and was not checked |
| [`pilot/PILOT_LOI_TEMPLATE.md`](pilot/PILOT_LOI_TEMPLATE.md) | Pilot letter of intent and field outcome sheet, blank |
| [`pilot/PILOT_LOI_DHAMRAI_DRAFT.md`](pilot/PILOT_LOI_DHAMRAI_DRAFT.md) | A draft letter for a one-union pilot in Dhamrai |
| [`pilot/ZOHO_PROJECTS_PLAN.md`](pilot/ZOHO_PROJECTS_PLAN.md) | Zoho Projects milestone blueprint and MCP setup checklist (template only; no live portal yet) |
| [`pilot/NRB_CONTRIBUTION_FORM.md`](pilot/NRB_CONTRIBUTION_FORM.md) | The NRB collaboration form, to be filled by the team member |

## Earlier events

| Document | What it covers |
| --- | --- |
| [`SUBMISSION.md`](SUBMISSION.md) | NASA Space Apps 2026 submission kit |
| [`events/NASA_4MIN_JUDGING_VIDEO.md`](events/NASA_4MIN_JUDGING_VIDEO.md) | Judging videos |
| [`events/STORY_VOICE.md`](events/STORY_VOICE.md) | Narration and video kit for the field story |
| [`events/AI_FEST_DIU.md`](events/AI_FEST_DIU.md) | DIU AI Fest, 12 December 2026 |
| [`events/DMIPN_FEST_2027.md`](events/DMIPN_FEST_2027.md) | Dr. M. I. Patwari National FEST 2027 — Project Showcasing demo & judge alignment |
| [`events/PARITY.md`](events/PARITY.md) | Feature parity for the foreign section, since removed from the app |

## Folders

| Folder | What is in it |
| --- | --- |
| [`pilot/`](pilot/) | Letters, forms and plans for field pilots and partners |
| [`events/`](events/) | Papers from earlier events |
| [`evidence/`](evidence/) | Raw measured numbers (JSON), written by `npm run evidence` |
| [`governance/`](governance/) | The register of every AI model and endpoint |
| [`design/`](design/), [`prompts/`](prompts/), [`n8n/`](n8n/) | Figma notes, picture prompts, the master n8n workflow |
| [`screenshots/app/`](screenshots/app/) | One picture of every panel, taken from the live site by `npm run photos:readme`; `screenshots/earlier/` keeps older ones |

For code: [`AGENTS.md`](../AGENTS.md) (the guide for every developer and coding agent), [`scripts/README.md`](../scripts/README.md)
(every data and photo script), [`notebooks/README.md`](../notebooks/README.md) (model training) and
[`src/data/README.md`](../src/data/README.md) (every data folder).
