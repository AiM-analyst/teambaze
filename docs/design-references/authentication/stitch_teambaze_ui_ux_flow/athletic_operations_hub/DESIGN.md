---
name: Athletic Operations Hub
colors:
  surface: '#f9f9ff'
  surface-dim: '#d4daeb'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f1f3ff'
  surface-container: '#e9edff'
  surface-container-high: '#e3e8fa'
  surface-container-highest: '#dde2f4'
  on-surface: '#161c28'
  on-surface-variant: '#3b4a41'
  inverse-surface: '#2a303e'
  inverse-on-surface: '#edf0ff'
  outline: '#6b7b70'
  outline-variant: '#bacbbe'
  surface-tint: '#006c46'
  primary: '#006c46'
  on-primary: '#ffffff'
  primary-container: '#00e599'
  on-primary-container: '#00613e'
  inverse-primary: '#00e297'
  secondary: '#1f4ed8'
  on-secondary: '#ffffff'
  secondary-container: '#4169f2'
  on-secondary-container: '#fffbff'
  tertiary: '#565d79'
  on-tertiary: '#ffffff'
  tertiary-container: '#c1c8e8'
  on-tertiary-container: '#4c536f'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#4dffb2'
  primary-fixed-dim: '#00e297'
  on-primary-fixed: '#002112'
  on-primary-fixed-variant: '#005234'
  secondary-fixed: '#dde1ff'
  secondary-fixed-dim: '#b7c4ff'
  on-secondary-fixed: '#001453'
  on-secondary-fixed-variant: '#0038b7'
  tertiary-fixed: '#dbe1ff'
  tertiary-fixed-dim: '#bec5e5'
  on-tertiary-fixed: '#131a33'
  on-tertiary-fixed-variant: '#3e4660'
  background: '#f9f9ff'
  on-background: '#161c28'
  surface-variant: '#dde2f4'
typography:
  headline-xl:
    fontFamily: Space Grotesk
    fontSize: 44px
    fontWeight: '700'
    lineHeight: 52px
    letterSpacing: -0.03em
  headline-xl-mobile:
    fontFamily: Space Grotesk
    fontSize: 32px
    fontWeight: '700'
    lineHeight: 38px
    letterSpacing: -0.02em
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 28px
    fontWeight: '700'
    lineHeight: 34px
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: Space Grotesk
    fontSize: 22px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.01em
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 26px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Space Grotesk
    fontSize: 16px
    fontWeight: '600'
    lineHeight: 22px
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: 24px
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: 20px
  body-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '400'
    lineHeight: 18px
  label-lg:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: 0.01em
  label-md:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.02em
  label-sm:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 14px
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2rem
  space-2xl: 3rem
---

## Brand & Style

This design system embodies the high-tempo, data-driven discipline of professional sports clubs, athletic academies, and multi-sport tournament organizers. Built for athletic directors, coaches, and sports operations managers, the interface bridges stadium energy with executive SaaS precision. 

The aesthetic is a hybrid of **Modern Athletic Tech** and **Corporate Performance Dashboarding**:
- Deep, concentrated stadium-night backgrounds (`#080E1A` to `#0B132B`) provide dramatic contrast for marketing and navigation surfaces.
- Main dashboard workspaces utilize crisp, airy surfaces (`#F8FAFC` to `#FFFFFF`) to ensure prolonged operational legibility without cognitive fatigue.
- Punchy, high-visibility neon accents—led by Signal Mint and Electric Periwinkle—communicate momentum, match readiness, and live telemetry.
- Architectural layout balance relies on structured density, deliberate border strokes (0.5px to 1px), and rhythmic card modules.

## Colors

The palette balances athletic vigor with clean SaaS functional clarity:

- **Signal Mint (`#00E599` / `#29D9B2`):** Primary action color, active navigation indicator, success tags, positive delta stats (`+18%`), and core brand elements.
- **Electric Periwinkle (`#4F75FF` / `#8295FF`):** Secondary interactive layer, utility indicator, quick action icon backgrounds, and event-focused tags.
- **Midnight Navy Spectrum (`#080E1A` to `#0B132B`):** Structural canvas for persistent dark sidebars, dark mobile navbars, promotional display cards, and high-contrast typography.
- **Workspace Tones:** Canvas foundation at `#F4F6F9`, card surface at `#FFFFFF`, with micro-borders at `#E2E8F0` to prevent visual bleeding.
- **Badge Accents:** Dedicated light tinted pastels for status indicators (e.g., `#E6FBF4` for Home matches and active metrics; `#EEF2FF` for Away and secondary match fixtures).

