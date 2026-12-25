import { asc, eq, inArray } from "drizzle-orm";
import { clubMemberships, getDb, membershipRoles, roles, users } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { canSeeMemberEmail } from "../../../../../../lib/club-members";

export const dynamic = "force-dynamic";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export async function GET(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["members.view"], async ({ clubId, access }) => {
    const rows = await getDb()
      .select({
        membershipId: clubMemberships.id,
        membershipNumber: clubMemberships.membershipNumber,
        status: clubMemberships.membershipStatus,
        type: clubMemberships.membershipType,
        joinedAt: clubMemberships.joinedAt,
        createdAt: clubMemberships.createdAt,
        firstName: users.firstName,
        lastName: users.lastName,
        displayName: users.displayName,
        email: users.email,
      })
      .from(clubMemberships)
      .innerJoin(users, eq(users.id, clubMemberships.userId))
      .where(eq(clubMemberships.clubId, clubId))
      .orderBy(asc(clubMemberships.createdAt), asc(clubMemberships.id));
    const ids = rows.map((row) => row.membershipId);
    const roleRows = ids.length
      ? await getDb().select({ membershipId: membershipRoles.membershipId, key: roles.key })
        .from(membershipRoles)
        .innerJoin(roles, eq(roles.id, membershipRoles.roleId))
        .where(inArray(membershipRoles.membershipId, ids))
      : [];
    const roleMap = new Map<string, string[]>();
    for (const row of roleRows) roleMap.set(row.membershipId, [...(roleMap.get(row.membershipId) ?? []), row.key]);
    const showEmail = canSeeMemberEmail(access.permissions);
    const data = rows.map((row) => ({
      membershipNumber: row.membershipNumber ?? "",
      name: row.displayName || `${row.firstName ?? ""} ${row.lastName ?? ""}`.trim() || "Unknown member",
      email: showEmail ? row.email : "",
      type: row.type,
      status: row.status,
      roles: (roleMap.get(row.membershipId) ?? []).join(" | "),
      joinedAt: row.joinedAt?.toISOString() ?? "",
      createdAt: row.createdAt.toISOString(),
    }));
    const format = new URL(request.url).searchParams.get("format") === "json" ? "json" : "csv";
    if (format === "json") return Response.json({ ok: true, clubId, members: data });
    const headers = ["membershipNumber", "name", "email", "type", "status", "roles", "joinedAt", "createdAt"];
    const csv = [headers.join(","), ...data.map((row) => headers.map((key) => csvCell(row[key as keyof typeof row])).join(","))].join("\n");
    return new Response(`${csv}\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="teambaze-members.csv"',
        "Cache-Control": "no-store",
      },
    });
  });
}
