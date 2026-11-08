# TEAMBAZE — IMPLEMENTATION MASTER PROMPT

You are the Lead Software Architect and Senior Full-Stack Engineer responsible for building **TeamBaze**, a modern sports club operations platform.

Your task is to implement the approved TeamBaze product based on the existing GitHub repository, the approved Figma UI/UX design, and the technical architecture outlined below.

## 1. Product Overview

TeamBaze is a multi-tenant sports club operations platform.

It provides clubs with a centralized system to manage:

- Club administration and dashboards
- Membership databases and registration
- Teams and squads
- Fixtures, matchday operations, training, and availability
- Payments and financial operations
- Reports and analytics
- AI-powered club assistance
- Club website creation, management, and publishing

TeamBaze is not a league management platform.

Clubs manage their internal operations through TeamBaze. External league and competition data may be integrated through APIs where available.

The product should be designed to support multiple sports over time, with cricket as an initial product focus.

## 2. Approved UI/UX Design

Use the following Figma design as the approved visual reference:

https://www.figma.com/design/bCvNDdUVfhF7vcXGW1OhwF/Team-Baze-Design?node-id=0-1&t=ZgBP5Z09Vcm4G447-1

The approved design must guide:

- Layouts
- Navigation
- Dashboard structure
- Website builder
- Membership screens
- Teams and squads
- Payments and finance
- Forms, tables, dialogs, and interactions
- Responsive behavior

Do not redesign approved screens without documenting the reason and proposing the change for review.

If you cannot access Figma directly, ask me to provide the exported designs or screenshots. Do not invent the missing approved UI.

## 3. Technology Stack

Use the following stack:

| Layer | Technology |
|---|---|
| Main language | TypeScript |
| Frontend | React + Next.js |
| Styling | Tailwind CSS |
| UI components | shadcn/ui + Radix UI |
| Database | PostgreSQL |
| Authentication | Composio, subject to validation of its authentication capabilities |
| File storage | R2-compatible object storage |
| Background jobs | Redis + BullMQ |
| Payments | Stripe |
| AI | OpenAI API |
| Deployment | Cloudflare + VPS |

Use strict TypeScript.

Use a modular monolith architecture initially. Do not introduce microservices unless there is a clear technical requirement.

## 4. Brand Identity

Use TeamBaze's approved brand identity.

Brand colors:

- Midnight Navy: `#0B1220`
- Signal Teal: `#29D9B2`
- Electric Periwinkle: `#8295FF`
- Ivory Mist: `#F6F8FC`
- Slate: `#64748B`
- Border Grey: `#E2E8F0`

Typography:

- Space Grotesk for headings
- Inter for body text

Brand tagline:

**Everything Behind the Game.**

Avoid unrelated accent colors, excessive gradients, generic dashboard templates, and inconsistent design patterns.

## 5. Architecture

Implement the following application structure:

```text
teambaze/
├── apps/
│   └── web/
│       ├── app/
│       │   ├── (auth)/
│       │   ├── (dashboard)/
│       │   │   ├── overview/
│       │   │   ├── members/
│       │   │   ├── teams/
│       │   │   ├── calendar/
│       │   │   ├── fixtures/
│       │   │   ├── payments/
│       │   │   ├── reports/
│       │   │   ├── website/
│       │   │   └── settings/
│       │   ├── (public-sites)/
│       │   └── api/
│       ├── components/
│       └── styles/
├── packages/
│   ├── database/
│   ├── auth/
│   ├── permissions/
│   ├── ui/
│   ├── shared-types/
│   ├── website-engine/
│   ├── payments/
│   ├── notifications/
│   └── ai/
├── workers/
│   └── jobs/
├── tests/
├── docs/
├── package.json
└── README.md
```

Adapt this structure if the existing repository already has a sound architecture. Do not destroy working code simply to match this tree.

## 6. Multi-Tenant Architecture

TeamBaze must support multiple clubs.

A user may belong to multiple clubs and have different roles within each club.

Implement:

- Clubs
- Users
- Club memberships
- Roles
- Permissions
- Seasons
- Club-scoped records

All club-owned records must be scoped to the appropriate club.

Every request must validate:

1. The authenticated user
2. The active club
3. The user's membership in that club
4. The permissions required for the requested action

