import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { isDbAvailable, testDb, truncateAll } from "./helpers.js";
import {
  acceptClubInvitation,
  createClubInvitation,
  createClubWithOwner,
  createClubTeam,
  joinClubWithCode,
  savePreClubDraft,
  updateClubDraft,
} from "../src/onboarding.js";

const maybe = isDbAvailable() ? describe : describe.skip;
const hash = (v: string) => createHash("sha256").update(v).digest("hex");

maybe("club onboarding data layer", () => {
  const { db, client, schema } = testDb();
  let userId = "";

  beforeAll(async () => {
    await truncateAll(client);
    await db.insert(schema.users).values({
      id: randomUUID(),
      email: "owner@onboarding.test",
      normalizedEmail: "owner@onboarding.test",
      displayName: "Onboarding Owner",
      emailVerifiedAt: new Date(),
    });
    userId = (await db.select({ id: schema.users.id }).from(schema.users).limit(1))[0].id;
    await db.insert(schema.sports).values({ name: "Cricket", slug: "cricket" });
    await db.insert(schema.roles).values({ key: "club_owner", name: "Club Owner", scope: "club" });
  });

  afterAll(async () => {
    await truncateAll(client);
    await client.end();
  });

  it("persists a pre-club draft", async () => {
    await savePreClubDraft(db, userId, { organisationType: "club", data: { step: "identity" } });
    const [draft] = await db.select().from(schema.onboardingDrafts);
    expect(draft.organisationType).toBe("club");
    expect(draft.data).toMatchObject({ step: "identity" });
  });

  it("creates a club with an active owner membership and club_owner role", async () => {
    const result = await createClubWithOwner(db, {
      userId,
      name: "Test Cricket Club",
      slug: "test-cricket-club",
      organisationType: "club",
      timezone: "Europe/London",
      currency: "GBP",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.id, result.value.membershipId));
    expect(membership.membershipStatus).toBe("active");
    expect(membership.membershipNumber).toMatch(/^TESTCRICKETC-0001$/);
    const attached = await db
      .select({ key: schema.roles.key })
      .from(schema.membershipRoles)
      .innerJoin(schema.roles, eq(schema.membershipRoles.roleId, schema.roles.id))
      .where(eq(schema.membershipRoles.membershipId, membership.id));
    expect(attached.map((r) => r.key)).toEqual(["club_owner"]);
    const [club] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, result.value.club.id));
    expect(club.organisationType).toBe("club");
    expect(club.ownerUserId).toBe(userId);
  });

  it("rejects duplicate slugs without leaving partial memberships", async () => {
    const before = await db.select().from(schema.clubMemberships);
    const result = await createClubWithOwner(db, {
      userId,
      name: "Duplicate",
      slug: "test-cricket-club",
      organisationType: "club",
      timezone: "Europe/London",
      currency: "GBP",
    });
    expect(result).toMatchObject({ ok: false, code: "slug_taken" });
    const after = await db.select().from(schema.clubMemberships);
    expect(after).toHaveLength(before.length);
  });

  it("merges club draft progress", async () => {
    const [club] = await db.select().from(schema.clubs);
    await updateClubDraft(db, club.id, { branding: { logo: true } });
    await updateClubDraft(db, club.id, { teams: { count: 1 } });
    const [updated] = await db.select().from(schema.clubs).where(eq(schema.clubs.id, club.id));
    expect(updated.onboardingDraft).toMatchObject({ branding: { logo: true }, teams: { count: 1 } });
  });

  it("creates a cricket team scoped to the club", async () => {
    const [club] = await db.select().from(schema.clubs);
    const team = await createClubTeam(db, {
      clubId: club.id,
      userId,
      name: "Under 15",
      slug: "under-15",
      ageGroup: "U15",
    });
    expect(team.clubId).toBe(club.id);
    expect(team.name).toBe("Under 15");
  });

  it("creates invitations without attaching roles and accepts them as pending membership", async () => {
    const [club] = await db.select().from(schema.clubs);
    const token = randomUUID();
    await createClubInvitation(db, {
      clubId: club.id,
      userId,
      email: "owner@onboarding.test",
      intendedRole: "coach",
      tokenHash: hash(token),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const result = await acceptClubInvitation(db, {
      token,
      userId,
      email: "owner@onboarding.test",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      const [membership] = await db
        .select()
        .from(schema.clubMemberships)
        .where(eq(schema.clubMemberships.id, result.value.membershipId));
      expect(membership.membershipStatus).toBe("active");
    }
    const roles = await db
      .select({ key: schema.roles.key })
      .from(schema.membershipRoles)
      .innerJoin(schema.roles, eq(schema.membershipRoles.roleId, schema.roles.id));
    expect(roles.map((r) => r.key).sort()).toEqual(["club_owner"]);
  });

  it("joins by registration code without attaching a role", async () => {
    const [club] = await db.select().from(schema.clubs);
    const [invitee] = await db
      .insert(schema.users)
      .values({
        id: randomUUID(),
        email: "joiner@onboarding.test",
        normalizedEmail: "joiner@onboarding.test",
        displayName: "Joiner",
        emailVerifiedAt: new Date(),
      })
      .returning();
    await db.insert(schema.registrationCodes).values({
      clubId: club.id,
      codeHash: hash("join-code"),
      registrationType: "general",
      active: true,
    });
    const result = await joinClubWithCode(db, {
      code: "join-code",
      userId: invitee.id,
      email: invitee.email,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [membership] = await db
      .select()
      .from(schema.clubMemberships)
      .where(eq(schema.clubMemberships.id, result.value.membershipId));
    expect(membership.membershipStatus).toBe("pending");
    const attached = await db
      .select()
      .from(schema.membershipRoles)
      .where(eq(schema.membershipRoles.membershipId, membership.id));
    expect(attached).toHaveLength(0);
  });
});
