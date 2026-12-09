import { createHash, randomBytes, scryptSync } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, closeDb } from "../client.js";
import * as s from "../schema/index.js";
import { seedCatalog } from "./catalog.js";

/**
 * Demo sign-in password. Seeded users previously had no password_hash and no
 * email_verified_at, so POST /api/auth/signin rejected them with a generic
 * 401 — the "demo owner sign-in" step of the Club Admin journey could not be
 * exercised at all. This mirrors @teambaze/auth hashPassword (scrypt, same
 * parameters) without adding a package dependency to the data layer.
 */
const DEMO_PASSWORD = "DemoPass123!";
const SCRYPT = { N: 16384, r: 8, p: 1, keyLen: 64 } as const;

function demoPasswordHash(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT.keyLen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
  });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

/**
 * Development-only seed. NEVER run in production.
 * Guarded by NODE_ENV + explicit ALLOW_SEED flag.
 *
 * Creates (idempotently via fixed UUIDs + find-or-create resolution):
 * - sports: cricket, football, basketball, rugby
 * - roles + permissions catalogue with grants
 * - demo club ("Demo Cricket Club (TEST DATA)" — clearly-marked local
 *   demo data, not a real club)
 * - demo users (owner, coach, player, parent, fan), memberships + roles
 * - season, teams, fixtures, training + attendance
 * - invoice + payment + ledger rows marked TEST
 *
 * Rerun-safe: every block first looks up the existing TEST row by its
 * natural key (slug, invoice number, idempotency key, …) and reuses it,
 * so a second run never creates dangling foreign-key references.
 */

const DEMO = {
  clubId: "11111111-1111-4111-8111-111111111111",
  ownerId: "22222222-2222-4222-8222-222222222222",
  coachId: "33333333-3333-4333-8333-333333333333",
  playerId: "44444444-4444-4444-8444-444444444444",
  parentId: "55555555-5555-4555-8555-555555555555",
  fanId: "66666666-6666-4666-8666-666666666666",
  seasonId: "77777777-7777-4777-8777-777777777777",
  team1Id: "88888888-8888-4888-8888-888888888888",
  team2Id: "99999999-9999-4999-8999-999999999999",
  // Deterministic finance + scheduling IDs: reruns reuse the same rows
  // instead of generating dangling references (see finance block below).
  categoryId: "aaaaaaa1-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  invoiceId: "bbbbbbb2-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
  paymentId: "ccccccc3-cccc-4ccc-8ccc-ccccccccccc3",
  allocationId: "ddddddd4-dddd-4ddd-8ddd-ddddddddddd4",
  ledgerId: "eeeeeee5-eeee-4eee-8eee-eeeeeeeeeee5",
  fixtureId: "fffffff6-ffff-4fff-8fff-fffffffffff6",
  trainingSessionId: "07107107-0710-4071-8071-071071071071",
  membershipOwnerId: "12121212-1212-4121-8121-121212121212",
  membershipCoachId: "34343434-3434-4343-8343-343434343434",
  membershipPlayerId: "45454545-4545-4454-8454-454545454545",
  membershipParentId: "56565656-5656-4565-8565-565656565656",
  membershipFanId: "67676767-6767-4676-8676-676767676767",
  invitationId: "89898989-8989-4898-8898-898989898989",
};

const DEMO_USER_IDS = [
  DEMO.ownerId,
  DEMO.coachId,
  DEMO.playerId,
  DEMO.parentId,
  DEMO.fanId,
];

