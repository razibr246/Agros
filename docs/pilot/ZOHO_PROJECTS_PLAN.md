# Zoho Projects Blueprint — Agros

> **Current live status (checked `2026-12-27`):** `ZohoProjects_get_portals` returned `0` portals for both production
> and sandbox (`filter_user_portal: true`) on the connected Zoho Projects MCP account. No portal IDs or project IDs
> exist yet, and **no records were created or modified in Zoho Projects**.

## 1. Before creating the project

1. Confirm the Zoho account has created a Zoho Projects portal (or switch the MCP server URL to the matching data
   center: `zoho.com`, `zoho.eu`, `zoho.in`, `zoho.com.au`, `zoho.jp`, or `zohocloud.ca`).
2. Re-run `ZohoProjects_get_portals` and select the returned numeric `portal_id`.
3. Confirm owner, start/end dates, and visibility before approving any `create_project` call (per the Zoho Projects
   guardrails: never invent IDs, dates, owners, or budgets).

## 2. Proposed project structure (template only — not yet created)

**Suggested project name:** `Agros — Dhamrai Pilot & Production Readiness`  
**Scope:** Turn Agros's verified prototype (1,910 passing tests, live on Vercel) into a signed, human-reviewed
one-union pilot without claiming unverified results.

### Phase 1: Scientific & Safety Sign-Off
- **Task list:** `Literature & Rule Review`
  - Review all `24` verbatim passages in [`src/data/knowledge/passages.js`](../../src/data/knowledge/passages.js) (start with the `7` scanned-page BRRI passages read by eye) and set `reviewedBy` only after human verification.
  - Complete officer sign-off on updated crop limits in [`docs/REVIEW_LOG.md`](../REVIEW_LOG.md).
  - Verify [`docs/SCIENCE_OVERVIEW.md`](../SCIENCE_OVERVIEW.md) counts stay aligned via `node --test src/data/knowledge/passages.test.js`.

### Phase 2: Production Security & Integrations
- **Task list:** `Environment & Webhooks`
  - Configure `AUTH0_DOMAIN`, `AUTH0_AUDIENCE`, `UPSTASH_REDIS_REST_URL`/`TOKEN`, and `ZAPIER_WEBHOOK_URL`/`SECRET` in Vercel Production.
  - Import [`workflows/n8n/agros_events.json`](../../workflows/n8n/agros_events.json) (`/webhook/agros`) and [`workflows/n8n/agros_alert_pipeline.json`](../../workflows/n8n/agros_alert_pipeline.json) (`/webhook/agros-alerts`) with real secret placeholders replaced via n8n credentials.
  - Run `npm run check:deploy` and verify `/api/health` capabilities match intended live services.

### Phase 3: Dhamrai Union Pilot
- **Task list:** `Field Pilot & Devices`
  - Review and sign [`docs/pilot/PILOT_LOI_DHAMRAI_DRAFT.md`](PILOT_LOI_DHAMRAI_DRAFT.md) with the upazila agriculture office.
  - Compile and test-fit [`firmware/agros-field-station/cad/field_station_enclosure.scad`](../../firmware/agros-field-station/cad/field_station_enclosure.scad) in OpenSCAD (currently uncompiled source).
  - Collect season-long feedback and update [`docs/USER_TESTING.md`](../USER_TESTING.md) and [`docs/EVIDENCE.md`](../EVIDENCE.md) with measured outcomes only.

### Phase 4: Competition & Code Quality
- **Task list:** `CloudCamp & CI`
  - Connect **CodeRabbit** and **Stitch** plugins to activate automated PR reviews using [`.coderabbit.yaml`](../../.coderabbit.yaml) and [`DESIGN.md`](../../DESIGN.md).
  - Rehearse the 3-minute demo flow in [`docs/DEMO_SCRIPT.md`](../DEMO_SCRIPT.md) and verify online + offline PWA fallback.
  - Track open issues strictly against verified test counts and live screenshots.

## 3. Related documentation

- [`PILOT_LOI_DHAMRAI_DRAFT.md`](PILOT_LOI_DHAMRAI_DRAFT.md) — Draft Dhamrai union pilot letter.
- [`SCIENCE_OVERVIEW.md`](../SCIENCE_OVERVIEW.md) — Drift-tested scientific evidence index.
- [`FIELD_DEVICES.md`](../FIELD_DEVICES.md) — Eight field-device reference designs and checks.
- [`PRODUCTION.md`](../PRODUCTION.md) — Production deployment checklist.
