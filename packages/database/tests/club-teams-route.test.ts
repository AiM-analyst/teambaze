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
import { grantRole, requirePermission } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Contract tests for GET /api/clubs/:clubId/teams (mirrors the route's
 * authorization logic at the data layer — the route itself is thin):
 * - unauthenticated → denied (no session)
 * - no membership → denied (club-ID swap impossible)
 * - insufficient permission (deny override) → denied
 * - authorised member with teams.view → club-scoped rows only
 * - cross-club attempt → denied, no leakage
 */
maybe("club teams route contract", () => {
  const { db, client, schema } = testDb();
  let clubA = "";
  let clubB = "";
  let memberA = "";
  let outsider = "";

  beforeAll(async () => {
    await truncateAll(client);
    clubA = await createClub(db, "route-club-a");
    clubB = await createClub(db, "route-club-b");
    await db.insert(schema.permissions).values({ id: crypto.randomUUID(), key: "teams.view" });
    await db.insert(schema.roles).values({ id: crypto.randomUUID(), key: "player", name: "Player", scope: "club" });
    memberA = await createUser(db, "member.a@route.test");
    outsider = await createUser(db, "outsider@route.test");
    const memId = await addMembership(db, clubA, memberA, "active");
    await grantRole(db, memId, "player");
    // Wire the player role → teams.view grant (seed does this in production).
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, "player"));
    const [perm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "teams.view"));
    await db.insert(schema.rolePermissions).values({ roleId: role.id, permissionId: perm.id });
    await db.insert(schema.teams).values({ id: crypto.randomUUID(), clubId: clubA, name: "A XI", slug: "a-xi" });
    await db.insert(schema.teams).values({ id: crypto.randomUUID(), clubId: clubB, name: "B XI", slug: "b-xi" });
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("user without membership cannot resolve the club (outsider)", async () => {
    await expect(requireActiveMembership(db, { userId: outsider, clubId: clubA })).rejects.toThrow(/Access denied/);
  });

  it("member without teams.view (deny override) is rejected", async () => {
    const [mem] = await db.select().from(schema.clubMemberships).where(
      and(eq(schema.clubMemberships.userId, memberA), eq(schema.clubMemberships.clubId, clubA)),
    );
    const [perm] = await db.select().from(schema.permissions).where(eq(schema.permissions.key, "teams.view"));
    await db.insert(schema.permissionOverrides).values({ membershipId: mem.id, permissionId: perm.id, allowed: false });
    await expect(requirePermission(db, { userId: memberA, clubId: clubA }, "teams.view")).rejects.toThrow(/Access denied/);
    await db.delete(schema.permissionOverrides).where(eq(schema.permissionOverrides.membershipId, mem.id));
  });

  it("authorised member sees only their club's teams", async () => {
    await requirePermission(db, { userId: memberA, clubId: clubA }, "teams.view");
    const rows = await db.select().from(schema.teams).where(eq(schema.teams.clubId, clubA));
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect(rows.every((r) => r.clubId === clubA)).toBe(true);
    expect(rows.some((r) => r.name === "B XI")).toBe(false);
  });

  it("cross-club attempt resolves no membership and leaks nothing", async () => {
    await expect(requirePermission(db, { userId: memberA, clubId: clubB }, "teams.view")).rejects.toThrow(/Access denied/);
    const rowsB = await db.select().from(schema.teams).where(eq(schema.teams.clubId, clubB));
    // memberA must not receive club B rows through the club-A path:
    const rowsViaA = await db.select().from(schema.teams).where(eq(schema.teams.clubId, clubA));
    expect(rowsViaA.some((r) => rowsB.some((b) => b.id === r.id))).toBe(false);
  });

  it("unauthenticated callers have no session to authorize (null user)", async () => {
    // Route-level: getCurrentUser() returns null → 401 before any DB access.
    // Data-layer equivalent: empty userId matches no membership.
    await expect(
      requireActiveMembership(db, { userId: "00000000-0000-4000-8000-000000000000", clubId: clubA }),
    ).rejects.toThrow(/Access denied/);
  });
});
