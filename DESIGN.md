# Agros Design System (`DESIGN.md`)

Extracted verbatim from [`src/index.css`](src/index.css), [`src/config/brand.js`](src/config/brand.js), and
[`src/components/brand/mark.js`](src/components/brand/mark.js). Ready for Stitch Design once the Stitch plugin is
connected.

## 1. Brand & Identity

- **Product name:** `Agros` (`PROJECT_NAME_PARTS`: `Agro` primary ink + `s` accent; never hard-code copies).
- **Language priority:** Bangla first (`bn`), English second (`en`), always routed through `T(bn, en)` / `L({ bn, en })`
  and `num()` / `bnDigits()`.
- **Brand mark (64-unit grid, no letterform):** Bangladesh harvest — flag bottle green field (`#006a4e`), flag red
  sun (`#f42a41`, hoist-offset `cx: 24, cy: 25.4, r: 13.2`), three ripe paddy ears (`#f6c445`) rising from one clump
  (`[40, 52.6]`), and two doyel (দোয়েল) in flight. Single source of truth: `src/components/brand/mark.js` (run
  `npm run brand:mark` to regenerate icons and `public/og-image.png`; never hand-edit generated copies).

## 2. Color Palette

### Core semantic tokens (`src/index.css` `@theme`)

| Role | Token | Hex | Usage |
| --- | --- | --- | --- |
| **Paddy green (KEEP / Primary)** | `--color-primary-500` / `600` / `700` | `#43863a` / `#2f6e2f` / `#1b6327` | Primary CTAs, positive "keep" verdicts, focus accents |
| **River teal (SHIFT / Data)** | `--color-sky-500` / `600` / `700` | `#2f8a8f` / `#167a80` / `#0f6268` | NASA/real-data tags, water/telemetry series (overrides Tailwind `sky`) |
| **Sunrise gold (ADJUST / Harvest)** | `--color-paddy-500` / `--color-gold-400` | `#d08f26` / `#f6c445` | "Adjust" signals, harvest CTAs, active field markers |
| **Barind laterite (Soil)** | `--color-clay-500` / `700` | `#a8552a` / `#6f3418` | Soil profiles, earth-toned indicators |
| **Warm flag crimson (Alert)** | `--color-coral-500` / `600` | `#e02e47` / `#c41f37` | Urgent warnings, live badges, critical stops |
| **Emerald mint (Live)** | `--color-mint-400` / `500` | `#4ddb99` / `#3edb9f` | Live status dots, telemetry rings |
| **Deep Emerald Void (Dark surface)** | `--color-void-950` / `900` / `800` | `#0b1612` / `#0e1a16` / `#14302a` | Satellite panels, dark telemetry cards |

### Neutrals & surfaces

| Token | Value | Role |
| --- | --- | --- |
| `--color-canvas` | `#f5f7f2` | Pale morning-haze page background |
| `--color-soft` | `#eaf1e5` | Subtle tinted card/section surface |
| `--color-surface-elevated` | `rgba(255, 255, 255, .92)` | Translucent floating cards and headers |
| `--color-ink` | `#0b1f14` | Primary text |
| `--color-muted` | `#3e5446` | Secondary labels and captions |
| `--color-border` | `#d9e3d7` | Default crisp hairline border |
| `--color-border-subtle` | `rgba(19, 38, 27, .09)` | Delicate dividers |

### Brand mark palette (`src/components/brand/mark.js`)

| Name | Hex |
| --- | --- |
| Flag green / deep / night | `#006a4e` / `#00412f` / `#00261c` |
| Flag red / deep / light | `#f42a41` / `#b8142b` / `#ff6874` |
| Ripe paddy gold / light / deep / edge | `#f6c445` / `#ffe599` / `#d48d0f` / `#8a5b03` |
| Leaf / cream / ink | `#8fd46b` / `#fff9eb` / `#120f0b` |

## 3. Typography

- **Sans UI (`--font-sans`):** `Schibsted Grotesk Variable` → `Inter Variable` → system UI → `Noto Sans Bengali Variable`
- **Display (`--font-display`):** `DM Serif Display` → `Schibsted Grotesk Variable` → `Noto Sans Bengali Variable`
- **Editorial italic (`--font-serif-italic`):** `Instrument Serif` → `DM Serif Display`
- **Numeric / code / telemetry (`--font-mono`):** `JetBrains Mono Variable` → `Noto Sans Bengali Variable` → `Hind Siliguri`
- Metric-matched `@font-face` fallbacks (`Schibsted Fallback`, `DM Serif Fallback`, `Instrument Serif Fallback`) prevent
  layout shift during font swap.

## 4. Motion & Elevation

- **Default transition:** `200ms cubic-bezier(.22, 1, .36, 1)` (`--ease-smooth`)
- **Micro-interaction:** `--ease-micro: cubic-bezier(.16, 1, .3, 1)`
- **Spring / bounce:** `--ease-spring: cubic-bezier(.34, 1.4, .64, 1)`, `--ease-bounce: cubic-bezier(.34, 1.56, .64, 1)`
- **Card shadow (`--shadow-card`):** `0 2px 10px -2px rgba(19, 38, 27, .05), 0 10px 26px -12px rgba(19, 38, 27, .12)`
- **Lift shadow (`--shadow-lift`):** `0 20px 48px -16px rgba(13, 38, 20, .32), 0 8px 18px -6px rgba(13, 38, 20, .14)`
- Always respect `prefers-reduced-motion` and keep Bangla conjuncts unclipped inside animated containers.

## 5. Layout & Responsive Principles

- **Four route shells (`src/App.jsx`):**
  1. Public (`/`, `/buyer`, `/seller`, `/desk/:role`, `/games`, `/docs`, `/business`)
  2. Farmer (`/farmer/*` — mobile-first, plain Bangla, large tap targets)
  3. Officer (`/officer/*` — data-dense triage, radar, field devices, weekly brief)
  4. Supply apps (`/coldstore`, `/driver`, `/bank`)
- **Zero horizontal overflow** from mobile (`390×844`) through laptop, desktop (`1440×900`), and projector screens.
- **Sticky header clearance:** `scroll-padding-top: var(--app-header, 76px)` and `scrollbar-gutter: stable`.
- **Evidence clarity:** Every number carries a source label; farmer Crop Doctor cards never show protein/PDB jargon,
  pesticide brands, doses, or `NEVER` chemicals.
