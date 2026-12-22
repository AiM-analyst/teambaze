/**
 * Club onboarding data layer.
 *
 * Every function receives an already-authenticated userId and only reads or
 * writes rows owned by that user or a club where they hold an active
 * membership (checked by the route via withClubAccess). The creation
 * transaction is the ONLY supported way to attach the initial club_owner
 * role; invitation/code paths always create pending memberships with no roles.
 */
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import {
  clubMemberships,
  clubs,
  invitations,
  membershipRoles,
  onboardingDrafts,
  registrationApplications,
  registrationCodes,
  roles,
  sports,
  teams,
  venues,
  users,
} from "./schema/index.js";
import type { Db } from "./client.js";
import { writeAuditLog, type AuditDb } from "./audit.js";
import { formatMembershipNumber, membershipPrefix } from "./member-management.js";
import { createHash } from "node:crypto";

const sha256Hex = (value: string): string => createHash("sha256").update(value).digest("hex");

export const ORGANISATION_TYPES = ["club", "academy", "franchise"] as const;
export type OrganisationType = (typeof ORGANISATION_TYPES)[number];

export interface CreateClubInput {
  userId: string;
  name: string;
  slug: string;
  organisationType: OrganisationType;
  shortName?: string | null;
  description?: string | null;
  history?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  websiteUrl?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  timezone: string;
  currency: string;
  primarySportKey?: string;
  homeVenueName?: string | null;
}

export type OnboardingResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: "invalid_sport" | "invalid_role" | "user_not_found" | "slug_taken" };

async function nextMembershipNumber(
  db: AuditDb,
  clubId: string,
  slug: string,
): Promise<string> {
  const prefix = membershipPrefix(slug);
  const [row] = await db
    .select({ value: sql<string>`COALESCE(MAX((substring(membership_number from '[0-9]+$'))::int), 0) + 1` })
    .from(clubMemberships)
    .where(and(eq(clubMemberships.clubId, clubId), sql`membership_number LIKE ${`${prefix}-%`}`));
  return formatMembershipNumber(prefix, Number(row?.value ?? 1));
}

/**
 * Live duplicate check for the club identity form. Case-insensitive and
 * trimmed so "Test CC" and " test cc " collide. Advisory only: the POST
 * handler's unique constraint remains the source of truth.
 */
export async function isClubSlugTaken(db: Db, slug: string): Promise<boolean> {
  const normalised = slug.trim().toLowerCase();
  if (!normalised) return false;
  const [row] = await db
    .select({ id: clubs.id })
    .from(clubs)
    .where(sql`lower(${clubs.slug}) = ${normalised}`)
    .limit(1);
  return Boolean(row);
}

