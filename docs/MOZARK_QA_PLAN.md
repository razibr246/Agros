# Agros QA Plan (Mozark TCM Workspace)

Structured test management and release verification for **Agros** (CloudCamp Congress AI Builder 2026 — Climate Smart Farming), managed in **Mozark MCP**.

## Mozark Workspace

- **Organization ID:** `663b31bb-5ca7-4b26-a6cb-9564e3a334f3` (`FanOrganization_a334f3`)
- **Project ID:** `7318a52d-c4a8-4e55-a37b-a6b4901ec8c2` (`Starter Project`)
- **App ID:** `59377fd1-8544-4a64-8d7c-73d5178386a1` (`Starter App`)

## Folders

| Folder | ID | Scope |
| --- | --- | --- |
| Public Home & Responsive QA | `6b2805dfd33c7dd563431075` | Navbar, Doyel caret, Quick Jump, LiveStrip, DecisionSandbox, SiteFooter |
| Farmer Core & Crop Doctor | `6b2805e0d33c7dd56343107b` | On-device ONNX inference, quality gate, 95% field gate, officer routing |
| Officer Portal & Ropon Radar | `6b2805e011fef15adf4eec24` | Ropon Radar anchors, Triage Unicode SMS, approval gate on briefs |
| Chakra AI & Safety Guards | `6b2805e1d33c7dd563431081` | Hybrid RAG (`BM25 + e5` weighted RRF), `replyCheck`, citation guards |
| Market & Supply Chain Roles | `6b2805e2d33c7dd563431087` | Buyer, Seller compliance, Cold Store SHA-256 receipts, Driver, Bank |

## Requirements

| ID | Title | Priority |
| --- | --- | --- |
| `REQ-1` | Responsive Multi-Viewport & Reduced-Motion Accessibility | High |
| `REQ-2` | Grounded Chakra AI, Hybrid RAG & Safety Red-Lines | Critical |
| `REQ-3` | Crop Doctor On-Device Inference & 95% Field Gate | Critical |
| `REQ-4` | Offline-First PWA & Cross-Role Seed-to-Sale Sync | High |

## Test Plan

- **`TP-1`:** `Agros CloudCamp Congress 2026 Release QA Plan` (Priority: Critical, linked to `REQ-1`–`REQ-4` and `TC-1`–`TC-6`)

## Test Cases

| ID | Title | Type | Priority | Linked Req | Latest Status |
| --- | --- | --- | --- | --- | --- |
| `TC-1` | Public Home multi-viewport navbar, Doyel caret & Quick Jump animations | Automated | High | `REQ-1` | Passed (Playwright 6 viewports + 8/8 animated icons, commit `a353aef`) |
| `TC-2` | LiveStrip 3-place scenes & 7-division DecisionSandbox switching | Manual | High | `REQ-1` | Verified (`cad040d`, 0 console errors) |
| `TC-3` | Crop Doctor on-device gate, quality check & officer routing | Manual | Critical | `REQ-3` | Ready for real-device Optics/Appium run |
| `TC-4` | Chakra hybrid RAG accuracy & `replyCheck` red-line guard | Automated | Critical | `REQ-2` | Passed (`fc0a1ac`, `57/65` hit@1, `65/65` top 3) |
| `TC-5` | Officer Ropon Radar, Triage Unicode SMS & approval gate | Manual | High | `REQ-4` | Ready for release run |
| `TC-6` | Seed-to-sale cross-role flows: Buyer, Seller, Cold Store, Driver & Bank | Manual | High | `REQ-4` | Ready for release run |

## Quick Commands

```bash
# Automated CI gate (matches .github/workflows/check.yml)
npm audit --omit=dev --audit-level=high
npm test
npm run build

# Focused RAG + safety verification (TC-4)
node --test src/engine/semanticSearch.test.js src/engine/ragRetrieve.test.js src/engine/replyCheck.test.js
```
