import { and, eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { sha256Hex } from "@teambaze/auth";
import { getDb, registrationCodes, writeAuditLog } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

// Fans use the club's public website and do not need a TeamBaze workspace.
// Fan remains a valid admin-managed audience/contact type, but no new
// fan-only workspace registration codes are issued.
const types = ["general", "player", "parent"] as const;
type Params = { params: { clubId: string } };

export async function POST(request: Request, { params }: Params) {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const input = await request.json().catch(() => null);
    const registrationType = types.find((type) => type === input?.registrationType);
    const usageLimit = Number(input?.usageLimit);
    const days = Number(input?.days);
    if (!registrationType || !Number.isInteger(days) || days < 1 || days > 365 ||
      !Number.isInteger(usageLimit) || usageLimit < 1 || usageLimit > 1000) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const code = randomBytes(16).toString("base64url");
    const expiresAt = new Date(Date.now() + days * 86400000);
    await getDb().transaction(async (tx) => {
      const [row] = await tx.insert(registrationCodes).values({
        clubId, registrationType, usageLimit, expiresAt, codeHash: sha256Hex(code), createdBy: user.id,
      }).returning({ id: registrationCodes.id });
      await writeAuditLog(tx, { actorUserId: user.id, clubId, action: "registration_code.created", resourceType: "registration_code", resourceId: row.id });
    });
    return Response.json({ code }, { status: 201, headers: { "Cache-Control": "no-store" } });
  });
}

export async function PATCH(request: Request, { params }: Params) {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const { id } = await request.json().catch(() => ({})) ?? {};
    if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
      return Response.json({ error: "invalid_request" }, { status: 400 });
    }
    const found = await getDb().transaction(async (tx) => {
      const [row] = await tx.update(registrationCodes).set({ active: false })
        .where(and(eq(registrationCodes.id, id), eq(registrationCodes.clubId, clubId), eq(registrationCodes.active, true)))
        .returning({ id: registrationCodes.id });
      if (row) await writeAuditLog(tx, { actorUserId: user.id, clubId, action: "registration_code.revoked", resourceType: "registration_code", resourceId: id });
      return Boolean(row);
    });
    return found ? Response.json({ ok: true }) : Response.json({ error: "not_found" }, { status: 404 });
  });
}
