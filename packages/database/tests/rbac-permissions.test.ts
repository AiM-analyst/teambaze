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
import {
  getMembershipRoles,
  grantRole,
  hasPermission,
  isPlatformAdmin,
  requirePermission,
  resolvePermissions,
} from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Permission resolution against the seeded-style catalogue:
 * - club_admin / coach / team_manager / finance_officer / player /
 *   parent / fan grants match the documented matrix
 * - explicit deny overrides a role grant (deny wins)
 * - explicit grant adds a permission outside the role
 * - requirePermission rejects unauthorized actions
 * - platform_admin scope can never be granted via grantRole
 * - platform admin table is orthogonal to club roles
 */
maybe("rbac permission resolution", () => {
  const { db, client, schema } = testDb();
  let club = "";

  const PERMS = [
    "club.view", "club.manage", "members.view", "members.create",
    "members.approve", "members.suspend", "teams.view", "teams.manage",
    "fixtures.view", "fixtures.manage", "training.manage",
    "attendance.manage", "finance.view", "finance.manage",
    "website.view", "website.manage", "website.publish",
    "reports.view", "invitations.manage", "roles.manage",
  ];
  const GRANTS: Record<string, string[]> = {
    club_admin: [...PERMS],
    coach: ["club.view", "members.view", "teams.view", "fixtures.view", "fixtures.manage", "training.manage", "attendance.manage"],
    team_manager: ["club.view", "members.view", "teams.view", "fixtures.view", "attendance.manage"],
    finance_officer: ["club.view", "finance.view", "finance.manage", "reports.view", "members.view"],
    player: ["club.view", "teams.view", "fixtures.view"],
    parent: ["club.view", "teams.view", "fixtures.view"],
    fan: ["club.view", "teams.view", "fixtures.view"],
  };

  beforeAll(async () => {
    await truncateAll(client);
    club = await createClub(db, "perm-club");
    for (const key of PERMS) {
      await db.insert(schema.permissions).values({ id: crypto.randomUUID(), key });
    }
    for (const [key, scope] of [
      ["club_admin", "club"], ["coach", "club"], ["team_manager", "club"],
      ["finance_officer", "club"], ["player", "club"], ["parent", "club"],
      ["fan", "club"], ["platform_admin", "platform"],
    ] as Array<[string, "club" | "platform"]>) {
      await db.insert(schema.roles).values({ id: crypto.randomUUID(), key, name: key, scope });
    }
    const allPerms = await db.select().from(schema.permissions);
    const allRoles = await db.select().from(schema.roles);
    const pid = new Map(allPerms.map((p) => [p.key, p.id]));
    const rid = new Map(allRoles.map((r) => [r.key, r.id]));
    for (const [roleKey, grants] of Object.entries(GRANTS)) {
      for (const k of grants) {
        await db.insert(schema.rolePermissions).values({ roleId: rid.get(roleKey)!, permissionId: pid.get(k)! });
      }
    }
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  async function membershipWith(roleKey: string): Promise<{ userId: string; membershipId: string }> {
    const userId = await createUser(db, `${roleKey}-${crypto.randomUUID()}@perm.test`);
    const membershipId = await addMembership(db, club, userId, "active");
    await grantRole(db, membershipId, roleKey);
    return { userId, membershipId };
  }

  it("club_admin holds full club permissions", async () => {
    const { membershipId } = await membershipWith("club_admin");
    const perms = await resolvePermissions(db, membershipId);
    for (const k of PERMS) expect(perms.has(k)).toBe(true);
  });

  it("coach cannot manage finance or members", async () => {
    const { membershipId } = await membershipWith("coach");
    expect(await hasPermission(db, membershipId, "training.manage")).toBe(true);
    expect(await hasPermission(db, membershipId, "finance.manage")).toBe(false);
    expect(await hasPermission(db, membershipId, "members.approve")).toBe(false);
    expect(await hasPermission(db, membershipId, "roles.manage")).toBe(false);
  });

  it("team_manager cannot manage fixtures or finance", async () => {
    const { membershipId } = await membershipWith("team_manager");
    expect(await hasPermission(db, membershipId, "attendance.manage")).toBe(true);
    expect(await hasPermission(db, membershipId, "fixtures.manage")).toBe(false);
    expect(await hasPermission(db, membershipId, "finance.view")).toBe(false);
  });

  it("finance_officer cannot manage teams or training", async () => {
    const { membershipId } = await membershipWith("finance_officer");
    expect(await hasPermission(db, membershipId, "finance.manage")).toBe(true);
    expect(await hasPermission(db, membershipId, "teams.manage")).toBe(false);
    expect(await hasPermission(db, membershipId, "training.manage")).toBe(false);
  });

  it("player, parent and fan are read-only spectators", async () => {
    for (const role of ["player", "parent", "fan"]) {
      const { membershipId } = await membershipWith(role);
      expect(await hasPermission(db, membershipId, "club.view")).toBe(true);
      expect(await hasPermission(db, membershipId, "fixtures.manage")).toBe(false);
      expect(await hasPermission(db, membershipId, "members.view")).toBe(false);
      expect(await hasPermission(db, membershipId, "finance.view")).toBe(false);
    }
  });

  it("explicit deny overrides a role grant", async () => {
    const { membershipId } = await membershipWith("coach");
    expect(await hasPermission(db, membershipId, "training.manage")).toBe(true);
    const [perm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "training.manage"));
    await db.insert(schema.permissionOverrides).values({ membershipId, permissionId: perm.id, allowed: false });
    expect(await hasPermission(db, membershipId, "training.manage")).toBe(false);
  });

  it("explicit grant adds a permission outside the role", async () => {
    const { membershipId } = await membershipWith("player");
    expect(await hasPermission(db, membershipId, "finance.view")).toBe(false);
    const [perm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "finance.view"));
    await db.insert(schema.permissionOverrides).values({ membershipId, permissionId: perm.id, allowed: true });
    expect(await hasPermission(db, membershipId, "finance.view")).toBe(true);
  });

  it("requirePermission rejects unauthorized actions", async () => {
    const { userId } = await membershipWith("fan");
    await expect(requirePermission(db, { userId, clubId: club }, "finance.manage")).rejects.toThrow(/Access denied/);
  });

  it("requirePermission rejects users without membership (club-ID swap)", async () => {
    const outsider = await createUser(db, `outsider-${crypto.randomUUID()}@perm.test`);
    const otherClub = await createClub(db, "perm-other");
    await addMembership(db, otherClub, outsider, "active");
    // Attacker swaps clubId to the victim club: no membership there → denied.
    await expect(requirePermission(db, { userId: outsider, clubId: club }, "club.view")).rejects.toThrow(/Access denied/);
  });

  it("platform-scoped roles cannot be granted via grantRole", async () => {
    const userId = await createUser(db, `plat-${crypto.randomUUID()}@perm.test`);
    const membershipId = await addMembership(db, club, userId, "active");
    await expect(grantRole(db, membershipId, "platform_admin")).rejects.toThrow(/not a club-scoped role/);
  });

  it("platform admins are orthogonal to club roles", async () => {
    const userId = await createUser(db, `pa-${crypto.randomUUID()}@perm.test`);
    expect(await isPlatformAdmin(db, userId)).toBe(false);
    await db.insert(schema.platformAdmins).values({ userId });
    expect(await isPlatformAdmin(db, userId)).toBe(true);
    // Platform status grants no club permissions by itself.
    const roles = await getMembershipRoles(db, (await addMembership(db, club, userId, "active")));
    expect(roles).toHaveLength(0);
  });
});
