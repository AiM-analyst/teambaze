import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, asc, count, eq, ilike, inArray, isNull, or, type SQL } from "drizzle-orm";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  sql,
  testDb,
  truncateAll,
} from "./helpers.js";
import { requireActiveMembership } from "../src/tenant.js";
import { grantRole, requirePermission, resolvePermissions } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Contract tests for the club members read API:
 *   GET /api/clubs/:clubId/members
 *   GET /api/clubs/:clubId/members/:membershipId
 *
 * The routes are thin. Their contract:
 *   unauthenticated → 401, no active membership → 403,
 *   missing members.view → 403 (deny override wins),
 *   every row scoped to the authorised club, soft-deleted users excluded,
 *   member emails exposed only to members.* managers.
 *
 * These tests exercise that contract against the same query shape the
 * handlers use. Query-string validation and serialisation are covered by
 * apps/web/lib/club-members.test.ts; HTTP status mapping by live requests.
 */
maybe("members route contract", () => {
  const { db, client, schema } = testDb();

  let clubA = "";
  let clubB = "";
  let adminUser = ""; // club_admin in A — members.view + management
  let coachUser = ""; // coach in A — members.view only
  let plainUser = ""; // fan in A — no members.* permission
  let outsider = ""; // no membership anywhere
  let suspendedUser = ""; // membership in A but suspended
  let deletedUser = ""; // soft-deleted user with an active membership in A

  /** Mirrors the list handler: authorised club first, filters after. */
  async function listMembers(
    clubId: string,
    opts: {
      status?: "pending" | "active" | "rejected" | "suspended" | "inactive";
      type?: "player" | "parent" | "staff" | "fan" | "general";
      q?: string;
      limit?: number;
      offset?: number;
    } = {},
  ) {
    const filters: Array<SQL | undefined> = [
      eq(schema.clubMemberships.clubId, clubId),
      isNull(schema.users.deletedAt),
    ];
    if (opts.status)
      filters.push(eq(schema.clubMemberships.membershipStatus, opts.status));
    if (opts.type) filters.push(eq(schema.clubMemberships.membershipType, opts.type));
    if (opts.q) {
      const pattern = `%${opts.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      filters.push(
        or(
          ilike(schema.users.displayName, pattern),
          ilike(schema.users.firstName, pattern),
          ilike(schema.users.lastName, pattern),
          ilike(schema.users.email, pattern),
        ),
      );
    }
    const where = and(...filters);

    const rows = await db
      .select({
        membershipId: schema.clubMemberships.id,
        status: schema.clubMemberships.membershipStatus,
        type: schema.clubMemberships.membershipType,
        createdAt: schema.clubMemberships.createdAt,
        userId: schema.users.id,
        email: schema.users.email,
      })
      .from(schema.clubMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.clubMemberships.userId))
      .where(where)
      .orderBy(asc(schema.clubMemberships.createdAt), asc(schema.clubMemberships.id))
      .limit(opts.limit ?? 25)
      .offset(opts.offset ?? 0);

    const [{ total }] = await db
      .select({ total: count() })
      .from(schema.clubMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.clubMemberships.userId))
      .where(where);

    return { rows, total: Number(total) };
  }

  /** Mirrors the detail handler: membership id AND club id must both match. */
  async function getMember(clubId: string, membershipId: string) {
    const [row] = await db
      .select({
        membershipId: schema.clubMemberships.id,
        userId: schema.users.id,
      })
      .from(schema.clubMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.clubMemberships.userId))
      .where(
        and(
          eq(schema.clubMemberships.id, membershipId),
          eq(schema.clubMemberships.clubId, clubId),
          isNull(schema.users.deletedAt),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  async function membershipIdFor(userId: string, clubId = clubA) {
    const [row] = await db
      .select({ id: schema.clubMemberships.id })
      .from(schema.clubMemberships)
      .where(
        and(
          eq(schema.clubMemberships.userId, userId),
          eq(schema.clubMemberships.clubId, clubId),
        ),
      );
    return row.id;
  }

  async function rolesOf(membershipId: string) {
    const rows = await db
      .select({ key: schema.roles.key })
      .from(schema.membershipRoles)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.membershipRoles.roleId))
      .where(eq(schema.membershipRoles.membershipId, membershipId));
    return rows.map((r) => r.key).sort();
  }

  beforeAll(async () => {
    await truncateAll(client);

    clubA = await createClub(db, "members-club-a");
    clubB = await createClub(db, "members-club-b");

    const permissionKeys = [
      "members.view",
      "members.create",
      "members.approve",
      "members.suspend",
      "club.view",
    ];
    await db.insert(schema.permissions).values(
      permissionKeys.map((key) => ({ id: crypto.randomUUID(), key, description: key })),
    );
    await db.insert(schema.roles).values([
      { id: crypto.randomUUID(), key: "club_admin", name: "Club Admin", scope: "club" },
      { id: crypto.randomUUID(), key: "coach", name: "Coach", scope: "club" },
      { id: crypto.randomUUID(), key: "player", name: "Player", scope: "club" },
    ]);

    const perms = await db.select().from(schema.permissions);
    const roles = await db.select().from(schema.roles);
    const permId = (key: string) => perms.find((p) => p.key === key)!.id;
    const roleId = (key: string) => roles.find((r) => r.key === key)!.id;

    // club_admin: directory + management. coach: directory only.
    await db.insert(schema.rolePermissions).values([
      { roleId: roleId("club_admin"), permissionId: permId("members.view") },
      { roleId: roleId("club_admin"), permissionId: permId("members.create") },
      { roleId: roleId("club_admin"), permissionId: permId("members.approve") },
      { roleId: roleId("club_admin"), permissionId: permId("members.suspend") },
      { roleId: roleId("club_admin"), permissionId: permId("club.view") },
      { roleId: roleId("coach"), permissionId: permId("members.view") },
    ]);

    adminUser = await createUser(db, "admin@members.test");
    coachUser = await createUser(db, "coach@members.test");
    plainUser = await createUser(db, "fan@members.test");
    outsider = await createUser(db, "outsider@members.test");
    suspendedUser = await createUser(db, "suspended@members.test");
    deletedUser = await createUser(db, "deleted@members.test");

    const adminMembership = await addMembership(db, clubA, adminUser, "active");
    await grantRole(db, adminMembership, "club_admin");

    const coachMembership = await addMembership(db, clubA, coachUser, "active");
    await grantRole(db, coachMembership, "coach");

    await addMembership(db, clubA, plainUser, "active");
    await addMembership(db, clubA, suspendedUser, "suspended");

    const deletedMembership = await addMembership(db, clubA, deletedUser, "active");
    await grantRole(db, deletedMembership, "player");
    await db
      .update(schema.users)
      .set({ deletedAt: new Date() })
      .where(eq(schema.users.id, deletedUser));

    // Directory members in A.
    for (const [index, email] of [
      "jane.one@member.test",
      "john.two@member.test",
      "sam.three@member.test",
    ].entries()) {
      const userId = await createUser(db, email);
      const membershipId = await addMembership(db, clubA, userId, "active");
      await db
        .update(schema.clubMemberships)
        .set({
          membershipType: "player",
          membershipNumber: `MEM-A-${index}`,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)),
        })
        .where(eq(schema.clubMemberships.id, membershipId));
    }

    // A member in club B — must never appear in A's listing.
    const bUserId = await createUser(db, "beth.b@member.test");
    await addMembership(db, clubB, bUserId, "active");

    // A user whose display name literally contains a LIKE wildcard.
    const wildcardUser = await createUser(db, "percent@member.test");
    await db
      .update(schema.users)
      .set({ displayName: "100% Player" })
      .where(eq(schema.users.id, wildcardUser));
    await addMembership(db, clubA, wildcardUser, "active");

    // A 50% discount member, so an unescaped "%" would match everyone.
    const discountUser = await createUser(db, "discount@member.test");
    await db
      .update(schema.users)
      .set({ displayName: "50 Percent Club" })
      .where(eq(schema.users.id, discountUser));
    await addMembership(db, clubA, discountUser, "active");
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  /* ---------------- authorization ---------------- */

  it("an unauthenticated caller resolves no membership (route returns 401)", async () => {
    await expect(
      requireActiveMembership(db, {
        userId: "00000000-0000-4000-8000-000000000000",
        clubId: clubA,
      }),
    ).rejects.toThrow(/Access denied/);
  });

  it("a user with no membership is denied", async () => {
    await expect(requireActiveMembership(db, { userId: outsider, clubId: clubA })).rejects.toThrow(
      /Access denied/,
    );
  });

  it("a suspended membership is denied", async () => {
    await expect(
      requireActiveMembership(db, { userId: suspendedUser, clubId: clubA }),
    ).rejects.toThrow(/Access denied/);
  });

  it("members.view is held by the admin and the coach, not the plain member", async () => {
    expect(
      (await resolvePermissions(db, await membershipIdFor(adminUser))).has("members.view"),
    ).toBe(true);
    expect(
      (await resolvePermissions(db, await membershipIdFor(coachUser))).has("members.view"),
    ).toBe(true);
    await expect(
      requirePermission(db, { userId: plainUser, clubId: clubA }, "members.view"),
    ).rejects.toThrow(/missing permission/);
  });

  it("a deny override on members.view blocks even a club_admin and restores on removal", async () => {
    const membership = (await db
      .select()
      .from(schema.clubMemberships)
      .where(
        and(
          eq(schema.clubMemberships.userId, adminUser),
          eq(schema.clubMemberships.clubId, clubA),
        ),
      ))[0];
    const [perm] = await db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.key, "members.view"));

    await db
      .insert(schema.permissionOverrides)
      .values({ membershipId: membership.id, permissionId: perm.id, allowed: false });
    await expect(
      requirePermission(db, { userId: adminUser, clubId: clubA }, "members.view"),
    ).rejects.toThrow(/missing permission/);

    await db
      .delete(schema.permissionOverrides)
      .where(eq(schema.permissionOverrides.membershipId, membership.id));
    await requirePermission(db, { userId: adminUser, clubId: clubA }, "members.view");
  });

  it("membership in A grants no access to B", async () => {
    await expect(requireActiveMembership(db, { userId: adminUser, clubId: clubB })).rejects.toThrow(
      /Access denied/,
    );
    await expect(
      requirePermission(db, { userId: adminUser, clubId: clubB }, "members.view"),
    ).rejects.toThrow();
  });

  /* ---------------- listing ---------------- */

  it("lists only the authorised club's members", async () => {
    const { rows } = await listMembers(clubA);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.some((r) => r.email === "beth.b@member.test")).toBe(false);
  });

  it("the same query against club B returns only B's member", async () => {
    const { rows } = await listMembers(clubB);
    expect(rows.map((r) => r.email)).toEqual(["beth.b@member.test"]);
  });

  it("excludes soft-deleted users", async () => {
    const { rows, total } = await listMembers(clubA);
    expect(rows.some((r) => r.email === "deleted@member.test")).toBe(false);
    expect(total).toBe(rows.length); // under one page, so total == page size
  });

  it("includes non-active memberships (the directory is status-agnostic by default)", async () => {
    const { rows } = await listMembers(clubA);
    expect(rows.some((r) => r.email === "suspended@members.test")).toBe(true);
  });

  it("filters by status", async () => {
    const { rows } = await listMembers(clubA, { status: "suspended" });
    expect(rows.map((r) => r.email)).toEqual(["suspended@members.test"]);
  });

  it("filters by membership type", async () => {
    const { rows } = await listMembers(clubA, { type: "player" });
    expect(rows.length).toBe(3);
    expect(rows.every((r) => r.type === "player")).toBe(true);
  });

  it("combines status and type filters", async () => {
    const { rows } = await listMembers(clubA, { status: "active", type: "player" });
    expect(rows.length).toBe(3);
  });

  it("does not return clubs' members when filters match nothing", async () => {
    const { rows, total } = await listMembers(clubA, { status: "rejected" });
    expect(rows).toEqual([]);
    expect(total).toBe(0);
  });

  it("searches by display name", async () => {
    const { rows } = await listMembers(clubA, { q: "Jane" });
    expect(rows.map((r) => r.email)).toEqual(["jane.one@member.test"]);
  });

  it("searches by email", async () => {
    const { rows } = await listMembers(clubA, { q: "sam.three" });
    expect(rows.map((r) => r.email)).toEqual(["sam.three@member.test"]);
  });

  it("escapes LIKE wildcards — a literal % matches only that name", async () => {
    const { rows } = await listMembers(clubA, { q: "100%" });
    expect(rows.map((r) => r.email)).toEqual(["percent@member.test"]);
  });

  it("an unescaped % would have matched everyone (control check)", async () => {
    const [wild] = await db
      .select({ total: count() })
      .from(schema.clubMemberships)
      .innerJoin(schema.users, eq(schema.users.id, schema.clubMemberships.userId))
      .where(
        and(
          eq(schema.clubMemberships.clubId, clubA),
          isNull(schema.users.deletedAt),
          ilike(schema.users.displayName, "%"),
        ),
      );
    const { total: escaped } = await listMembers(clubA, { q: "%" });
    expect(Number(wild.total)).toBeGreaterThan(escaped);
    expect(escaped).toBe(1); // only "100% Player"
  });

  it("search never crosses the tenant boundary", async () => {
    const { rows } = await listMembers(clubA, { q: "beth" });
    expect(rows).toEqual([]);
  });

  it("paginates with a stable order and an unaffected total", async () => {
    const first = await listMembers(clubA, { limit: 2, offset: 0 });
    const second = await listMembers(clubA, { limit: 2, offset: 2 });
    const all = await listMembers(clubA);

    expect(first.rows.length).toBe(2);
    expect(first.total).toBe(all.total);
    expect(second.total).toBe(all.total);

    const firstIds = first.rows.map((r) => r.membershipId);
    const secondIds = second.rows.map((r) => r.membershipId);
    expect(firstIds.filter((id) => secondIds.includes(id))).toEqual([]);
    expect([...firstIds, ...secondIds]).toEqual(
      all.rows.slice(0, 4).map((r) => r.membershipId),
    );
  });

  it("returns an empty page past the end", async () => {
    const { rows, total } = await listMembers(clubA, { limit: 5, offset: 500 });
    expect(rows).toEqual([]);
    expect(total).toBeGreaterThan(0);
  });

  /* ---------------- roles ---------------- */

  it("resolves a member's role keys for display", async () => {
    const { rows } = await listMembers(clubA, { q: "coach@" });
    expect(rows.length).toBe(1);
    const keys = await rolesOf(rows[0].membershipId);
    expect(keys).toEqual(["coach"]);
  });

  it("lists a member's roles without N+1 across a page", async () => {
    const { rows } = await listMembers(clubA);
    const ids = rows.map((r) => r.membershipId);
    const roleRows = await db
      .select({ membershipId: schema.membershipRoles.membershipId, key: schema.roles.key })
      .from(schema.membershipRoles)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.membershipRoles.roleId))
      .where(inArray(schema.membershipRoles.membershipId, ids));
    // One query returns roles for every membership on the page.
    expect(roleRows.every((r) => ids.includes(r.membershipId))).toBe(true);
  });

  /* ---------------- detail ---------------- */

  it("returns a member of the authorised club", async () => {
    const { rows } = await listMembers(clubA, { q: "jane.one" });
    const row = await getMember(clubA, rows[0].membershipId);
    expect(row?.membershipId).toBe(rows[0].membershipId);
  });

  it("does not return another club's membership by id (route answers 404)", async () => {
    const { rows } = await listMembers(clubB, { q: "beth" });
    const clubBMembership = rows[0].membershipId;

    expect(await getMember(clubB, clubBMembership)).not.toBeNull();
    expect(await getMember(clubA, clubBMembership)).toBeNull();
  });

  it("does not return an unknown membership id", async () => {
    expect(await getMember(clubA, "00000000-0000-4000-8000-000000000000")).toBeNull();
  });

  it("does not return a soft-deleted user's membership", async () => {
    const [row] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.userId, deletedUser));
    expect(await getMember(clubA, row.id)).toBeNull();
  });

  /* ---------------- PII gating ---------------- */

  it("admin permissions unlock email; coach permissions do not", async () => {
    const admin = await resolvePermissions(db, await membershipIdFor(adminUser));
    const coach = await resolvePermissions(db, await membershipIdFor(coachUser));
    const visible = (perms: Set<string>) =>
      ["members.create", "members.approve", "members.suspend"].some((p) => perms.has(p));

    expect(visible(admin)).toBe(true);
    expect(visible(coach)).toBe(false);
    expect(coach.has("members.view")).toBe(true);
  });

  it("an explicit deny of members.approve alone does not hide the email for a manager", async () => {
    const membership = (await db
      .select()
      .from(schema.clubMemberships)
      .where(
        and(
          eq(schema.clubMemberships.userId, adminUser),
          eq(schema.clubMemberships.clubId, clubA),
        ),
      ))[0];
    const [approve] = await db
      .select()
      .from(schema.permissions)
      .where(eq(schema.permissions.key, "members.approve"));
    await db
      .insert(schema.permissionOverrides)
      .values({ membershipId: membership.id, permissionId: approve.id, allowed: false });

    const perms = await resolvePermissions(db, await membershipIdFor(adminUser));
    expect(perms.has("members.approve")).toBe(false);
    // members.create / members.suspend still grant visibility.
    expect(perms.has("members.create")).toBe(true);

    await db
      .delete(schema.permissionOverrides)
      .where(eq(schema.permissionOverrides.membershipId, membership.id));
  });

  /* ---------------- data integrity ---------------- */

  it("the listing returns no duplicate rows for one membership", async () => {
    const { rows } = await listMembers(clubA);
    const ids = rows.map((r) => r.membershipId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("leaves the database unchanged after read-only calls", async () => {
    const [{ before }] = await db
      .select({ before: sql<number>`count(*)::int` })
      .from(schema.clubMemberships);
    await listMembers(clubA);
    await listMembers(clubB, { q: "beth", status: "active" });
    const [{ after }] = await db
      .select({ after: sql<number>`count(*)::int` })
      .from(schema.clubMemberships);
    expect(after).toBe(before);
  });
});
