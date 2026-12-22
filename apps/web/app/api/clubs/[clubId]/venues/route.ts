import { and, eq } from "drizzle-orm";
import { clubs, getDb, venues } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { clubId: string } }): Promise<Response> {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    const db = getDb();
    const [club] = await db.select({ homeVenueId: clubs.homeVenueId }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    const rows = await db.select().from(venues).where(and(eq(venues.clubId, clubId), eq(venues.status, "active"))).orderBy(venues.name);
    return Response.json({ ok: true, venues: rows, homeVenueId: club?.homeVenueId ?? null });
  });
}

export async function PATCH(req: Request, { params }: { params: { clubId: string } }): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 200) : "";
    const address = typeof body?.address === "string" ? body.address.trim().slice(0, 500) : null;
    if (name.length < 2) return Response.json({ error: "invalid_request", message: "Enter a venue name." }, { status: 400 });
    const db = getDb();
    const [club] = await db.select({ homeVenueId: clubs.homeVenueId }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    let venueId = club?.homeVenueId ?? null;
    if (venueId) {
      const [updated] = await db.update(venues).set({ name, address }).where(and(eq(venues.id, venueId), eq(venues.clubId, clubId))).returning();
      if (!updated) venueId = null;
    }
    if (!venueId) {
      const [created] = await db.insert(venues).values({ clubId, name, address, status: "active" }).returning({ id: venues.id });
      venueId = created.id;
      await db.update(clubs).set({ homeVenueId: venueId, updatedAt: new Date() }).where(eq(clubs.id, clubId));
    }
    return Response.json({ ok: true, venueId, name, address });
  });
}
