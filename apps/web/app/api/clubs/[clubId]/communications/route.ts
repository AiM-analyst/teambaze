import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { clubMemberships, getDb, membershipRoles, notifications, roles, users } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { dispatchEmail } from "../../../../../lib/email";

export const dynamic = "force-dynamic";

const clean = (value: unknown, max: number) => typeof value === "string" ? value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max) : "";
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
const AUDIENCES = ["all", "players", "parents", "coaches", "general"] as const;
type Audience = (typeof AUDIENCES)[number];

export async function GET(_req: Request, { params }: { params: { clubId: string } }): Promise<Response> {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    const rows = await getDb().select({ id: notifications.id, subject: notifications.subject, body: notifications.body, createdAt: notifications.createdAt })
      .from(notifications).where(and(eq(notifications.clubId, clubId), eq(notifications.channel, "in_app"))).orderBy(desc(notifications.createdAt)).limit(100);
    const seen = new Set<string>();
    const notices = rows.filter((row) => { const key = `${row.subject ?? ""}|${row.body ?? ""}`; if (seen.has(key)) return false; seen.add(key); return true; });
    return Response.json({ ok: true, notices });
  });
}

export async function POST(req: Request, { params }: { params: { clubId: string } }): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    const subject = clean(body?.subject, 255);
    const message = clean(body?.body, 10000);
    const audience = clean(body?.audience, 32) as Audience || "all";
    if (subject.length < 2 || message.length < 2) return Response.json({ error: "invalid_request", message: "Add a subject and message." }, { status: 400 });
    if (!(AUDIENCES as readonly string[]).includes(audience)) {
      return Response.json({ error: "invalid_request", message: "Choose a valid communication audience." }, { status: 400 });
    }
    // Membership type is a useful shortcut, but role assignments are the
    // source of truth for existing members (for example a coach may still
    // have a legacy `general` membership type). Join roles so audience
    // targeting works for both records and never drops a valid recipient.
    const audienceFilter = audience === "all"
      ? undefined
      : audience === "players"
        ? or(eq(clubMemberships.membershipType, "player"), eq(roles.key, "player"))
        : audience === "parents"
          ? or(eq(clubMemberships.membershipType, "parent"), eq(roles.key, "parent"))
          : audience === "coaches"
            ? or(
              eq(clubMemberships.membershipType, "staff"),
              inArray(roles.key, ["club_owner", "club_admin", "webmaster", "finance_officer", "coach", "team_manager"]),
            )
            : or(
              inArray(clubMemberships.membershipType, ["general", "fan"]),
              inArray(roles.key, ["general_member", "fan"]),
            );
    const recipients = await getDb().selectDistinct({ id: users.id, email: users.email })
      .from(clubMemberships)
      .innerJoin(users, eq(users.id, clubMemberships.userId))
      .leftJoin(membershipRoles, eq(membershipRoles.membershipId, clubMemberships.id))
      .leftJoin(roles, eq(roles.id, membershipRoles.roleId))
      .where(and(eq(clubMemberships.clubId, clubId), eq(clubMemberships.membershipStatus, "active"), isNull(users.deletedAt), audienceFilter));
    if (!recipients.length) return Response.json({ error: "no_recipients", message: "There are no active club members to notify." }, { status: 409 });
    const db = getDb();
    await db.insert(notifications).values(recipients.map((recipient) => ({ userId: recipient.id, clubId, eventKey: "club_communication", channel: "in_app" as const, subject, body: message, status: "sent" as const })));
    let sent = 0, failed = 0;
    await Promise.all(recipients.map(async (recipient) => {
      const result = await dispatchEmail({ userId: recipient.id, to: recipient.email, eventKey: "club_communication", message: { to: recipient.email, subject, html: `<h1>${escapeHtml(subject)}</h1><p>${escapeHtml(message).replace(/\n/g, "<br />")}</p>`, text: message } });
      if (result.sent) sent += 1; else failed += 1;
    }));
    return Response.json({ ok: true, audience, recipients: recipients.length, sent, failed }, { status: 201 });
  });
}
