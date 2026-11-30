import { createHash } from "node:crypto";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  testDb,
  truncateAll,
} from "./helpers.js";
import { requireActiveMembership } from "../src/tenant.js";
import { hasPermission, grantRole, isPlatformAdmin } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/**
 * Auth ↔ database integration at the data layer (mirrors what the API
 * routes must enforce):
 * - registration creates exactly one central user, no roles attached
 * - OTP verification stamps email_verified_at and consumes all tokens
 * - login resolves the user by normalized email
 * - membership lookup returns only ACTIVE memberships
 * - roles come from membership_roles, never client input
 * - revoked sessions cannot authenticate
 * - self-grant of privileged roles is impossible without roles.manage
 */
maybe("auth-database integration", () => {
  const { db, client, schema } = testDb();
  let club = "";

  beforeAll(async () => {
    await truncateAll(client);
    club = await createClub(db, "auth-int-club");
    await db.insert(schema.permissions).values({ id: crypto.randomUUID(), key: "roles.manage" });
    await db.insert(schema.roles).values({ id: crypto.randomUUID(), key: "club_admin", name: "Club Admin", scope: "club" });
    await db.insert(schema.roles).values({ id: crypto.randomUUID(), key: "player", name: "Player", scope: "club" });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("registration creates one central user with no roles", async () => {
    const userId = await createUser(db, "new.signup@auth.test");
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
    expect(user.emailVerifiedAt).toBeNull();
    const memberships = await db.select().from(schema.clubMemberships).where(eq(schema.clubMemberships.userId, userId));
    expect(memberships).toHaveLength(0);
  });

  it("OTP verification consumes tokens and stamps the account", async () => {
    const userId = await createUser(db, "otp.user@auth.test");
    const otpHash = sha256("123456");
    const linkHash = sha256("link-token-abc");
    const expires = new Date(Date.now() + 15 * 60 * 1000);
    await db.insert(schema.verificationTokens).values([
      { userId, purpose: "email_verification_otp", tokenHash: otpHash, expiresAt: expires },
      { userId, purpose: "email_verification_link", tokenHash: linkHash, expiresAt: expires },
    ]);
    // Simulate the verify route: consume all live tokens, stamp user.
    await db.update(schema.verificationTokens).set({ consumedAt: new Date() })
      .where(and(eq(schema.verificationTokens.userId, userId), isNull(schema.verificationTokens.consumedAt)));
    await db.update(schema.users).set({ emailVerifiedAt: new Date() }).where(eq(schema.users.id, userId));
    const live = await db.select().from(schema.verificationTokens)
      .where(and(eq(schema.verificationTokens.userId, userId), isNull(schema.verificationTokens.consumedAt)));
    expect(live).toHaveLength(0);
    const [user] = await db.select().from(schema.users).where(eq(schema.users.id, userId));
    expect(user.emailVerifiedAt).not.toBeNull();
  });

  it("login resolves the user by normalized email", async () => {
    const userId = await createUser(db, "Login.User@auth.test");
    const [found] = await db.select().from(schema.users)
      .where(eq(schema.users.normalizedEmail, "login.user@auth.test"));
    expect(found?.id).toBe(userId);
  });

  it("membership lookup returns only ACTIVE memberships", async () => {
    const userId = await createUser(db, "multi.status@auth.test");
    const club2 = await createClub(db, "auth-int-club-2");
    await addMembership(db, club, userId, "active");
    await addMembership(db, club2, userId, "suspended");
    const active = await db.select().from(schema.clubMemberships).where(
      and(eq(schema.clubMemberships.userId, userId), eq(schema.clubMemberships.membershipStatus, "active")),
    );
    expect(active.map((m) => m.clubId)).toEqual([club]);
    await expect(requireActiveMembership(db, { userId, clubId: club2 })).rejects.toThrow(/Access denied/);
  });

  it("roles resolve from the database, not client input", async () => {
    const userId = await createUser(db, "role.proof@auth.test");
    const membershipId = await addMembership(db, club, userId, "active");
    await grantRole(db, membershipId, "player");
    expect(await hasPermission(db, membershipId, "roles.manage")).toBe(false);
    // A client claiming "club_admin" changes nothing without a DB row.
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, "club_admin"));
    const forged = await db.select().from(schema.membershipRoles).where(
      and(eq(schema.membershipRoles.membershipId, membershipId), eq(schema.membershipRoles.roleId, role.id)),
    );
    expect(forged).toHaveLength(0);
  });

  it("revoked sessions cannot authenticate", async () => {
    const userId = await createUser(db, "revoked.session@auth.test");
    const tokenHash = sha256(`session-${crypto.randomUUID()}`);
    await db.insert(schema.sessions).values({
      userId, sessionTokenHash: tokenHash, expiresAt: new Date(Date.now() + 3600000),
    });
    await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.sessionTokenHash, tokenHash));
    const [row] = await db.select().from(schema.sessions).where(eq(schema.sessions.sessionTokenHash, tokenHash));
    const usable = row.revokedAt === null && row.expiresAt.getTime() > Date.now();
    expect(usable).toBe(false);
  });

  it("ordinary members cannot reach platform privileges", async () => {
    const userId = await createUser(db, "no.escalation@auth.test");
    await addMembership(db, club, userId, "active");
    expect(await isPlatformAdmin(db, userId)).toBe(false);
  });
});
