import { and, eq, isNull } from "drizzle-orm";
import { clubMemberships, clubs, getDb, mfaRecoveryCodes, sessions, users } from "@teambaze/database";

/**
 * Deactivate an identity without deleting club history. This is shared by the
 * password and OAuth re-authentication paths so both confirmations have the
 * same result and session revocation guarantees.
 */
export async function deactivateAccount(userId: string, now = new Date()): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.update(clubs).set({ ownerUserId: null, updatedAt: now }).where(eq(clubs.ownerUserId, userId));
    await tx.update(clubMemberships).set({ membershipStatus: "inactive", updatedAt: now }).where(eq(clubMemberships.userId, userId));
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
    await tx.update(users).set({
      accountStatus: "deactivated",
      deletedAt: now,
      mfaEnabled: false,
      mfaSecretEncrypted: null,
      mfaEnrolledAt: null,
      mfaLastUsedStep: null,
      updatedAt: now,
    }).where(eq(users.id, userId));
    await tx.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  });
}
