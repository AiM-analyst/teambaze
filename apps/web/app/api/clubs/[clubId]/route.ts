/**
 * GET   /api/clubs/:clubId — read the club profile.
 * PATCH /api/clubs/:clubId — partially update the club profile.
 *
 * Authorization contract (enforced by withClubAccess → requireClubAccess):
 * 1. authenticated user (401 otherwise)
 * 2. ACTIVE membership in :clubId (403 otherwise — the path param is a
 *    lookup key, never proof of access)
 * 3. `club.view` for reads / `club.manage` for writes (403 otherwise,
 *    and an explicit deny override wins over any role grant)
 * 4. every query filtered by the AUTHORISED clubId from the handler
 *    context — never a re-read of the URL or body
 *
 * PATCH is partial: only supplied fields change. Protected system fields
 * (id, slug, clubStatus, ownerUserId, createdAt, updatedAt) are rejected
 * with 400, never silently ignored — see lib/club-config.ts.
 */
import { eq } from "drizzle-orm";
import { clubs, getDb, type NewClub } from "@teambaze/database";
import { withClubAccess } from "../../../../lib/club-route";
import { serialiseProfile, validateClubPatch } from "../../../../lib/club-config";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const NOT_FOUND = () =>
  Response.json({ error: "not_found", message: "Club not found." }, { status: 404 });

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    const [row] = await getDb().select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (!row) return NOT_FOUND();
    return Response.json({ ok: true, clubId, profile: serialiseProfile(row) });
  });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return Response.json(
        { error: "invalid_request", message: "Request body must be valid JSON." },
        { status: 400 },
      );
    }

    const parsed = validateClubPatch("profile", body);
    if (!parsed.ok) {
      return Response.json(
        { error: "invalid_request", message: "One or more fields are not valid.", fields: parsed.errors },
        { status: 400 },
      );
    }

    const patch = { ...parsed.values, updatedAt: new Date() } as Partial<NewClub>;
    const [row] = await getDb()
      .update(clubs)
      // Scoping: the authorised id is the only key we write against.
      .set(patch)
      .where(eq(clubs.id, clubId))
      .returning();
    if (!row) return NOT_FOUND();

    return Response.json({ ok: true, clubId, profile: serialiseProfile(row) });
  });
}
