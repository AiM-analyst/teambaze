import { and, eq } from "drizzle-orm";
import { clubMemberships, getDb, users } from "@teambaze/database";

/**
 * Re-open a soft-deleted identity after the owner proves control of the same
 * sign-in provider. Historical club rows remain, but memberships are made
 * inactive so a fresh sign-in cannot silently regain old club access.
 */
export async function reactivateDeletedAccount(input: {
  userId: string;
  displayName?: string | null;
  profileImageUrl?: string | null;
  emailVerifiedAt?: Date | null;
}): Promise<void> {
  const now = new Date();
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx
      .update(clubMemberships)
      .set({ membershipStatus: "inactive", updatedAt: now })
      .where(eq(clubMemberships.userId, input.userId));
    await tx
      .update(users)
      .set({
        accountStatus: "active",
        deletedAt: null,
        passwordHash: null,
        displayName: input.displayName ?? undefined,
        profileImageUrl: input.profileImageUrl ?? undefined,
        emailVerifiedAt: input.emailVerifiedAt ?? null,
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaEnrolledAt: null,
        mfaLastUsedStep: null,
        updatedAt: now,
      })
      .where(and(eq(users.id, input.userId), eq(users.accountStatus, "deactivated")));
  });
}