## Typography

The type system blends athletic grit with data-heavy clarity:

- **Display & Headlines (`Space Grotesk`):** Delivers geometric confidence, sharp terminals, and technological sports character. Used for greeting titles (`Welcome back, Coach 👋`), metric values, match scoreboards, and section banners.
- **Body & Labels (`Inter`):** Selected for structural legibility across administrative rosters, match tables, metadata lines, and interactive button badges.
- **Numbers & KPI Displays:** Numeric data within KPI blocks utilizes tabular figures (`tnum`) in Space Grotesk Bold, ensuring clean alignment across comparative columns.

## Layout & Spacing

The platform uses a split-environment architecture:
1. **Desktop Shell:** A fixed 260px Midnight Navy navigation rail (`#080E1A`) anchored to the left, paired with an adaptable multi-column canvas for dashboard analytics.
2. **Main Work Area:** A 12-column responsive grid system with `1.25rem` gutters. Top KPI blocks occupy a 3- or 4-column span; detailed feeds (e.g., Upcoming Fixtures and Quick Actions) distribute into 7-column and 5-column pairings.
3. **Mobile & App Shell:** Collapses to a single-column layout with fixed top bar, bottom sheet action triggers, and horizontal scroll carousels for stat modules.

## Elevation & Depth

Visual hierarchy uses clean surface elevation rather than heavy drop shadows:

- **Base Work Surface:** Flat `#F4F6F9` background canvas.
- **Card Tier 1 (Metrics & Content Containers):** Solid `#FFFFFF` fill with an ultra-subtle border stroke (`1px solid #EAEFF5`) and an ambient, diffused shadow: `0 4px 20px -2px rgba(11, 19, 43, 0.04)`.
- **Card Tier 2 (Interactive Row Units & Tiles):** Nested `#F8FAFC` background shifting to `#FFFFFF` on hover, paired with an outline transition to Signal Mint (`#00E599`).
- **Sidebar & Dark Modules:** Deep midnight tone (`#080E1A`) with soft inner lighting: `inset 0 1px 0 rgba(255, 255, 255, 0.04)`.
- **Active Navigation Pill:** Backlit by a low-opacity neon halo: `0 4px 14px 0 rgba(0, 229, 153, 0.35)`.

## Shapes

The shape system balances modern structural panels with smooth touch surfaces:

- **Dashboard Cards & Large Containers:** Standardized at `rounded-lg` (16px / 1rem) for an approachable, polished look.
- **Quick Action Boxes & Avatar Containers:** Standardized at `rounded` (8px to 12px) to frame icons and team crests.
- **Badges, Match Tags, & CTAs:** Fully rounded pill shapes (`rounded-full` / 9999px) for status indicators like "Home" / "Away" badges, delta tags (`↑ +18%`), and primary buttons.

## Components

### Buttons & Action Triggers
- **Primary CTA:** Solid Signal Mint (`#00E599`) fill, Midnight Navy text (`#080E1A`), bold weight, pill-shaped geometry (`rounded-full`), with right-aligned directional micro-arrows.
- **Quick Action Tiles:** Full-width light cards with an Electric Periwinkle tinted icon container (`#EEF2FF`), clear title, and neutral hover state transition.
- **Sidebar Nav Items:** Deep slate base with rounded pill hover highlights; the active route takes a prominent Signal Mint fill with midnight text.

### KPI Metric Cards
- Stacked architecture: Top label in neutral muted Inter (`#64748B`), centered large metric value in Space Grotesk Bold (`#080E1A`), paired with a right-aligned rounded circle housing an iconography badge.
- Bottom sub-line features a green trend delta pill badge with directional arrow.

### Fixtures & Event Lists
- Linear horizontal row cards containing:
  - Left: Date and time stamp in body-sm.
  - Center: Matchup display with team crest badge icon and club titles.
  - Right: Pill-shaped status indicator (Mint for "Home", Soft Periwinkle for "Away").

### Form Fields & Search
- Inputs feature a crisp white base, 1px border (`#E2E8F0`), with an active focus ring in Signal Mint (`#00E599`).