/** Create club + active owner membership + club_owner role in one transaction. */
export async function createClubWithOwner(
  db: Db,
  input: CreateClubInput,
): Promise<OnboardingResult<{ club: typeof clubs.$inferSelect; membershipId: string }>> {
  return db.transaction(async (tx) => {
    const [user] = await tx.select().from(users).where(eq(users.id, input.userId)).limit(1);
    if (!user) return { ok: false, code: "user_not_found" };
    const [sport] = await tx
      .select({ id: sports.id })
      .from(sports)
      .where(eq(sports.slug, input.primarySportKey ?? "cricket"))
      .limit(1);
    if (!sport) return { ok: false, code: "invalid_sport" };
    const [ownerRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, "club_owner"))
      .limit(1);
    if (!ownerRole) return { ok: false, code: "invalid_role" };

    const [draft] = await tx
      .select()
      .from(onboardingDrafts)
      .where(eq(onboardingDrafts.userId, input.userId))
      .limit(1);

    let clubId: string;
    try {
      const [existing] = await tx
        .select({ id: clubs.id })
        .from(clubs)
        .where(sql`lower(${clubs.slug}) = ${input.slug.trim().toLowerCase()}`)
        .limit(1);
      if (existing) return { ok: false, code: "slug_taken" };
      const [club] = await tx
        .insert(clubs)
        .values({
          name: input.name,
          slug: input.slug,
          shortName: input.shortName ?? null,
          legalName: null,
          description: input.description ?? null,
          history: input.history ?? null,
          contactEmail: input.contactEmail ?? null,
          contactPhone: input.contactPhone ?? null,
          websiteUrl: input.websiteUrl ?? null,
          address: input.address ?? null,
          city: input.city ?? null,
          state: input.state ?? null,
          country: input.country ?? null,
          timezone: input.timezone,
          currency: input.currency,
          primarySportId: sport.id,
          organisationType: input.organisationType,
          socialProfiles: {},
          onboardingDraft: (draft?.data ?? {}) as Record<string, unknown>,
          clubStatus: "draft",
          ownerUserId: input.userId,
          updatedAt: new Date(),
        })
        .returning();
      clubId = club.id;

      // A club is not complete without a place to play. Keep the venue as a
      // first-class row so fixtures and training can reference it immediately.
      const venueName = input.homeVenueName?.trim().slice(0, 200) || `${input.name.trim()} Home Ground`;
      const [venue] = await tx.insert(venues).values({
        clubId,
        name: venueName,
        address: input.address ?? null,
        status: "active",
      }).returning({ id: venues.id });
      await tx.update(clubs).set({ homeVenueId: venue.id, updatedAt: new Date() }).where(eq(clubs.id, clubId));
    } catch {
      return { ok: false, code: "slug_taken" };
    }

    const membershipNumber = await nextMembershipNumber(tx, clubId, input.slug);
    const now = new Date();
    const [membership] = await tx
      .insert(clubMemberships)
      .values({
        clubId,
        userId: input.userId,
        membershipNumber,
        membershipStatus: "active",
        membershipType: "general",
        joinedAt: now,
        approvedAt: now,
        approvedBy: input.userId,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    await tx.insert(membershipRoles).values({
      membershipId: membership.id,
      roleId: ownerRole.id,
      grantedBy: input.userId,
    });
    await writeAuditLog(tx, {
      actorUserId: input.userId,
      clubId,
      action: "club.created",
      resourceType: "club",
      resourceId: clubId,
      newValues: { name: input.name, organisationType: input.organisationType },
    });
    await writeAuditLog(tx, {
      actorUserId: input.userId,
      clubId,
      action: "member.owner_created",
      resourceType: "club_membership",
      resourceId: membership.id,
    });
    await tx.delete(onboardingDrafts).where(eq(onboardingDrafts.userId, input.userId));
    const [club] = await tx.select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
    return { ok: true, value: { club, membershipId: membership.id } };
  });
}

export async function savePreClubDraft(
  db: Db,
  userId: string,
  patch: { organisationType?: OrganisationType; data?: Record<string, unknown> },
): Promise<void> {
  const [existing] = await db
    .select()
    .from(onboardingDrafts)
    .where(eq(onboardingDrafts.userId, userId))
    .limit(1);
  const now = new Date();
  if (existing) {
    await db
      .update(onboardingDrafts)
      .set({
        organisationType: patch.organisationType ?? existing.organisationType,
        data: { ...(existing.data ?? {}), ...(patch.data ?? {}) },
        updatedAt: now,
      })
      .where(eq(onboardingDrafts.userId, userId));
  } else {
    await db.insert(onboardingDrafts).values({
      userId,
      organisationType: patch.organisationType ?? null,
      data: patch.data ?? {},
      createdAt: now,
      updatedAt: now,
    });
  }
}

/** Merge a step's saved fields into the club's resumable onboarding draft. */
export async function updateClubDraft(
  db: Db,
  clubId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const [club] = await db.select({ onboardingDraft: clubs.onboardingDraft }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
  await db
    .update(clubs)
    .set({
      onboardingDraft: { ...((club?.onboardingDraft as Record<string, unknown>) ?? {}), ...patch },
      updatedAt: new Date(),
    })
    .where(eq(clubs.id, clubId));
}

export async function getOnboardingState(db: Db, userId: string) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const [draft] = await db.select().from(onboardingDrafts).where(eq(onboardingDrafts.userId, userId)).limit(1);
  const draftClubs = await db
    .select()
    .from(clubs)
    .where(and(eq(clubs.ownerUserId, userId), eq(clubs.clubStatus, "draft")))
    .orderBy(desc(clubs.updatedAt));
  const activeClubs = await db
    .select({ club: clubs, membership: clubMemberships })
    .from(clubMemberships)
    .innerJoin(clubs, eq(clubMemberships.clubId, clubs.id))
    .where(and(eq(clubMemberships.userId, userId), eq(clubMemberships.membershipStatus, "active")));
  const pendingInvitations = user
    ? await db
        .select()
        .from(invitations)
        .where(
          and(
            eq(invitations.invitedEmail, user.email.toLowerCase()),
            eq(invitations.invitationStatus, "pending"),
            isNull(invitations.acceptedAt),
            isNull(invitations.revokedAt),
          ),
        )
    : [];
  return {
    user: user ? { id: user.id, email: user.email, displayName: user.displayName } : null,
    draft: draft ?? null,
    draftClubs,
    activeClubs,
    pendingInvitations: pendingInvitations.map((i) => ({
      id: i.id,
      clubId: i.clubId,
      intendedRole: i.intendedRole,
      expiresAt: i.expiresAt.toISOString(),
    })),
  };
}

export async function getOnboardingReview(db: Db, clubId: string) {
  const [club] = await db.select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
  if (!club) return null;
  const clubTeams = await db.select().from(teams).where(eq(teams.clubId, clubId)).orderBy(desc(teams.createdAt));
  const clubInvitations = await db
    .select({ id: invitations.id, intendedRole: invitations.intendedRole, status: invitations.invitationStatus })
    .from(invitations)
    .where(eq(invitations.clubId, clubId));
  const ownerMembership = await db
    .select({ id: clubMemberships.id, status: clubMemberships.membershipStatus })
    .from(clubMemberships)
    .where(and(eq(clubMemberships.clubId, clubId), eq(clubMemberships.userId, club.ownerUserId ?? "")))
    .limit(1);
  const readiness = {
    identity: Boolean(club.name && club.slug && club.contactEmail),
    owner: ownerMembership[0]?.status === "active",
    teams: clubTeams.length > 0,
    invitations: clubInvitations.length > 0,
  };
  return { club, teams: clubTeams, invitations: clubInvitations, readiness };
}

/** Cricket-only create for the onboarding roster step. */
export async function createClubTeam(
  db: Db,
  opts: { clubId: string; userId: string; name: string; slug: string; ageGroup?: string | null; sportId?: string | null },
) {
  return db.transaction(async (tx) => {
    const [team] = await tx
      .insert(teams)
      .values({
        clubId: opts.clubId,
        name: opts.name,
        slug: opts.slug,
        sportId: opts.sportId ?? null,
        ageGroup: opts.ageGroup ?? null,
        status: "active",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    await writeAuditLog(tx, {
      actorUserId: opts.userId,
      clubId: opts.clubId,
      action: "team.created",
      resourceType: "team",
      resourceId: team.id,
      newValues: { name: opts.name, slug: opts.slug },
    });
    return team;
  });
}

export async function createClubInvitation(
  db: Db,
  opts: {
    clubId: string;
    userId: string;
    email: string;
    intendedRole: string;
    tokenHash: string;
    expiresAt: Date;
  },
) {
  return db.transaction(async (tx) => {
    const [invitation] = await tx
      .insert(invitations)
      .values({
        clubId: opts.clubId,
        invitedEmail: opts.email.toLowerCase(),
        invitedByUserId: opts.userId,
        intendedRole: opts.intendedRole,
        tokenHash: opts.tokenHash,
        expiresAt: opts.expiresAt,
        invitationStatus: "pending",
      })
      .returning();
    await writeAuditLog(tx, {
      actorUserId: opts.userId,
      clubId: opts.clubId,
      action: "invitation.created",
      resourceType: "invitation",
      resourceId: invitation.id,
      metadata: { intendedRole: opts.intendedRole },
    });
    return invitation;
  });
}

export async function acceptClubInvitation(
  db: Db,
  opts: { token: string; userId: string; email: string },
): Promise<OnboardingResult<{ clubId: string; membershipId: string }>> {
  return db.transaction(async (tx) => {
    const hash = sha256Hex(opts.token);
    const [invitation] = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.tokenHash, hash), eq(invitations.invitationStatus, "pending")))
      .limit(1);
    if (!invitation || invitation.expiresAt <= new Date() || invitation.revokedAt) {
      return { ok: false, code: "user_not_found" };
    }
    if (invitation.invitedEmail.toLowerCase() !== opts.email.toLowerCase()) {
      return { ok: false, code: "user_not_found" };
    }
    const clubId = invitation.clubId;
    const [existing] = await tx
      .select()
      .from(clubMemberships)
      .where(and(eq(clubMemberships.clubId, clubId), eq(clubMemberships.userId, opts.userId)))
      .limit(1);
    let membershipId = existing?.id;
    if (!membershipId) {
      const [club] = await tx.select().from(clubs).where(eq(clubs.id, clubId)).limit(1);
      const membershipNumber = await nextMembershipNumber(tx, clubId, club?.slug ?? "club");
      const [created] = await tx
        .insert(clubMemberships)
        .values({
          clubId,
          userId: opts.userId,
          membershipNumber,
          membershipStatus: "pending",
          membershipType: "general",
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      membershipId = created.id;
    }
    await tx
      .update(invitations)
      .set({ invitationStatus: "accepted", acceptedAt: new Date() })
      .where(eq(invitations.id, invitation.id));
    await writeAuditLog(tx, {
      actorUserId: opts.userId,
      clubId,
      action: "invitation.accepted",
      resourceType: "invitation",
      resourceId: invitation.id,
    });
    return { ok: true, value: { clubId, membershipId } };
  });
}

export async function joinClubWithCode(
  db: Db,
  opts: { code: string; userId: string; email: string },
): Promise<OnboardingResult<{ clubId: string; membershipId: string }>> {
  return db.transaction(async (tx) => {
    const hash = sha256Hex(opts.code.trim());
    const [code] = await tx.select().from(registrationCodes)
      .where(and(eq(registrationCodes.codeHash, hash), eq(registrationCodes.active, true)))
      .limit(1).for("update");
    if (!code || (code.expiresAt && code.expiresAt <= new Date())) return { ok: false, code: "user_not_found" };
    const [existing] = await tx
      .select()
      .from(clubMemberships)
      .where(and(eq(clubMemberships.clubId, code.clubId), eq(clubMemberships.userId, opts.userId)))
      .limit(1);
    if (existing) return { ok: true, value: { clubId: code.clubId, membershipId: existing.id } };
    if (code.usageLimit !== null && code.usageCount >= code.usageLimit) {
      return { ok: false, code: "user_not_found" };
    }
    await tx.update(registrationCodes).set({ usageCount: sql`${registrationCodes.usageCount} + 1` })
      .where(eq(registrationCodes.id, code.id));
    const [club] = await tx.select().from(clubs).where(eq(clubs.id, code.clubId)).limit(1);
    const membershipNumber = await nextMembershipNumber(tx, code.clubId, club?.slug ?? "club");
    const [membership] = await tx
      .insert(clubMemberships)
      .values({
        clubId: code.clubId,
        userId: opts.userId,
        membershipNumber,
        membershipStatus: "pending",
        membershipType: "general",
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    await tx.insert(registrationApplications).values({
      clubId: code.clubId,
      userId: opts.userId,
      registrationType: code.registrationType,
      registrationCodeId: code.id,
      status: "pending",
    });
    await writeAuditLog(tx, {
      actorUserId: opts.userId,
      clubId: code.clubId,
      action: "membership.code_joined",
      resourceType: "club_membership",
      resourceId: membership.id,
    });
    return { ok: true, value: { clubId: code.clubId, membershipId: membership.id } };
  });
}

export async function completeOnboarding(db: Db, clubId: string, userId: string): Promise<void> {
  return db.transaction(async (tx) => {
    await tx
      .update(clubs)
      .set({ clubStatus: "active", onboardingDraft: { completed: true }, updatedAt: new Date() })
      .where(and(eq(clubs.id, clubId), eq(clubs.ownerUserId, userId)));
    await writeAuditLog(tx, {
      actorUserId: userId,
      clubId,
      action: "onboarding.completed",
      resourceType: "club",
      resourceId: clubId,
    });
  });
}
