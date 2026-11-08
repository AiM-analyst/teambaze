# TeamBaze — Everything Behind the Game.

A multi-tenant sports club operations platform: club administration, memberships,
teams & squads, fixtures & matchday, payments & finance, reports & analytics,
AI-powered club assistance, and club website creation, management, and publishing.

Cricket is the initial product focus. The platform is designed to support
multiple sports over time.

> This repository is a working product build, not a UI prototype. Correctness,
> security, maintainability, and alignment with the approved TeamBaze UI/UX
> take priority over speed.

---

## Quick links

- [Implementation Master Prompt](docs/IMPLEMENTATION-MASTER-PROMPT.md) — the full build brief
- [Architecture](docs/ARCHITECTURE.md)
- [Database](docs/DATABASE.md)
- [API](docs/API.md)
- [Security](docs/SECURITY.md)
- [Implementation Roadmap](docs/IMPLEMENTATION-ROADMAP.md)
- [Implementation Audit](docs/IMPLEMENTATION-AUDIT.md)

---

## Tech stack

| Layer            | Technology                          |
|------------------|-------------------------------------|
| Language         | TypeScript (strict)                 |
| Frontend         | React + Next.js                     |
| Styling          | Tailwind CSS                        |
| UI components    | shadcn/ui + Radix UI                |
| Database         | PostgreSQL                          |
| Auth             | Composio (subject to capability validation) |
| File storage     | R2-compatible object storage        |
| Background jobs  | Redis + BullMQ                      |
| Payments         | Stripe (via provider abstraction)   |
| AI               | OpenAI API                          |
| Deployment       | Cloudflare + VPS                    |

Architecture: modular monolith. No microservices without a clear technical requirement.

---

## Brand identity

| Token           | Value     |
|-----------------|-----------|
| Midnight Navy   | `#0B1220` |
| Signal Teal     | `#29D9B2` |
| Electric Periwinkle | `#8295FF` |
| Ivory Mist      | `#F6F8FC` |
| Slate           | `#64748B` |
| Border Grey     | `#E2E8F0` |

- Headings: **Space Grotesk**
- Body: **Inter**
- Tagline: *Everything Behind the Game.*

See `apps/web/styles/tokens.css` for the canonical token definitions.

---

## Repository structure

```text
teambaze/
├── apps/
│   └── web/                  # Next.js application
│       ├── app/
│       │   ├── (auth)/       # Sign in, sign up, callbacks
│       │   ├── (dashboard)/  # overview, members, teams, calendar,
│       │   │                 # fixtures, payments, reports, website, settings
│       │   ├── (public-sites)/ # Rendered club websites
│       │   └── api/          # Route handlers
│       ├── components/
│       └── styles/
├── packages/
│   ├── database/             # Schema, migrations, queries
│   ├── auth/                 # Authentication logic
│   ├── permissions/          # Roles, permissions, tenant scoping
│   ├── ui/                   # Shared design-system components
│   ├── shared-types/         # Cross-package TypeScript types
│   ├── website-engine/       # Website builder engine
│   ├── payments/             # Provider abstraction + Stripe
│   ├── notifications/        # Email / messaging jobs
│   └── ai/                   # TeamBaze AI tools (permission-aware)
├── workers/
│   └── jobs/                 # BullMQ background jobs
├── tests/
├── docs/
├── package.json
└── README.md
```

---

## Getting started

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+

### 1. Clone

```bash
git clone https://github.com/<your-org>/teambaze.git
cd teambaze
```

### 2. Install

```bash
npm install
```

### 3. Configure

```bash
cp .env.example .env
# Fill in database, Redis, Stripe, OpenAI, storage, and auth values.
# Never commit .env. Never hard-code API keys.
```

### 4. Database

```bash
npm run db:migrate
```

### 5. Run

```bash
npm run dev
```

---

## Multi-tenancy (non-negotiable)

Every request must validate, in order:

1. The authenticated user
2. The active club
3. The user's membership in that club
4. The permissions required for the requested action

All club-owned records are scoped to their club. Never rely on frontend
checks alone for authorization. PostgreSQL Row-Level Security is evaluated
as an additional safeguard. See [SECURITY.md](docs/SECURITY.md).

---

## Payments

The finance module uses a provider abstraction so additional providers can
be added without rewriting it. A payment is **not** treated as completed
until the provider confirms it or an authorized user verifies a manual
payment. Webhooks require signature validation and idempotent processing.
See [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## TeamBaze AI

The assistant accesses club data only through controlled, permission-aware
tools — never unrestricted database access. Actions involving financial
changes, publishing, sending messages, or changing permissions require a
preview and explicit confirmation. Never claim an action completed unless
the system confirms success.

---

## Engineering standards

- Strict TypeScript, clean modular code, reusable components
- Server-side validation for everything
- Database migrations for every schema change
- Automated tests, error handling, logging
- Responsive, accessible UI
- Secure secret management — no hard-coded keys, no fake production integrations
- No mock data in production workflows unless explicitly marked as demo data
- No placeholder buttons or non-functional screens for critical functionality

---

## Contributing

1. Read `docs/IMPLEMENTATION-AUDIT.md` before making architectural changes.
2. Keep docs (`ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`,
   `IMPLEMENTATION-ROADMAP.md`) updated when implementation changes materially.
3. Major architectural changes require approval — propose first, build second.

---

## License

TBD — choose a license before public launch. Until then, all rights reserved.
