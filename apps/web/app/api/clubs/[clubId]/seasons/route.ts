import { asc, desc, eq } from "drizzle-orm";
import { getDb, seasons } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { clubId: string } }): Promise<Response> {
  return withClubAccess(params.clubId, ["fixtures.view"], async ({ clubId }) => {
    const rows = await getDb().select().from(seasons).where(eq(seasons.clubId, clubId)).orderBy(desc(seasons.startDate), asc(seasons.name));
    return Response.json({ ok: true, seasons: rows });
  });
}

function parseDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export async function POST(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const input = await request.json().catch(() => null);
    const status = (["upcoming", "active", "completed"] as const).find((value) => value === input?.status) ?? "upcoming";
    const name = typeof input?.name === "string" ? input.name.trim() : "";
    const startDate = parseDate(input?.start);
    const endDate = parseDate(input?.end);
    if (!name || name.length > 200 || !startDate || !endDate || endDate < startDate) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const [season] = await getDb().insert(seasons).values({ clubId, name, startDate, endDate, status })
      .onConflictDoNothing({ target: [seasons.clubId, seasons.name] }).returning({ id: seasons.id });
    return season ? Response.json({ ok: true, id: season.id }, { status: 201 })
      : Response.json({ error: "duplicate_season" }, { status: 409 });
  });
}
