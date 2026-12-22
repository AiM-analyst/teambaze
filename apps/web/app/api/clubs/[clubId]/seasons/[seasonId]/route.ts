import { and, eq, ne } from "drizzle-orm";
import { getDb, seasons, writeAuditLog } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string; seasonId: string };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["upcoming", "active", "completed", "archived"] as const;
type SeasonStatus = (typeof STATUSES)[number];

function parseDate(value: unknown): Date | null | "invalid" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "invalid";
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : "invalid";
}

function invalidSeasonId(): Response {
  return Response.json({ error: "invalid_request", message: "seasonId must be a UUID." }, { status: 400 });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const seasonId = params.seasonId?.trim() ?? "";
    if (!UUID_RE.test(seasonId)) return invalidSeasonId();
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const db = getDb();
    const [existing] = await db.select().from(seasons)
      .where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId))).limit(1);
    if (!existing) return Response.json({ error: "not_found", message: "No such season in this club." }, { status: 404 });

    const values: Partial<typeof seasons.$inferInsert> = { updatedAt: new Date() };
    if (raw.name !== undefined) {
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 200) : "";
      if (name.length < 2) return Response.json({ error: "invalid_request", message: "Season name must be at least 2 characters." }, { status: 400 });
      const [duplicate] = await db.select({ id: seasons.id }).from(seasons)
        .where(and(eq(seasons.clubId, clubId), eq(seasons.name, name), ne(seasons.id, seasonId))).limit(1);
      if (duplicate) return Response.json({ error: "duplicate_season", message: "Another season already uses that name." }, { status: 409 });
      values.name = name;
    }
    if (raw.start !== undefined) {
      const start = parseDate(raw.start);
      if (start === "invalid") return Response.json({ error: "invalid_request", message: "Start date must be valid." }, { status: 400 });
      values.startDate = start;
    }
    if (raw.end !== undefined) {
      const end = parseDate(raw.end);
      if (end === "invalid") return Response.json({ error: "invalid_request", message: "End date must be valid." }, { status: 400 });
      values.endDate = end;
    }
    const nextStart = values.startDate === undefined ? existing.startDate : values.startDate;
    const nextEnd = values.endDate === undefined ? existing.endDate : values.endDate;
    if (nextStart && nextEnd && nextEnd < nextStart) {
      return Response.json({ error: "invalid_request", message: "End date must be on or after the start date." }, { status: 400 });
    }
    if (raw.status !== undefined) {
      if (typeof raw.status !== "string" || !STATUSES.includes(raw.status as SeasonStatus)) {
        return Response.json({ error: "invalid_request", message: "Choose a valid season status." }, { status: 400 });
      }
      values.status = raw.status as SeasonStatus;
    }
    if (Object.keys(values).length === 1) return Response.json({ error: "invalid_request", message: "Nothing to update." }, { status: 400 });

    await db.transaction(async (tx) => {
      await tx.update(seasons).set(values).where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId)));
      await writeAuditLog(tx, {
        actorUserId: user.id,
        clubId,
        action: "season.updated",
        resourceType: "season",
        resourceId: seasonId,
        oldValues: { name: existing.name, status: existing.status, startDate: existing.startDate?.toISOString() ?? null, endDate: existing.endDate?.toISOString() ?? null },
        newValues: { ...values, startDate: values.startDate instanceof Date ? values.startDate.toISOString() : values.startDate, endDate: values.endDate instanceof Date ? values.endDate.toISOString() : values.endDate },
      });
    });
    return Response.json({ ok: true, clubId, seasonId });
  });
}

export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const seasonId = params.seasonId?.trim() ?? "";
    if (!UUID_RE.test(seasonId)) return invalidSeasonId();
    const db = getDb();
    const [existing] = await db.select().from(seasons)
      .where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId))).limit(1);
    if (!existing) return Response.json({ error: "not_found", message: "No such season in this club." }, { status: 404 });
    await db.transaction(async (tx) => {
      await tx.delete(seasons).where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId)));
      await writeAuditLog(tx, {
        actorUserId: user.id,
        clubId,
        action: "season.deleted",
        resourceType: "season",
        resourceId: seasonId,
        oldValues: { name: existing.name, status: existing.status, startDate: existing.startDate?.toISOString() ?? null, endDate: existing.endDate?.toISOString() ?? null },
      });
    });
    return Response.json({ ok: true, clubId, seasonId });
  });
}
