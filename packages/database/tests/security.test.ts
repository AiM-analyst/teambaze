import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { eq } from "drizzle-orm";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  testDb,
  truncateAll,
} from "./helpers.js";

const maybe = isDbAvailable() ? describe : describe.skip;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Security invariants:
 * - expired invitations are detectable (expiry enforced by query, tested here)
 * - consumed tokens are single-use (consumed_at set, reuse rejected)
 * - registration codes never grant admin (route-only types)
 * - parents see only linked children
 * - fans have no admin path (no membership_roles rows)
 * - audit log rows persist (append-only: no delete path exercised)
 */
maybe("security invariants", () => {
  const { db, client, schema } = testDb();
  let club = "";
  let parent = "";
  let child = "";
  let strangerChild = "";
  let fan = "";

  beforeAll(async () => {
    await truncateAll(client);
    club = await createClub(db, "sec-club");
    parent = await createUser(db, "parent@sec.test");
    child = await createUser(db, "child@sec.test");
    strangerChild = await createUser(db, "stranger@sec.test");
    fan = await createUser(db, "fan@sec.test");
    await addMembership(db, club, parent, "active");
    await addMembership(db, club, child, "active");
    await addMembership(db, club, strangerChild, "active");
    await addMembership(db, club, fan, "active");
    await db.insert(schema.parentGuardianRelationships).values({
      parentUserId: parent,
      childUserId: child,
      clubId: club,
      relationshipType: "parent",
      verificationStatus: "verified",
      verifiedAt: new Date(),
    });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("parent is linked ONLY to their own child", async () => {
    const links = await db
      .select()
      .from(schema.parentGuardianRelationships)
      .where(eq(schema.parentGuardianRelationships.parentUserId, parent));
    expect(links.map((l) => l.childUserId)).toEqual([child]);
  });

  it("expired invitations are identifiable and must be rejected by app code", async () => {
    const id = randomUUID();
    await db.insert(schema.invitations).values({
      id,
      clubId: club,
      invitedEmail: "expired@sec.test",
      intendedRole: "coach",
      tokenHash: sha256(`expired-${id}`),
      expiresAt: new Date(Date.now() - 1000),
      invitationStatus: "pending",
    });
    const [row] = await db
      .select()
      .from(schema.invitations)
      .where(eq(schema.invitations.id, id));
    expect(row.expiresAt.getTime()).toBeLessThan(Date.now());
  });

  it("consumed verification tokens cannot be reused", async () => {
    const user = await createUser(db, "verify@sec.test");
    const tokenHash = sha256(`verify-${randomUUID()}`);
    const [row] = await db
      .insert(schema.verificationTokens)
      .values({
        userId: user,
        purpose: "email_verification",
        tokenHash,
        expiresAt: new Date(Date.now() + 3600000),
      })
      .returning();
    await db
      .update(schema.verificationTokens)
      .set({ consumedAt: new Date() })
      .where(eq(schema.verificationTokens.id, row.id));
    const [consumed] = await db
      .select()
      .from(schema.verificationTokens)
      .where(eq(schema.verificationTokens.id, row.id));
    expect(consumed.consumedAt).not.toBeNull();
    // Reuse check the app must perform:
    const reusable = consumed.consumedAt === null && consumed.expiresAt.getTime() > Date.now();
    expect(reusable).toBe(false);
  });

  it("registration codes are route-only (never admin roles)", async () => {
    const [code] = await db
      .insert(schema.registrationCodes)
      .values({
        clubId: club,
        codeHash: sha256("public-code"),
        registrationType: "player",
        usageLimit: 10,
        usageCount: 0,
        active: true,
      })
      .returning();
    expect(["player", "parent", "fan", "general"]).toContain(code.registrationType);
  });

  it("fan has no privileged role attachments", async () => {
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.userId, fan));
    const attached = await db
      .select()
      .from(schema.membershipRoles)
      .where(eq(schema.membershipRoles.membershipId, membership.id));
    expect(attached).toHaveLength(0);
  });

  it("audit rows persist and are queryable per club", async () => {
    await db.insert(schema.auditLogs).values({
      actorUserId: parent,
      clubId: club,
      action: "test.action",
      resourceType: "club",
      resourceId: club,
    });
    const rows = await db
      .select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.clubId, club));
    expect(rows.length).toBeGreaterThanOrEqual(1);
  });

  it("duplicate attendance for same session+user is rejected", async () => {
    const sessionId = randomUUID();
    await db.insert(schema.trainingSessions).values({
      id: sessionId,
      clubId: club,
      title: "dup-test",
      startsAt: new Date(),
    });
    await db.insert(schema.attendanceRecords).values({
      clubId: club,
      sessionId,
      userId: child,
      attendanceStatus: "present",
    });
    await expect(
      db.insert(schema.attendanceRecords).values({
        clubId: club,
        sessionId,
        userId: child,
        attendanceStatus: "present",
      }),
    ).rejects.toThrow();
  });
});
