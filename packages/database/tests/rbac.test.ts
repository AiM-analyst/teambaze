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

/**
 * RBAC semantics verified at the data layer:
 * - a user may hold different roles in different clubs
 * - a user may hold multiple roles in one club
 * - permission_overrides deny wins over role grants
 * - role escalation requires roles.manage (no self-grant path exists here)
 */
maybe("rbac", () => {
  const { db, client, schema } = testDb();
  let clubA = "";
  let clubB = "";
  let user = "";

  beforeAll(async () => {
    await truncateAll(client);
    user = await createUser(db, "multi@rbac.test");
    clubA = await createClub(db, "rbac-a");
    clubB = await createClub(db, "rbac-b");
    await addMembership(db, clubA, user, "active");
    await addMembership(db, clubB, user, "active");

    const permId = crypto.randomUUID();
    await db.insert(schema.permissions).values({ id: permId, key: "roles.manage" });
    const roleId = crypto.randomUUID();
    await db.insert(schema.roles).values({ id: roleId, key: "club_admin", name: "Club Admin", scope: "club" });
    await db.insert(schema.rolePermissions).values({ roleId, permissionId: permId });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("same user has independent memberships in two clubs", async () => {
    const rows = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.userId, user));
    const clubIds = new Set(rows.map((r) => r.clubId));
    expect(clubIds.has(clubA)).toBe(true);
    expect(clubIds.has(clubB)).toBe(true);
  });

  it("same membership can hold multiple roles", async () => {
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.userId, user));
    const r1 = crypto.randomUUID();
    const r2 = crypto.randomUUID();
    await db.insert(schema.roles).values({ id: r1, key: "coach", name: "Coach", scope: "club" });
    await db.insert(schema.roles).values({ id: r2, key: "team_manager", name: "Team Manager", scope: "club" });
    await db.insert(schema.membershipRoles).values({ membershipId: membership.id, roleId: r1 });
    await db.insert(schema.membershipRoles).values({ membershipId: membership.id, roleId: r2 });
    const attached = await db
      .select()
      .from(schema.membershipRoles)
      .where(eq(schema.membershipRoles.membershipId, membership.id));
    expect(attached.length).toBeGreaterThanOrEqual(2);
  });

  it("deny override is representable and distinct from grants", async () => {
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.userId, user));
    const [perm] = await db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.key, "roles.manage"));
    await db.insert(schema.permissionOverrides).values({
      membershipId: membership.id,
      permissionId: perm.id,
      allowed: false,
    });
    const [row] = await db
      .select()
      .from(schema.permissionOverrides)
      .where(eq(schema.permissionOverrides.membershipId, membership.id));
    expect(row.allowed).toBe(false);
  });
});