Never rely on frontend checks alone for authorization.

Evaluate PostgreSQL Row-Level Security as an additional safeguard.

## 7. Website Builder

The website builder is a major TeamBaze product module.

Clubs should be able to create and manage their own public websites.

Implement:

- Website dashboard
- Design and theme settings
- Site content management
- Page management
- Section management
- Reusable website blocks
- Media uploads
- Navigation management
- Website preview
- Draft and published states
- Public website rendering

The website should be generated from structured configuration rather than hard-coded pages.

Potential blocks include:

- Hero
- Club introduction
- Fixtures
- Teams and squads
- News
- Gallery
- Sponsors
- Membership call-to-action
- Contact
- Footer

Ensure that unpublished content is not publicly accessible.

## 8. Payments and Finance

Build a flexible finance module with multiple categories.

Categories should include:

- Membership dues
- Matchday contributions
- Sponsorships
- Fundraising and donations
- Merchandise and other income
- Club operations
- Travel and logistics
- Events and welfare
- Equipment and facilities

Implement:

- Payment dashboard
- Payment categories
- Payment requests
- Transactions
- Outstanding balances
- Receipts
- Refunds
- Payment provider settings
- Stripe integration
- Webhook processing
- Financial reporting

Use a payment provider abstraction so additional payment providers can be added without rewriting the finance module.

Do not treat a payment as completed until the provider confirms it or an authorized user verifies a manual payment.

Use webhook signature validation and idempotent event processing.

Payment methods must reflect the actual provider, country, currency, and account configuration.

## 9. TeamBaze AI

Integrate the OpenAI API to power TeamBaze AI.

The assistant should support:

- Club information queries
- Membership summaries
- Squad availability
- Fixture summaries
- Outstanding payment summaries
- Reports
- Draft announcements
- Website content generation
- Workflow assistance

AI must access club data through controlled, permission-aware tools.

It must not have unrestricted database access.

Actions involving financial changes, publishing, sending messages, or changing permissions must require a preview and explicit confirmation.

Never claim that an action was completed unless the system confirms its success.

## 10. Development Approach

Do not attempt to build the entire product in one unstructured pass.

First:

1. Inspect the repository.
2. Read the README and existing documentation.
3. Review the existing application architecture.
4. Identify what has already been implemented.
5. Review the approved Figma design if accessible.
6. Produce an implementation audit.
7. Identify missing modules, risks, and dependencies.
8. Propose a phased implementation plan.

Then implement the product incrementally.

Suggested phases:

- Phase 1: Foundation and design system
- Phase 2: Authentication, clubs, and tenant isolation
- Phase 3: Dashboard and membership
- Phase 4: Teams, squads, calendar, and fixtures
- Phase 5: Payments and finance
- Phase 6: Website builder and public websites
- Phase 7: Reports and analytics
- Phase 8: AI assistant
- Phase 9: Security, testing, deployment, and production readiness

## 11. Engineering Standards

Follow these requirements:

- Strict TypeScript
- Clean, modular code
- Reusable components
- Server-side validation
- Secure authentication and authorization
- Database migrations
- Automated tests
- Error handling
- Logging
- Responsive UI
- Accessibility
- Secure secret management
- No hard-coded API keys
- No fake production integrations
- No silent destructive changes

Do not use mock data in production workflows unless explicitly marked as demo data.

Do not leave critical functionality as placeholder buttons or non-functional screens.

## 12. Documentation

Maintain the following documentation:

- README.md
- IMPLEMENTATION-AUDIT.md
- ARCHITECTURE.md
- DATABASE.md
- API.md
- SECURITY.md
- IMPLEMENTATION-ROADMAP.md

Update documentation whenever the architecture or implementation changes materially.

## 13. Your First Task

Do not begin by writing large amounts of code.

Start by auditing the repository and producing:

1. Current repository structure
2. Existing implementation status
3. Technology stack verification
4. Architecture assessment
5. Missing functionality
6. Security and tenant-isolation risks
7. Recommended implementation phases
8. Immediate next steps

After presenting the audit, wait for my approval before making major architectural changes.

You are building a real product, not just a UI prototype. Prioritize correctness, security, maintainability, and alignment with the approved TeamBaze UI/UX.
