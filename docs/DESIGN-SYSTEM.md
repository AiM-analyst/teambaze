# TeamBaze Design System (Phase 0)

Canonical source: `apps/web/styles/tokens.css`. No duplicate theme definitions —
every component and page consumes these vars; nothing hard-codes a brand hex.

## Provenance

Reconciled from Figma **Brand & UI Design System** (node `3:6875`, text extraction)
against the scaffold's `tokens.css`. Figma MCP hit the Starter-plan rate limit,
so facts come from saved extraction artifacts; the brand PNG (`tb-3-6875-brand.png`)
visually reads as sign-in screens and does **not** match its node description —
token facts below are from text, not pixels. A second visual pass is recommended
when API access restores.

## Figma ↔ repo conflicts and resolutions

| Token | Figma (3:6875) | Repo scaffold | Resolution |
|---|---|---|---|
| Midnight Navy | `#080E1A` | `#0B1220` | Figma value → `--tb-navy-950`; repo kept as `--tb-navy` alias + `--tb-navy-900` (sidebar equivalent) |
| Signal Teal/Mint | `#00E599` | `#29D9B2` | Figma value → `--tb-mint` primary; repo kept as `--tb-teal` alias + `--tb-mint-400` |
| Electric Periwinkle | `#1F4ED8` | `#8295FF` | Figma value → `--tb-periwinkle-600`; repo kept as `--tb-periwinkle` alias + `--tb-periwinkle-300` |
| Ivory Mist | `#F1F3FF` | `#F6F8FC` | Figma value → `--tb-ivory`; repo kept as `--tb-ivory-soft` alias |
| Neutral Slate | `#E3E8FA` | `#64748B` | Figma value → `--tb-slate-100`; repo `#64748B` kept as `--tb-text` alias (operational text) |
| Alert Crimson `#BA1A1A`, Border Grey `#E2E8F0` | same | same | No conflict; kept as `--tb-crimson`, `--tb-border` |

Usage per Figma: navy = structural nav / dark workpads / headers; mint = match
tags, live feeds, primary actions; periwinkle = away tags, fixture analytics,
metrics; ivory = resting cards, high-legibility sheets.

## Typography

Space Grotesk (displays) + Inter (operational UI), loaded via `next/font` in
`apps/web/app/layout.tsx`. Tabular numerals for metric values (`78' 24"`, `$12,480`).

## Scale

- Spacing: 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 (`--tb-space-1` … `--tb-space-16`).
- Radius: 8 / 12 / 16 / pill.
- Shadows: card, popover, halo (mint glow on primary-button hover, Figma spec).
- Breakpoints: 720 (mobile) / 1024 (tablet, sidebar → drawer) / 1440 (desktop).

## Button states (Figma INTERACTIVE BUTTONS)

Primary: mint fill, navy text, pill. Hover: scale 1.02 + halo + arrow nudge.
Loading: indeterminate spinner, subdued background, pointer suspended. Disabled:
de-emphasized fill, disabled cursor. Social: white fill for provider buttons
(Monday/Google/Microsoft sign-in rows).
