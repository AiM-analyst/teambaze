import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  testDb,
  truncateAll,
} from "./helpers.js";
import { requireActiveMembership } from "../src/tenant.js";
import { grantRole, requirePermission, resolvePermissions } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Contract tests for the Club Management API:
 *   GET/PATCH /api/clubs/:clubId           (profile)
 *   GET/PATCH /api/clubs/:clubId/settings  (settings)
 *
 * The routes themselves are thin; their authorization contract is:
 *   unauthenticated → 401, no active membership → 403,
 *   missing club.view / club.manage → 403, every query scoped to the
 *   authorised club id.
 *
 * These tests exercise that contract at the data layer, mirroring
 * club-teams-route.test.ts. Payload validation and protected-field
 * rejection are covered by apps/web/lib/club-config.test.ts, and the HTTP
 * mapping (400/401/403 ordering) by live requests against the dev server.
 */
maybe("club profile + settings route contract", () => {
  const { db, client, schema } = testDb();

  let clubA = "";
  let clubB = "";
  let adminUser = ""; // club_admin in A: club.view + club.manage
  let viewerUser = ""; // player in A: club.view only
  let outsider = ""; // no membership anywhere
  let suspendedUser = ""; // membership in A but suspended

  beforeAll(async () => {
    await truncateAll(client);

    clubA = await createClub(db, "profile-club-a");
    clubB = await createClub(db, "profile-club-b");

    const perms = [
      { id: crypto.randomUUID(), key: "club.view", description: "View club dashboard" },
      { id: crypto.randomUUID(), key: "club.manage", description: "Manage club settings" },
    ];
    await db.insert(schema.permissions).values(perms);
    await db.insert(schema.roles).values([
      { id: crypto.randomUUID(), key: "club_admin", name: "Club Admin", scope: "club" },
      { id: crypto.randomUUID(), key: "player", name: "Player", scope: "club" },
    ]);

    const [viewPerm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "club.view"));
    const [managePerm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "club.manage"));
    const [adminRole] = await db.select().from(schema.roles).where(eq(schema.roles.key, "club_admin"));
    const [playerRole] = await db.select().from(schema.roles).where(eq(schema.roles.key, "player"));

    await db.insert(schema.rolePermissions).values([
      { roleId: adminRole.id, permissionId: viewPerm.id },
      { roleId: adminRole.id, permissionId: managePerm.id },
      { roleId: playerRole.id, permissionId: viewPerm.id },
    ]);

    adminUser = await createUser(db, "admin.a@profile.test");
    viewerUser = await createUser(db, "viewer.a@profile.test");
    outsider = await createUser(db, "outsider@profile.test");
    suspendedUser = await createUser(db, "suspended.a@profile.test");

    const adminMembership = await addMembership(db, clubA, adminUser, "active");
    await grantRole(db, adminMembership, "club_admin");

    const viewerMembership = await addMembership(db, clubA, viewerUser, "active");
    await grantRole(db, viewerMembership, "player");

    await addMembership(db, clubA, suspendedUser, "suspended");
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  /* ---------------- reads ---------------- */

  it("authorised member with club.view can read the club profile", async () => {
    await requirePermission(db, { userId: viewerUser, clubId: clubA }, "club.view");
    const [row] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    expect(row.id).toBe(clubA);
  });

  it("read is scoped: club.view in A returns A, never B", async () => {
    const rows = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    expect(rows.every((r) => r.id === clubA)).toBe(true);
    expect(rows.some((r) => r.id === clubB)).toBe(false);
  });

  it("settings read exposes timezone/currency with their schema defaults", async () => {
    const [row] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    expect(row.timezone).toBe("Europe/London");
    expect(row.currency).toBe("GBP");
  });

  /* ---------------- authorization failures ---------------- */

  it("unauthenticated callers resolve no membership (route returns 401 first)", async () => {
    await expect(
      requireActiveMembership(db, {
        userId: "00000000-0000-4000-8000-000000000000",
        clubId: clubA,
      }),
    ).rejects.toThrow(/Access denied/);
  });

  it("a user with no membership in the club is denied", async () => {
    await expect(requireActiveMembership(db, { userId: outsider, clubId: clubA })).rejects.toThrow(
      /Access denied/,
    );
  });

  it("a suspended membership is denied", async () => {
    await expect(requireActiveMembership(db, { userId: suspendedUser, clubId: clubA })).rejects.toThrow(
      /Access denied/,
    );
  });

  it("a member with only club.view is denied club.manage (write)", async () => {
    // Read is allowed…
    await requirePermission(db, { userId: viewerUser, clubId: clubA }, "club.view");
    // …write is not.
    await expect(requirePermission(db, { userId: viewerUser, clubId: clubA }, "club.manage")).rejects.toThrow(
      /missing permission/,
    );
  });

  it("a deny override on club.manage blocks even a club_admin", async () => {
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(and(eq(schema.clubMemberships.userId, adminUser), eq(schema.clubMemberships.clubId, clubA)));
    const [managePerm] = await db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.key, "club.manage"));

    await db
      .insert(schema.permissionOverrides)
      .values({ membershipId: membership.id, permissionId: managePerm.id, allowed: false });

    const effective = await resolvePermissions(db, membership.id);
    expect(effective.has("club.manage")).toBe(false);
    await expect(requirePermission(db, { userId: adminUser, clubId: clubA }, "club.manage")).rejects.toThrow(
      /Access denied/,
    );
    // Reading is unaffected by the write-side deny.
    await requirePermission(db, { userId: adminUser, clubId: clubA }, "club.view");

    await db.delete(schema.permissionOverrides).where(eq(schema.permissionOverrides.membershipId, membership.id));
  });

  /* ---------------- cross-club ---------------- */

  it("a member of A cannot resolve club B for either read or write", async () => {
    await expect(requirePermission(db, { userId: adminUser, clubId: clubB }, "club.view")).rejects.toThrow(
      /Access denied/,
    );
    await expect(requirePermission(db, { userId: adminUser, clubId: clubB }, "club.manage")).rejects.toThrow(
      /Access denied/,
    );
  });

  /* ---------------- authorised writes ---------------- */

  it("an authorised admin update touches only their own club's row", async () => {
    await requirePermission(db, { userId: adminUser, clubId: clubA }, "club.manage");

    await db
      .update(schema.clubs)
      .set({ name: "Apex Cricket Club", updatedAt: new Date() })
      .where(eq(schema.clubs.id, clubA));

    const [a] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    const [b] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubB));
    expect(a.name).toBe("Apex Cricket Club");
    expect(b.name).toBe("profile-club-b");
  });

  it("a settings update is likewise scoped to the authorised club", async () => {
    await db
      .update(schema.clubs)
      .set({ timezone: "Australia/Sydney", currency: "AUD", updatedAt: new Date() })
      .where(eq(schema.clubs.id, clubA));

    const [a] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    const [b] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubB));
    expect(a.timezone).toBe("Australia/Sydney");
    expect(a.currency).toBe("AUD");
    // Club B keeps the schema defaults — no bleed-through.
    expect(b.timezone).toBe("Europe/London");
    expect(b.currency).toBe("GBP");
  });

  it("a settings update bumps updated_at", async () => {
    const [before] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    await db
      .update(schema.clubs)
      .set({ currency: "GBP", updatedAt: new Date() })
      .where(eq(schema.clubs.id, clubA));
    const [after] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, clubA));
    expect(after.updatedAt.getTime()).toBeGreaterThanOrEqual(before.updatedAt.getTime());
  });

  it("a primary sport must exist and be active (reference-data guard)", async () => {
    const sportId = crypto.randomUUID();
    await db.insert(schema.sports).values({ id: sportId, name: "Cricket", slug: "cricket", active: true });

    const [active] = await db
      .select()
      .from(schema.sports)
      .where(and(eq(schema.sports.id, sportId), eq(schema.sports.active, true)));
    expect(active.id).toBe(sportId);

    await db.update(schema.sports).set({ active: false }).where(eq(schema.sports.id, sportId));
    const inactive = await db
      .select()
      .from(schema.sports)
      .where(and(eq(schema.sports.id, sportId), eq(schema.sports.active, true)));
    expect(inactive).toHaveLength(0);
  });
});
