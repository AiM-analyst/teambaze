import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { addMembership, createClub, createUser, isDbAvailable, testDb, truncateAll } from "./helpers.js";
import {
  approveMembership,
  createMembership,
  findUserByEmail,
  getMemberRecord,
  reinstateMembership,
  setMembershipRoles,
  suspendMembership,
} from "../src/member-management.js";
import { grantRole } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Contract tests for the member WRITE data layer:
 *   createMembership / approveMembership / suspendMembership /
 *   reinstateMembership / setMembershipRoles
 *
 * These cover the properties the HTTP routes rely on, exercised against the
 * real database (teambaze_test): server-owned state, scoping to the
 * authorised club, illegal transitions, role escalation attempts, audit
 * rows and concurrent duplicate requests. Payload validation is covered by
 * apps/web/lib/club-member-writes.test.ts.
 */
maybe("member write data layer", () => {
  const { db, client, schema } = testDb();

  let clubA = "";
  let clubB = "";
  let actor = ""; // acts on club A members
  let actorMembershipA = "";

  async function auditFor(clubId: string, resourceId: string) {
    return db
      .select()
      .from(schema.auditLogs)
      .where(
        and(
          eq(schema.auditLogs.clubId, clubId),
          eq(schema.auditLogs.resourceId, resourceId),
        ),
      );
  }

  async function roleId(key: string): Promise<string> {
    const [role] = await db.select().from(schema.roles).where(eq(schema.roles.key, key));
    return role.id;
  }

  async function memberRoles(membershipId: string): Promise<string[]> {
    const rows = await db
      .select({ key: schema.roles.key })
      .from(schema.membershipRoles)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.membershipRoles.roleId))
      .where(eq(schema.membershipRoles.membershipId, membershipId));
    return rows.map((r) => r.key).sort();
  }

  beforeAll(async () => {
    await truncateAll(client);
    actor = await createUser(db, "actor@example.com");
    clubA = await createClub(db, "apex", actor);
    clubB = await createClub(db, "rivals", actor);
    actorMembershipA = await addMembership(db, clubA, actor, "active");

    for (const [key, scope] of [
      ["club_owner", "club"],
      ["club_admin", "club"],
      ["coach", "club"],
      ["team_manager", "club"],
      ["player", "club"],
      ["platform_admin", "platform"],
    ] as Array<[string, "club" | "platform"]>) {
      await db.insert(schema.roles).values({ id: randomUUID(), key, name: key, scope });
    }
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  describe("creation", () => {
    it("creates a pending membership with a server-generated number", async () => {
      const user = await createUser(db, "new-1@example.com");

      const result = await createMembership(db, {
        clubId: clubA,
        userId: user,
        membershipType: "player",
        actorUserId: actor,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.membership.membershipStatus).toBe("pending");
      expect(result.membership.membershipNumber).toBe("APEX-0001");
      expect(result.membership.joinedAt).toBeNull();
      expect(result.membership.approvedAt).toBeNull();
      expect(result.membership.membershipType).toBe("player");

      const audit = await auditFor(clubA, result.membership.id);
      expect(audit.map((a) => a.action)).toContain("member.created");
      const created = audit.find((a) => a.action === "member.created")!;
      expect(created.actorUserId).toBe(actor);
      expect(created.clubId).toBe(clubA);
    });

    it("increments the number within a club and keeps clubs independent", async () => {
      const user = await createUser(db, "new-2@example.com");
      const a = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(a.ok && a.membership.membershipNumber).toBe("APEX-0002");

      const userB = await createUser(db, "new-2b@example.com");
      const b = await createMembership(db, { clubId: clubB, userId: userB, actorUserId: actor });
      expect(b.ok && b.membership.membershipNumber).toBe("RIVALS-0001");
    });

    it("defaults the membership type when none is supplied", async () => {
      const user = await createUser(db, "new-3@example.com");
      const result = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(result.ok && result.membership.membershipType).toBe("general");
    });

    it("refuses a duplicate pending membership", async () => {
      const user = await createUser(db, "dup-pending@example.com");
      const first = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(first.ok).toBe(true);

      const second = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(second.ok).toBe(false);
      if (second.ok) return;
      expect(second.code).toBe("duplicate");
      if (second.code !== "duplicate") return;
      expect(second.existingStatus).toBe("pending");
      expect(first.ok && second.existingMembershipId).toBe(first.ok ? first.membership.id : "");
    });

    it("refuses a duplicate active membership", async () => {
      const user = await createUser(db, "dup-active@example.com");
      await addMembership(db, clubA, user, "active");

      const result = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(result.ok).toBe(false);
      if (!result.ok && result.code === "duplicate") {
        expect(result.existingStatus).toBe("active");
      } else {
        throw new Error(`expected duplicate, got ${JSON.stringify(result)}`);
      }
    });

    it("refuses a duplicate suspended membership", async () => {
      const user = await createUser(db, "dup-suspended@example.com");
      await addMembership(db, clubA, user, "suspended");

      const result = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("duplicate");
    });

    it("allows re-applying after a rejected or inactive membership", async () => {
      for (const status of ["rejected", "inactive"] as const) {
        const user = await createUser(db, `rejoin-${status}@example.com`);
        await addMembership(db, clubA, user, status);
        const result = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
        expect(result.ok && result.membership.membershipStatus).toBe("pending");
      }
    });

    it("scopes the duplicate check to the club", async () => {
      const user = await createUser(db, "two-clubs@example.com");
      await addMembership(db, clubA, user, "active");
      const result = await createMembership(db, { clubId: clubB, userId: user, actorUserId: actor });
      expect(result.ok).toBe(true);
    });

    it("handles concurrent duplicate requests without creating two memberships", async () => {
      const user = await createUser(db, "race@example.com");
      const [first, second] = await Promise.all([
        createMembership(db, { clubId: clubA, userId: user, actorUserId: actor }),
        createMembership(db, { clubId: clubA, userId: user, actorUserId: actor }),
      ]);

      const outcomes = [first, second];
      expect(outcomes.filter((r) => r.ok)).toHaveLength(1);
      expect(outcomes.filter((r) => !r.ok && r.code === "duplicate")).toHaveLength(1);

      const rows = await db
        .select()
        .from(schema.clubMemberships)
        .where(
          and(
            eq(schema.clubMemberships.clubId, clubA),
            eq(schema.clubMemberships.userId, user),
          ),
        );
      expect(rows).toHaveLength(1);
    });
  });

  describe("approval", () => {
    it("promotes pending to active and stamps the approval", async () => {
      const user = await createUser(db, "approve-me@example.com");
      const created = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      const result = await approveMembership(db, {
        clubId: clubA,
        membershipId: created.membership.id,
        actorUserId: actor,
      });

      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.membership.membershipStatus).toBe("active");
      expect(result.membership.approvedBy).toBe(actor);
      expect(result.membership.approvedAt).toBeInstanceOf(Date);
      expect(result.membership.joinedAt).toBeInstanceOf(Date);

      const audit = await auditFor(clubA, created.membership.id);
      const approved = audit.find((a) => a.action === "member.approved");
      expect(approved).toBeDefined();
      expect(approved!.oldValues).toEqual({ status: "pending" });
      expect(approved!.newValues).toEqual({ status: "active" });
    });

    it("rejects approving an already-active membership", async () => {
      const user = await createUser(db, "approve-twice@example.com");
      const id = await addMembership(db, clubA, user, "active");

      const result = await approveMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("invalid_transition");
        if (result.code === "invalid_transition") expect(result.currentStatus).toBe("active");
      }
    });

    it("rejects approving a suspended membership", async () => {
      const user = await createUser(db, "approve-suspended@example.com");
      const id = await addMembership(db, clubA, user, "suspended");
      const result = await approveMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(result.ok).toBe(false);
    });

    it("lets only one of two concurrent approvals win", async () => {
      const user = await createUser(db, "approve-race@example.com");
      const created = await createMembership(db, { clubId: clubA, userId: user, actorUserId: actor });
      if (!created.ok) throw new Error("setup failed");

      const [first, second] = await Promise.all([
        approveMembership(db, { clubId: clubA, membershipId: created.membership.id, actorUserId: actor }),
        approveMembership(db, { clubId: clubA, membershipId: created.membership.id, actorUserId: actor }),
      ]);
      expect([first, second].filter((r) => r.ok)).toHaveLength(1);
      expect([first, second].filter((r) => !r.ok)).toHaveLength(1);

      const audit = await auditFor(clubA, created.membership.id);
      expect(audit.filter((a) => a.action === "member.approved")).toHaveLength(1);
    });
  });

  describe("suspension and reinstatement", () => {
    it("suspends an active member and records the reason", async () => {
      const user = await createUser(db, "suspend-me@example.com");
      const id = await addMembership(db, clubA, user, "active");

      const result = await suspendMembership(db, {
        clubId: clubA,
        membershipId: id,
        actorUserId: actor,
        reason: "unpaid fees",
      });
      expect(result.ok && result.membership.membershipStatus).toBe("suspended");

      const audit = await auditFor(clubA, id);
      const suspended = audit.find((a) => a.action === "member.suspended")!;
      expect(suspended.metadata).toMatchObject({ reason: "unpaid fees" });
    });

    it("rejects suspending an already-suspended or pending member", async () => {
      const user = await createUser(db, "suspend-invalid@example.com");
      const suspendedId = await addMembership(db, clubA, user, "suspended");
      const pendingUser = await createUser(db, "suspend-pending@example.com");
      const pendingId = await addMembership(db, clubA, pendingUser, "pending");

      const a = await suspendMembership(db, { clubId: clubA, membershipId: suspendedId, actorUserId: actor });
      const b = await suspendMembership(db, { clubId: clubA, membershipId: pendingId, actorUserId: actor });
      expect(a.ok).toBe(false);
      expect(b.ok).toBe(false);
      if (!b.ok && b.code === "invalid_transition") expect(b.currentStatus).toBe("pending");
    });

    it("reinstates a suspended member without touching their roles", async () => {
      const user = await createUser(db, "reinstate-me@example.com");
      const id = await addMembership(db, clubA, user, "active");
      await grantRole(db, id, "coach");

      await suspendMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(await memberRoles(id)).toEqual(["coach"]);

      const result = await reinstateMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(result.ok && result.membership.membershipStatus).toBe("active");
      expect(await memberRoles(id)).toEqual(["coach"]);

      const audit = await auditFor(clubA, id);
      expect(audit.map((a) => a.action)).toEqual(
        expect.arrayContaining(["member.suspended", "member.reinstated"]),
      );
    });

    it("does not revive a role revoked while suspended", async () => {
      const user = await createUser(db, "revoked-stays-revoked@example.com");
      const id = await addMembership(db, clubA, user, "active");
      await grantRole(db, id, "coach");
      await suspendMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });

      const other = await createUser(db, "other-actor@example.com");
      const otherMembership = await addMembership(db, clubA, other, "active");
      const rolesResult = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: otherMembership,
        actorUserId: other,
        grant: [],
        revoke: ["coach"],
      });
      expect(rolesResult.ok).toBe(true);

      await reinstateMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(await memberRoles(id)).toEqual([]);
    });

    it("rejects reinstating a membership that is not suspended", async () => {
      const user = await createUser(db, "reinstate-invalid@example.com");
      const id = await addMembership(db, clubA, user, "active");
      const result = await reinstateMembership(db, { clubId: clubA, membershipId: id, actorUserId: actor });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("invalid_transition");
    });
  });

  describe("club scoping", () => {
    it("treats another club's membership id as not found", async () => {
      const user = await createUser(db, "cross-club@example.com");
      const idB = await addMembership(db, clubB, user, "active");

      const approve = await approveMembership(db, { clubId: clubA, membershipId: idB, actorUserId: actor });
      const suspend = await suspendMembership(db, { clubId: clubA, membershipId: idB, actorUserId: actor });
      expect(approve.ok).toBe(false);
      expect(suspend.ok).toBe(false);
      if (!approve.ok) expect(approve.code).toBe("not_found");
      if (!suspend.ok) expect(suspend.code).toBe("not_found");

      const rows = await db
        .select()
        .from(schema.clubMemberships)
        .where(eq(schema.clubMemberships.id, idB));
      expect(rows[0]?.membershipStatus).toBe("active");
    });

    it("does not mutate roles through another club", async () => {
      const user = await createUser(db, "roles-cross-club@example.com");
      const idB = await addMembership(db, clubB, user, "active");

      const result = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: idB,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["coach"],
        revoke: [],
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("not_found");
      expect(await memberRoles(idB)).toEqual([]);
    });
  });

  describe("roles", () => {
    it("grants and revokes club roles with an audit trail", async () => {
      const user = await createUser(db, "roles@example.com");
      const id = await addMembership(db, clubA, user, "active");

      const granted = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["coach", "team_manager"],
        revoke: [],
      });
      expect(granted.ok && granted.roles).toEqual(["coach", "team_manager"]);
      expect(await memberRoles(id)).toEqual(["coach", "team_manager"]);

      const revoked = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: [],
        revoke: ["coach"],
      });
      expect(revoked.ok && revoked.roles).toEqual(["team_manager"]);

      const audit = await auditFor(clubA, id);
      const changes = audit.filter((a) => a.action === "member.roles.changed");
      expect(changes).toHaveLength(2);
      expect(changes[0].oldValues).toEqual({ roles: [] });
      expect(changes[0].newValues).toEqual({ roles: ["coach", "team_manager"] });
      expect(changes[1].oldValues).toEqual({ roles: ["coach", "team_manager"] });
      expect(changes[1].newValues).toEqual({ roles: ["team_manager"] });
    });

    it("records the granting actor on the membership_roles row", async () => {
      const user = await createUser(db, "granted-by@example.com");
      const id = await addMembership(db, clubA, user, "active");
      await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["player"],
        revoke: [],
      });
      const [row] = await db
        .select()
        .from(schema.membershipRoles)
        .where(
          and(
            eq(schema.membershipRoles.membershipId, id),
            eq(schema.membershipRoles.roleId, await roleId("player")),
          ),
        );
      expect(row?.grantedBy).toBe(actor);
    });

    it("is idempotent when a role is granted twice", async () => {
      const user = await createUser(db, "grant-twice@example.com");
      const id = await addMembership(db, clubA, user, "active");
      const opts = {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["coach"],
        revoke: [],
      };
      expect((await setMembershipRoles(db, opts)).ok).toBe(true);
      const second = await setMembershipRoles(db, opts);
      expect(second.ok && second.roles).toEqual(["coach"]);
    });

    it("refuses unknown and platform-scoped roles", async () => {
      const user = await createUser(db, "bad-role@example.com");
      const id = await addMembership(db, clubA, user, "active");

      const unknown = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["super_coach"],
        revoke: [],
      });
      expect(unknown.ok).toBe(false);
      if (!unknown.ok && unknown.code === "invalid_role") {
        expect(unknown.roles).toEqual(["super_coach"]);
      }

      const platform = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["platform_admin"],
        revoke: [],
      });
      expect(platform.ok).toBe(false);
      if (!platform.ok && platform.code === "invalid_role") {
        expect(platform.roles).toEqual(["platform_admin"]);
      }
      expect(await memberRoles(id)).toEqual([]);
    });

    it("refuses to grant or revoke club_owner", async () => {
      const user = await createUser(db, "owner-role@example.com");
      const id = await addMembership(db, clubA, user, "active");

      for (const action of [
        { grant: ["club_owner"], revoke: [] },
        { grant: [], revoke: ["club_owner"] },
      ]) {
        const result = await setMembershipRoles(db, {
          clubId: clubA,
          membershipId: id,
          actorMembershipId: actorMembershipA,
          actorUserId: actor,
          ...action,
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.code).toBe("protected_role");
      }
    });

    it("still allows club_admin to be granted by a roles.manage holder", async () => {
      const user = await createUser(db, "admin-grant@example.com");
      const id = await addMembership(db, clubA, user, "active");
      const result = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: id,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["club_admin"],
        revoke: [],
      });
      expect(result.ok && result.roles).toEqual(["club_admin"]);
    });

    it("refuses to edit the actor's own membership", async () => {
      const result = await setMembershipRoles(db, {
        clubId: clubA,
        membershipId: actorMembershipA,
        actorMembershipId: actorMembershipA,
        actorUserId: actor,
        grant: ["club_admin"],
        revoke: [],
      });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("self_edit");
    });
  });

  describe("response loader", () => {
    it("returns the membership with its user and roles for the owning club", async () => {
      const user = await createUser(db, "loader@example.com");
      const id = await addMembership(db, clubA, user, "active");
      await grantRole(db, id, "player");

      const record = await getMemberRecord(db, clubA, id);
      expect(record?.membership.id).toBe(id);
      expect(record?.user.email).toBe("loader@example.com");
      expect(record?.roles).toEqual(["player"]);

      expect(await getMemberRecord(db, clubB, id)).toBeNull();
    });
  });

  describe("user lookup", () => {
    it("finds an existing account by normalised email and ignores deleted users", async () => {
      const user = await createUser(db, "lookup@example.com");
      const found = await findUserByEmail(db, "lookup@example.com");
      expect(found?.id).toBe(user);

      await db
        .update(schema.users)
        .set({ deletedAt: new Date() })
        .where(eq(schema.users.id, user));
      expect(await findUserByEmail(db, "lookup@example.com")).toBeNull();
    });

    it("returns null for an unknown address", async () => {
      expect(await findUserByEmail(db, "nobody@example.com")).toBeNull();
    });
  });
});
