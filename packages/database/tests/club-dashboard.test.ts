import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { addMembership, createClub, createUser, isDbAvailable, testDb, truncateAll } from "./helpers.js";
import {
  getClubDashboardData,
  getUserClubs,
  getWorkspaceRoleNames,
} from "../src/club-dashboard.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/** Contract tests for the Club Admin overview read model (tenant-scoped). */
maybe("club dashboard read model", () => {
  const { db, client, schema } = testDb();
  const NOW = new Date("2026-06-15T12:00:00.000Z");

  let clubA = "";
  let clubB = "";
  let owner = "";
  let alice = "";
  let bob = "";
  let carol = "";
  let dave = "";

  beforeAll(async () => {
    await truncateAll(client);
    owner = await createUser(db, "dash-owner@example.com");
    alice = await createUser(db, "dash-alice@example.com");
    bob = await createUser(db, "dash-bob@example.com");
    carol = await createUser(db, "dash-carol@example.com");
    dave = await createUser(db, "dash-dave@example.com");

    clubA = await createClub(db, "dash-main", owner);
    clubB = await createClub(db, "dash-other", owner);

    await addMembership(db, clubA, owner, "active");
    await addMembership(db, clubA, alice, "active");
    await addMembership(db, clubA, bob, "pending");
    await addMembership(db, clubA, carol, "suspended");
    await addMembership(db, clubA, dave, "inactive");
    // Alice also belongs to another club; Bob has only a suspended membership
    // there, which must not show up as an active club in the switcher.
    await addMembership(db, clubB, alice, "active");
    await addMembership(db, clubB, bob, "suspended");

    await db.insert(schema.teams).values({
      id: randomUUID(),
      clubId: clubA,
      name: "First XI",
      slug: "first-xi",
    });
    await db.insert(schema.teams).values({
      id: randomUUID(),
      clubId: clubB,
      name: "Other XI",
      slug: "other-xi",
    });

    await db.insert(schema.fixtures).values([
      {
        id: randomUUID(),
        clubId: clubA,
        scheduledAt: new Date(NOW.getTime() + 86_400_000),
        fixtureStatus: "scheduled",
      },
      {
        id: randomUUID(),
        clubId: clubA,
        scheduledAt: new Date(NOW.getTime() - 86_400_000),
        fixtureStatus: "completed",
      },
      {
        id: randomUUID(),
        clubId: clubB,
        scheduledAt: new Date(NOW.getTime() + 86_400_000),
        fixtureStatus: "scheduled",
      },
    ]);

    await db.insert(schema.registrationApplications).values([
      { id: randomUUID(), clubId: clubA, registrationType: "player", status: "pending" },
      { id: randomUUID(), clubId: clubA, registrationType: "player", status: "approved" },
      { id: randomUUID(), clubId: clubB, registrationType: "player", status: "pending" },
    ]);

    await db.insert(schema.auditLogs).values([
      {
        id: randomUUID(),
        clubId: clubA,
        actorUserId: owner,
        action: "member.created",
        resourceType: "club_membership",
      },
      {
        id: randomUUID(),
        clubId: clubB,
        actorUserId: owner,
        action: "member.approved",
        resourceType: "club_membership",
      },
    ]);
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("counts only the authorised club's rows", async () => {
    const { summary } = await getClubDashboardData(db, clubA, NOW);
    expect(summary).toEqual({
      totalMembers: 5,
      activeMembers: 2,
      pendingMembers: 1,
      suspendedMembers: 1,
      pendingApplications: 1,
      totalTeams: 1,
      upcomingFixtures: 1,
    });
  });

  it("returns zeros for an empty club, never placeholder figures", async () => {
    const emptyClub = await createClub(db, "dash-empty", owner);
    const { summary, registrations, activity } = await getClubDashboardData(
      db,
      emptyClub,
      NOW,
    );
    expect(Object.values(summary).every((v) => v === 0)).toBe(true);
    expect(registrations).toEqual([]);
    expect(activity).toEqual([]);
  });

  it("lists recent registrations with names and statuses", async () => {
    const { registrations } = await getClubDashboardData(db, clubA, NOW);
    expect(registrations.length).toBe(5);
    expect(registrations.every((r) => r.name.length > 0 && r.status.length > 0)).toBe(true);
    const emails = registrations.map((r) => r.email);
    expect(emails).toContain("dash-alice@example.com");
    expect(emails.every((e) => typeof e === "string" && e.startsWith("dash-"))).toBe(true);
  });

  it("reads audit activity only for this club", async () => {
    const { activity } = await getClubDashboardData(db, clubA, NOW);
    expect(activity).toHaveLength(1);
    expect(activity[0].action).toBe("member.created");
    expect(activity[0].actorName).toBeTruthy();
  });

  it("lists only active memberships for the club switcher", async () => {
    const aliceClubs = await getUserClubs(db, alice);
    expect(aliceClubs.map((c) => c.slug).sort()).toEqual(["dash-main", "dash-other"]);

    const bobClubs = await getUserClubs(db, bob);
    expect(bobClubs).toEqual([]); // pending in A, suspended in B
  });

  it("loads role keys for the active membership", async () => {
    const [role] = await db
      .insert(schema.roles)
      .values({ id: randomUUID(), key: "dash_coach", name: "Coach", scope: "club" })
      .returning({ id: schema.roles.id });
    const [membership] = await db
      .select({ id: schema.clubMemberships.id })
      .from(schema.clubMemberships)
      .where(
        and(
          eq(schema.clubMemberships.clubId, clubA),
          eq(schema.clubMemberships.userId, alice),
        ),
      )
      .limit(1);
    await db
      .insert(schema.membershipRoles)
      .values({ id: randomUUID(), membershipId: membership.id, roleId: role.id });
    expect(await getWorkspaceRoleNames(db, membership.id)).toEqual(["dash_coach"]);
  });
});