const TEST_INVOICE_NUMBER = "TEST-0001";
const TEST_PAYMENT_KEY = "seed-test-TEST-0001";
const TEST_LEDGER_KEY = "seed-ledger-TEST-0001";
const TEST_CATEGORY_KEY = "membership_dues";

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed in production (NODE_ENV=production).");
  }
  if (process.env.ALLOW_SEED !== "true") {
    throw new Error("Refusing to seed: set ALLOW_SEED=true explicitly for dev seeding.");
  }

  const db = getDb();
  console.log("Seeding development data (clearly marked TEST/DEMO)...");

  // Reference catalogue (sports, permissions, roles, grants)
  await seedCatalog(db);
  const roleIdByKey = new Map<string, string>();
  for (const r of await db.select().from(s.roles)) roleIdByKey.set(r.key, r.id);

  // Demo users
  const demoUsers = [
    { id: DEMO.ownerId, email: "owner@demo.teambaze.local", displayName: "Demo Owner" },
    { id: DEMO.coachId, email: "coach@demo.teambaze.local", displayName: "Demo Coach" },
    { id: DEMO.playerId, email: "player@demo.teambaze.local", displayName: "Demo Player" },
    { id: DEMO.parentId, email: "parent@demo.teambaze.local", displayName: "Demo Parent" },
    { id: DEMO.fanId, email: "fan@demo.teambaze.local", displayName: "Demo Fan" },
  ];
  for (const u of demoUsers) {
    // Upsert, not insert-ignore: a rerun must repair demo users created by an
    // earlier seed that had no password and were therefore unable to sign in.
    await db
      .insert(s.users)
      .values({
        id: u.id,
        email: u.email,
        normalizedEmail: u.email.toLowerCase(),
        displayName: u.displayName,
        passwordHash: demoPasswordHash(DEMO_PASSWORD),
        emailVerifiedAt: new Date(),
        accountStatus: "active",
      })
      .onConflictDoUpdate({
        target: s.users.id,
        set: {
          passwordHash: demoPasswordHash(DEMO_PASSWORD),
          emailVerifiedAt: new Date(),
          accountStatus: "active",
        },
      });
  }

  // Demo club
  await db
    .insert(s.clubs)
    .values({
      id: DEMO.clubId,
      name: "Demo Cricket Club (TEST DATA)",
      slug: "demo-cricket-club",
      description: "Seed data only — not a real club.",
      timezone: "Europe/London",
      currency: "GBP",
      clubStatus: "active",
      ownerUserId: DEMO.ownerId,
    })
    .onConflictDoNothing({ target: s.clubs.id });

  // Memberships + roles (find-or-create: reuse the existing ACTIVE
  // membership when one is present, including rows left by earlier runs
  // that used different IDs).
  const memberships: Array<{ id: string; userId: string; type: "staff" | "player" | "parent" | "fan" | "general"; role: string }> = [
    { id: DEMO.membershipOwnerId, userId: DEMO.ownerId, type: "staff", role: "club_owner" },
    { id: DEMO.membershipCoachId, userId: DEMO.coachId, type: "staff", role: "coach" },
    { id: DEMO.membershipPlayerId, userId: DEMO.playerId, type: "player", role: "player" },
    { id: DEMO.membershipParentId, userId: DEMO.parentId, type: "parent", role: "parent" },
    { id: DEMO.membershipFanId, userId: DEMO.fanId, type: "fan", role: "fan" },
  ];
  const membershipIdByUser = new Map<string, string>();
  for (const m of memberships) {
    const existingMembership = await db
      .select({ id: s.clubMemberships.id })
      .from(s.clubMemberships)
      .where(
        and(
          eq(s.clubMemberships.clubId, DEMO.clubId),
          eq(s.clubMemberships.userId, m.userId),
          eq(s.clubMemberships.membershipStatus, "active"),
        ),
      )
      .limit(1);
    if (existingMembership.length > 0) {
      membershipIdByUser.set(m.userId, existingMembership[0].id);
      continue;
    }
    await db
      .insert(s.clubMemberships)
      .values({
        id: m.id,
        clubId: DEMO.clubId,
        userId: m.userId,
        membershipStatus: "active",
        membershipType: m.type,
        joinedAt: new Date(),
      })
      .onConflictDoNothing({ target: s.clubMemberships.id });
    const rechecked = await db
      .select({ id: s.clubMemberships.id })
      .from(s.clubMemberships)
      .where(
        and(
          eq(s.clubMemberships.clubId, DEMO.clubId),
          eq(s.clubMemberships.userId, m.userId),
          eq(s.clubMemberships.membershipStatus, "active"),
        ),
      )
      .limit(1);
    if (rechecked.length > 0) membershipIdByUser.set(m.userId, rechecked[0].id);
  }
  // Backfill: resolve any demo membership this run did not create.
  const demoMemberships = await db
    .select({ id: s.clubMemberships.id, userId: s.clubMemberships.userId })
    .from(s.clubMemberships)
    .where(eq(s.clubMemberships.clubId, DEMO.clubId));
  for (const row of demoMemberships) {
    if (DEMO_USER_IDS.includes(row.userId) && !membershipIdByUser.has(row.userId)) {
      membershipIdByUser.set(row.userId, row.id);
    }
  }
  for (const m of memberships) {
    const mid = membershipIdByUser.get(m.userId);
    const rid = roleIdByKey.get(m.role);
    if (mid && rid) {
      await db
        .insert(s.membershipRoles)
        .values({ membershipId: mid, roleId: rid })
        .onConflictDoNothing({ target: [s.membershipRoles.membershipId, s.membershipRoles.roleId] });
    }
  }

  // Parent → child link (verified demo)
  await db.insert(s.parentGuardianRelationships).values({
    parentUserId: DEMO.parentId,
    childUserId: DEMO.playerId,
    clubId: DEMO.clubId,
    relationshipType: "parent",
    verificationStatus: "verified",
    verifiedAt: new Date(),
  }).onConflictDoNothing({
    target: [
      s.parentGuardianRelationships.parentUserId,
      s.parentGuardianRelationships.childUserId,
      s.parentGuardianRelationships.clubId,
    ],
  });

  // Season + teams + fixtures + training + attendance
  await db.insert(s.seasons).values({
    id: DEMO.seasonId, clubId: DEMO.clubId, name: "2025 Season (TEST)",
    status: "active",
  }).onConflictDoNothing({ target: s.seasons.id });

  await db.insert(s.teams).values({
    id: DEMO.team1Id, clubId: DEMO.clubId, name: "Demo First XI (TEST)", slug: "demo-first-xi", status: "active",
  }).onConflictDoNothing({ target: s.teams.id });
  await db.insert(s.teams).values({
    id: DEMO.team2Id, clubId: DEMO.clubId, name: "Demo Second XI (TEST)", slug: "demo-second-xi", status: "active",
  }).onConflictDoNothing({ target: s.teams.id });

  // Fixture: reuse the existing TEST fixture when one is present so
  // reruns do not accumulate duplicate fixtures.
  const existingFixtures = await db
    .select({ id: s.fixtures.id })
    .from(s.fixtures)
    .where(
      and(
        eq(s.fixtures.clubId, DEMO.clubId),
        eq(s.fixtures.resultSummary, "TEST fixture"),
      ),
    )
    .limit(1);
  const fixtureId = existingFixtures.length > 0 ? existingFixtures[0].id : DEMO.fixtureId;
  if (existingFixtures.length === 0) {
    await db.insert(s.fixtures).values({
      id: fixtureId,
      clubId: DEMO.clubId,
      seasonId: DEMO.seasonId,
      homeTeamId: DEMO.team1Id,
      awayTeamId: DEMO.team2Id,
      scheduledAt: new Date(Date.now() + 7 * 86400000),
      fixtureStatus: "scheduled",
      resultSummary: "TEST fixture",
    }).onConflictDoNothing({ target: s.fixtures.id });
  }

  // Training session: same find-or-create pattern by TEST title.
  const existingSessions = await db
    .select({ id: s.trainingSessions.id })
    .from(s.trainingSessions)
    .where(
      and(
        eq(s.trainingSessions.clubId, DEMO.clubId),
        eq(s.trainingSessions.title, "Demo nets session (TEST)"),
      ),
    )
    .limit(1);
  const sessionId = existingSessions.length > 0 ? existingSessions[0].id : DEMO.trainingSessionId;
  if (existingSessions.length === 0) {
    await db.insert(s.trainingSessions).values({
      id: sessionId,
      clubId: DEMO.clubId,
      teamId: DEMO.team1Id,
      coachUserId: DEMO.coachId,
      title: "Demo nets session (TEST)",
      startsAt: new Date(Date.now() + 2 * 86400000),
      sessionStatus: "scheduled",
    }).onConflictDoNothing({ target: s.trainingSessions.id });
  }
  await db.insert(s.attendanceRecords).values({
    clubId: DEMO.clubId,
    sessionId,
    userId: DEMO.playerId,
    attendanceStatus: "present",
    markedBy: DEMO.coachId,
  }).onConflictDoNothing({
    target: [s.attendanceRecords.sessionId, s.attendanceRecords.userId],
  });

  // Finance TEST rows (minor units: £25.00 = 2500).
  //
  // Find-or-create in dependency order — category → invoice → payment →
  // allocation → ledger — resolving each row by its natural key first.
  // This is the fix for the reported failure: the old script generated a
  // fresh random invoiceId on every run while `invoiceNumber` TEST-0001 is
  // unique per club, so reruns silently skipped the invoice insert
  // (ON CONFLICT DO NOTHING) and then tried to allocate against the
  // never-inserted new ID.
  const existingCategories = await db
    .select({ id: s.financialCategories.id })
    .from(s.financialCategories)
    .where(
      and(
        eq(s.financialCategories.clubId, DEMO.clubId),
        eq(s.financialCategories.key, TEST_CATEGORY_KEY),
      ),
    )
    .limit(1);
  const catId = existingCategories.length > 0 ? existingCategories[0].id : DEMO.categoryId;
  if (existingCategories.length === 0) {
    await db.insert(s.financialCategories).values({
      id: catId, clubId: DEMO.clubId, key: TEST_CATEGORY_KEY, name: "Membership dues (TEST)",
    }).onConflictDoNothing({ target: s.financialCategories.id });
  }

  const existingInvoices = await db
    .select({ id: s.invoices.id })
    .from(s.invoices)
    .where(
      and(
        eq(s.invoices.clubId, DEMO.clubId),
        eq(s.invoices.invoiceNumber, TEST_INVOICE_NUMBER),
      ),
    )
    .limit(1);
  const invoiceId = existingInvoices.length > 0 ? existingInvoices[0].id : DEMO.invoiceId;
  if (existingInvoices.length === 0) {
    await db.insert(s.invoices).values({
      id: invoiceId,
      clubId: DEMO.clubId,
      invoiceNumber: TEST_INVOICE_NUMBER,
      billedUserId: DEMO.playerId,
      categoryId: catId,
      currency: "GBP",
      amountDue: 2500,
      amountPaid: 2500,
      status: "paid",
      issuedAt: new Date(),
      createdBy: DEMO.ownerId,
    }).onConflictDoNothing({ target: s.invoices.id });
  }

  // Live-DB-safe TEST settlement:
  // - TEST-0001 may already be settled by a legacy payment whose
  //   idempotency key uses the old invoice-UUID pattern
  //   (e.g. seed-test-<uuid>) instead of TEST_PAYMENT_KEY.
  // - Never create a second payment for the same TEST invoice and never
  //   update the existing invoice/payment rows. Reuse by natural key.
  // Resolution order for paymentId:
  //   1) allocation already pointing at this invoice -> its paymentId
  //   2) payment with the stable TEST_PAYMENT_KEY
  //   3) legacy TEST payment (same club + providerReference TEST-MANUAL-001)
  //   4) insert a fresh TEST payment with the stable key (fresh DBs only)
  const existingAllocations = await db
    .select({ id: s.paymentAllocations.id, paymentId: s.paymentAllocations.paymentId })
    .from(s.paymentAllocations)
    .where(eq(s.paymentAllocations.invoiceId, invoiceId))
    .limit(1);
  let paymentId: string | null =
    existingAllocations.length > 0 ? existingAllocations[0].paymentId : null;

  if (paymentId === null) {
    const stablePayments = await db
      .select({ id: s.payments.id })
      .from(s.payments)
      .where(eq(s.payments.idempotencyKey, TEST_PAYMENT_KEY))
      .limit(1);
    if (stablePayments.length > 0) {
      paymentId = stablePayments[0].id;
    } else {
      // Legacy fallback: old seeds keyed payments as seed-test-<invoiceUuid>.
      // Match the TEST payment by its TEST-only provider reference within
      // this demo club. SELECT-only; never modifies existing rows.
      const legacyPayments = await db
        .select({ id: s.payments.id })
        .from(s.payments)
        .where(
          and(
            eq(s.payments.clubId, DEMO.clubId),
            eq(s.payments.providerReference, "TEST-MANUAL-001"),
          ),
        )
        .limit(1);
      if (legacyPayments.length > 0) {
        paymentId = legacyPayments[0].id;
      } else {
        paymentId = DEMO.paymentId;
        await db.insert(s.payments).values({
          id: paymentId,
          clubId: DEMO.clubId,
          payerUserId: DEMO.playerId,
          currency: "GBP",
          amount: 2500,
          method: "manual_bank_transfer",
          status: "manually_verified",
          providerReference: "TEST-MANUAL-001",
          idempotencyKey: TEST_PAYMENT_KEY,
          receivedAt: new Date(),
          verifiedBy: DEMO.ownerId,
        }).onConflictDoNothing({ target: s.payments.id });
      }
    }
  }

  // Allocation: insert only when none exists for this invoice. Never
  // touches the existing valid allocation.
  if (existingAllocations.length === 0) {
    await db.insert(s.paymentAllocations).values({
      id: DEMO.allocationId,
      paymentId: paymentId as string,
      invoiceId,
      amount: 2500,
    }).onConflictDoNothing({ target: s.paymentAllocations.id });
  }

  // Ledger: ensure exactly one TEST ledger row; insert only when missing.
  // Runs even when the allocation already existed, so a settled invoice
  // with a missing ledger still heals without touching payment/invoice.
  const existingLedger = await db
    .select({ id: s.financialTransactions.id })
    .from(s.financialTransactions)
    .where(eq(s.financialTransactions.idempotencyKey, TEST_LEDGER_KEY))
    .limit(1);
  if (existingLedger.length === 0) {
    await db.insert(s.financialTransactions).values({
      id: DEMO.ledgerId,
      clubId: DEMO.clubId,
      categoryId: catId,
      paymentId: paymentId as string,
      invoiceId,
      amount: 2500,
      currency: "GBP",
      direction: "credit",
      providerReference: "TEST-MANUAL-001",
      idempotencyKey: TEST_LEDGER_KEY,
      recordedBy: DEMO.ownerId,
    }).onConflictDoNothing({ target: s.financialTransactions.id });
  }

  // Audit + notification demo rows (append-only logs: one row per run is
  // intentional and harmless).
  await db.insert(s.auditLogs).values({
    actorUserId: DEMO.ownerId,
    clubId: DEMO.clubId,
    action: "seed.completed",
    resourceType: "club",
    resourceId: DEMO.clubId,
    metadata: { note: "TEST seed data" },
  });
  await db.insert(s.notifications).values({
    userId: DEMO.playerId,
    clubId: DEMO.clubId,
    eventKey: "payment.confirmed",
    channel: "in_app",
    subject: "TEST payment confirmed",
    body: "Seed data only.",
    status: "sent",
  });

  // Registration code (hashed) + invitation (hashed) demos.
  // Registration codes carry no unique constraint on code_hash, so check
  // first to avoid accumulating duplicates on reruns.
  const existingCodes = await db
    .select({ id: s.registrationCodes.id })
    .from(s.registrationCodes)
    .where(
      and(
        eq(s.registrationCodes.clubId, DEMO.clubId),
        eq(s.registrationCodes.codeHash, sha256("demo-player-code")),
      ),
    )
    .limit(1);
  if (existingCodes.length === 0) {
    await db.insert(s.registrationCodes).values({
      clubId: DEMO.clubId,
      codeHash: sha256("demo-player-code"),
      registrationType: "player",
      usageLimit: 50,
      usageCount: 0,
      active: true,
      createdBy: DEMO.ownerId,
    }).onConflictDoNothing();
  }
  const existingInvites = await db
    .select({ id: s.invitations.id })
    .from(s.invitations)
    .where(
      and(
        eq(s.invitations.clubId, DEMO.clubId),
        eq(s.invitations.invitedEmail, "newcoach@demo.teambaze.local"),
        eq(s.invitations.invitationStatus, "pending"),
      ),
    )
    .limit(1);
  if (existingInvites.length === 0) {
    await db.insert(s.invitations).values({
      id: DEMO.invitationId,
      clubId: DEMO.clubId,
      invitedEmail: "newcoach@demo.teambaze.local",
      invitedByUserId: DEMO.ownerId,
      intendedRole: "coach",
      tokenHash: sha256("demo-invite-coach"),
      expiresAt: new Date(Date.now() + 7 * 86400000),
      invitationStatus: "pending",
    }).onConflictDoNothing({ target: s.invitations.id });
  }

  // Performance / RSVP / injury / standings TEST rows (migration 0008).
  // Find-or-create by natural key so reruns stay idempotent.
  const existingPerf = await db
    .select({ id: s.playerPerformanceStats.id })
    .from(s.playerPerformanceStats)
    .where(
      and(
        eq(s.playerPerformanceStats.clubId, DEMO.clubId),
        eq(s.playerPerformanceStats.userId, DEMO.playerId),
        eq(s.playerPerformanceStats.notes, "TEST fixture performance"),
      ),
    )
    .limit(1);
  if (existingPerf.length === 0) {
    await db.insert(s.playerPerformanceStats).values({
      id: "a1a1a1a1-1111-4111-8111-1111111111a1",
      clubId: DEMO.clubId,
      userId: DEMO.playerId,
      teamId: DEMO.team1Id,
      fixtureId,
      appearances: 1,
      minutesPlayed: 74,
      metrics: { runs: 42, ballsFaced: 51, strikeRate: 82.4, catches: 2 },
      notes: "TEST fixture performance",
    }).onConflictDoNothing({ target: s.playerPerformanceStats.id });
    // Season aggregate row (fixtureId null) for the dashboard tiles.
    await db.insert(s.playerPerformanceStats).values({
      id: "a1a1a1a1-1111-4111-8111-1111111111a2",
      clubId: DEMO.clubId,
      userId: DEMO.playerId,
      teamId: DEMO.team1Id,
      fixtureId: null,
      appearances: 6,
      minutesPlayed: 412,
      metrics: { runs: 236, battingAverage: 39.3, highestScore: 71, catches: 5 },
      notes: "TEST season aggregate",
    }).onConflictDoNothing({ target: s.playerPerformanceStats.id });
  }

  const existingRsvp = await db
    .select({ id: s.fixtureRsvps.id })
    .from(s.fixtureRsvps)
    .where(
      and(
        eq(s.fixtureRsvps.clubId, DEMO.clubId),
        eq(s.fixtureRsvps.userId, DEMO.playerId),
        eq(s.fixtureRsvps.fixtureId, fixtureId),
      ),
    )
    .limit(1);
  if (existingRsvp.length === 0) {
    await db.insert(s.fixtureRsvps).values({
      id: "b2b2b2b2-2222-4222-8222-2222222222b2",
      clubId: DEMO.clubId,
      fixtureId,
      userId: DEMO.playerId,
      rsvpStatus: "available",
      note: "TEST RSVP",
      respondedAt: new Date(),
    }).onConflictDoNothing({ target: s.fixtureRsvps.id });
  }

  const existingInjury = await db
    .select({ id: s.playerInjuryRecords.id })
    .from(s.playerInjuryRecords)
    .where(
      and(
        eq(s.playerInjuryRecords.clubId, DEMO.clubId),
        eq(s.playerInjuryRecords.userId, DEMO.playerId),
        eq(s.playerInjuryRecords.notes, "TEST injury record"),
      ),
    )
    .limit(1);
  if (existingInjury.length === 0) {
    await db.insert(s.playerInjuryRecords).values({
      id: "c3c3c3c3-3333-4333-8333-3333333333c3",
      clubId: DEMO.clubId,
      userId: DEMO.playerId,
      teamId: DEMO.team1Id,
      injuryType: "Hamstring strain (TEST)",
      severity: "minor",
      status: "recovering",
      onsetDate: new Date(Date.now() - 21 * 86400000).toISOString().slice(0, 10),
      expectedReturnDate: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10),
      notes: "TEST injury record",
    }).onConflictDoNothing({ target: s.playerInjuryRecords.id });
  }

  // TEST competition + standings for both demo teams.
  const existingComp = await db
    .select({ id: s.competitions.id })
    .from(s.competitions)
    .where(
      and(
        eq(s.competitions.clubId, DEMO.clubId),
        eq(s.competitions.name, "Demo Summer League (TEST)"),
      ),
    )
    .limit(1);
  const competitionId =
    existingComp.length > 0 ? existingComp[0].id : "d4d4d4d4-4444-4444-8444-4444444444d4";
  if (existingComp.length === 0) {
    await db.insert(s.competitions).values({
      id: competitionId,
      clubId: DEMO.clubId,
      seasonId: DEMO.seasonId,
      name: "Demo Summer League (TEST)",
      format: "league",
      status: "active",
    }).onConflictDoNothing({ target: s.competitions.id });
  }
  const existingStandings = await db
    .select({ id: s.competitionStandings.id })
    .from(s.competitionStandings)
    .where(
      and(
        eq(s.competitionStandings.clubId, DEMO.clubId),
        eq(s.competitionStandings.competitionId, competitionId),
        eq(s.competitionStandings.teamId, DEMO.team1Id),
      ),
    )
    .limit(1);
  if (existingStandings.length === 0) {
    await db.insert(s.competitionStandings).values([
      {
        id: "e5e5e5e5-5555-4555-8555-5555555555e5",
        clubId: DEMO.clubId,
        competitionId,
        teamId: DEMO.team1Id,
        played: 6, won: 4, drawn: 1, lost: 1,
        scoredFor: 118, scoredAgainst: 84, points: 13, position: 1,
      },
      {
        id: "e5e5e5e5-5555-4555-8555-5555555555e6",
        clubId: DEMO.clubId,
        competitionId,
        teamId: DEMO.team2Id,
        played: 6, won: 2, drawn: 1, lost: 3,
        scoredFor: 76, scoredAgainst: 98, points: 7, position: 3,
      },
    ]).onConflictDoNothing({ target: s.competitionStandings.id });
  }

  console.log(
    `Seed complete. Demo login: owner/coach/player/parent/fan @demo.teambaze.local — password ${DEMO_PASSWORD} (dev only, verified accounts)`,
  );
  await closeDb();
}

main().catch(async (err) => {
  console.error(err);
  try { await closeDb(); } catch { /* noop */ }
  process.exit(1);
});
