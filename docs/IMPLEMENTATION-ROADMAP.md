# TeamBaze Implementation Roadmap

Audit-first: complete `IMPLEMENTATION-AUDIT.md`, get approval, then build.

Binding constraints: AD-001 (one application, many workspaces) and AD-002
(dual entry: central portal + club-branded websites) — see ARCHITECTURE.md.
No separate per-role/per-club apps or auth systems at any phase.

- [ ] Phase 0 — Audit (first task: structure, status, stack, risks, phases, next steps)
- [ ] Phase 1 — Foundation and design system (tokens, shadcn/ui setup, layouts, Figma alignment)
- [ ] Phase 2 — Authentication, clubs, and tenant isolation (Composio validation, memberships, RLS eval). Includes: shared global identity (one account per email); club + team-scoped role assignments; verified domain mapping (`club_domains`); domain → club context resolution; workspace resolution; authorised multi-club switcher; secure cross-domain session/redirect handling. Domain is context only — never authorization.
- [ ] Phase 3 — Dashboard and membership (overview, member CRUD, registration). Workspaces per role (Platform Admin, Club Owner/Admin, Webmaster, Finance, Coach, Team Manager, Player, Parent/Guardian, Fan, Member), governed by club/team-scoped permissions.
- [ ] Phase 4 — Teams, squads, calendar, and fixtures (availability, matchday ops)
- [ ] Phase 5 — Payments and finance (abstraction, Stripe, webhooks, receipts, refunds, reporting)
- [ ] Phase 6 — Website builder and public websites (blocks, media, nav, preview, draft/publish). Includes: club-branded login/registration entry; public browsing (info, teams, fixtures, news, media, contact, join); custom-domain connect + verification; central-portal onboarding flow (create club → configure → build site → publish → connect domain).
- [ ] Phase 7 — Reports and analytics
- [ ] Phase 8 — AI assistant (permission-aware tools, confirmation gates)
- [ ] Phase 9 — Security, testing, deployment, production readiness (Cloudflare + VPS)
