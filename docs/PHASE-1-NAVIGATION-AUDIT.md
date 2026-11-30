# Phase 1 — Application Functionality & Navigation Audit

Date: 2026-11-27. Scope: public navigation + demo workspace routing.
Rule carried from Phase 0: no control may promise what it does not do.

## 1. Route inventory (all resolve)

| Route | Status |
|---|---|
| `/` landing | Live anchors + working CTAs (see §2) |
| `/entry-points` | Dual-entry explainer, links to `/overview` |
| `/sign-in`, `/sign-up` | Phase 1 placeholders — honest "not yet wired" cards linking onward; no credential fields, no fake auth |
| `/overview`, `/members`, `/teams`, `/fixtures`, `/calendar`, `/seasons`, `/payments`, `/reports`, `/website`, `/settings`, `/ask-ai` | Club Admin demo workspace, all reachable via sidebar |

## 2. Landing page link audit

- Nav anchors `#features` / `#audiences` / `#operations` / `#resources` — all targets exist.
- Nav CTA + hero primary → `/entry-points`. Hero secondary → `#features`.
- Closing CTAs → `/entry-points` + `/sign-up`. Nav "Sign in" → `/sign-in`.
- Footer columns are plain text, not links — no fake destinations.
- Hero/closing actions render as anchor-styled buttons (`a.tb-btn`), not
  dead `<Button>` elements, because `Button` renders `<button>` with no `href`.

## 3. Workspace control audit

- Sidebar: 11 Club Admin links, 1:1 with real routes. Other-role nav stubs
  (`league-admin`, `coach`, `member`) intentionally point at `/overview` —
  labelled stubs, to be replaced by role workspaces in Phase 3.
- Overview cross-links: View Schedule → `/fixtures`, Open Calendar →
  `/calendar`, Open Finance → `/payments`, Audit Log → `/reports`.
- Topbar: Ask AI → `/ask-ai`; bell → `/reports` (demo target, aria-labelled);
  profile menu → `/settings` ×2, `/` sign-out. Date pill is display-only text.
- Search input and member/report filter selects are decorative (single-option
  selects, unfiltered tables) and covered by the `DemoBanner` disclaimer on
  every page. No dead `<button>` promises an action it does not perform:
  Tabs, DropdownMenu, Drawer, and table rendering are all live client code.
- Ask-AI suggestion chips are `<span>`s inside a labelled demo container.

## 4. Known backend gaps (documented, not hidden)

Auth/identity, database, payments processing, notifications dispatch, website
builder publishing, and AI answers do not exist. `/sign-in` and `/sign-up`
say so explicitly and route onward instead of faking a form. Wiring these is
Phase 2+ work; package contracts (`@teambaze/auth`, `@teambaze/database`,
`@teambaze/payments`, `@teambaze/notifications`, `@teambaze/website-engine`)
are not to be filled in under a "navigation" task.

## 5. Phase 1 acceptance

- [ ] Visitor can travel landing → entry-points → workspace → sign-in/up placeholders with zero dead-ends (manual click-through).
- [ ] `npm run typecheck --workspace=@teambaze/web` passes (Topbar bell is now an anchor; no unclosed tags).
- [ ] `npm run build --workspace=@teambaze/web` passes.
- [ ] Visual pass of landing at 1440px + 390px against Figma frame 3:4
      (confirms 4 VERIFY copy tails flagged in `page.tsx`, card grid, nav).
