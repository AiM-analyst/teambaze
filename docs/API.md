# TeamBaze API

Route handlers live in `apps/web/app/api`. All endpoints enforce the
four-step tenant check (user → active club → membership → permission).

## Conventions (Phase 2+)

- `GET /api/:clubSlug/<resource>` — list (club-scoped, paginated)
- `POST /api/:clubSlug/<resource>` — create (validated, permission-checked)
- `PATCH /api/:clubSlug/<resource>/:id` — update
- `DELETE /api/:clubSlug/<resource>/:id` — soft-delete where applicable
- Errors: `{ "error": { "code": "...", "message": "..." } }` with correct HTTP status.
- Webhooks (`/api/webhooks/stripe`): raw-body signature validation, idempotent.

Full endpoint reference to be generated as routes land.
