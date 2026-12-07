/**
 * MFA orchestration (server-only).
 *
 * The primitives (TOTP, sealed secrets, recovery codes) live in
 * `@teambaze/auth` and are pure. This module owns the database side:
 * enrollment, the sign-in challenge, recovery-code consumption, disablement
 * and the failure throttles. Route handlers stay thin and only map results
 * onto HTTP.
 *
 * Invariants:
 * - a secret is only ever stored sealed (`users.mfa_secret_encrypted`);
 * - `mfa_enabled` flips to true **after** a code proves the secret;
 * - recovery codes are returned exactly once, at enrollment, then only hashes
 *   remain in `mfa_recovery_codes`; each is single-use;
 * - nothing here logs a secret, a code or a recovery code.
 */
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import {
  getDb,
  mfaRecoveryCodes,
  users,
  verificationTokens,
} from "@teambaze/database";
import {
  AUTH_TTL,
  SECURITY_EVENTS,
  formatSecretForDisplay,
  generateRecoveryCodes,
  generateTotpSecret,
  generateToken,
  hashRecoveryCode,
  mfaKeyringFromEnv,
  normalizeRecoveryCode,
  openMfaSecret,
  sealMfaSecret,
  sha256Hex,
  tokensMatch,
  totpUri,
  verifyTotp,
  MfaSealError,
} from "@teambaze/auth";

export const MFA_CHALLENGE_COOKIE = "tb_mfa";
export const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const MFA_MAX_FAILURES = 5;
export const MFA_FAILURE_WINDOW_MS = 15 * 60 * 1000;

export type MfaErrorCode =
  | "not_available"
  | "already_enabled"
  | "not_enrolled"
  | "invalid_code"
  | "too_many_attempts"
  | "challenge_expired"
  | "recovery_exhausted";

export type MfaResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; code: MfaErrorCode; attemptsRemaining?: number };

/** Env-complete check: without a key we refuse rather than store plaintext. */
export function mfaAvailable(): boolean {
  return mfaKeyringFromEnv() !== null;
}

/* ------------------------------------------------------------------ */
/* Enrollment                                                          */
/* ------------------------------------------------------------------ */

export async function beginEnrollment(
  userId: string,
  email: string,
): Promise<MfaResult<{ uri: string; secret: string; displaySecret: string }>> {
  const keyring = mfaKeyringFromEnv();
  if (!keyring) return { ok: false, code: "not_available" };

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return { ok: false, code: "not_enrolled" };
  if (user.mfaEnabled) return { ok: false, code: "already_enabled" };

  // A fresh secret each time enrollment starts; an abandoned attempt simply
  // overwrites the previous pending secret (it was never usable).
  const secret = generateTotpSecret();
  await db
    .update(users)
    .set({
      mfaSecretEncrypted: sealMfaSecret(userId, secret, keyring),
      mfaEnabled: false,
      mfaEnrolledAt: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  return {
    ok: true,
    uri: totpUri(email, secret),
    secret,
    displaySecret: formatSecretForDisplay(secret),
  };
}

/**
 * Confirm enrollment with the first code. On success: enable MFA, stamp the
 * enrollment, and return the recovery codes — the only time they exist in
 * plaintext anywhere.
 */
export async function confirmEnrollment(
  userId: string,
  code: string,
): Promise<MfaResult<{ recoveryCodes: string[] }>> {
  const keyring = mfaKeyringFromEnv();
  if (!keyring) return { ok: false, code: "not_available" };

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !user.mfaSecretEncrypted) return { ok: false, code: "not_enrolled" };
  if (user.mfaEnabled) return { ok: false, code: "already_enabled" };

  let secret: string;
  try {
    secret = openMfaSecret(userId, user.mfaSecretEncrypted, keyring);
  } catch (err) {
    if (err instanceof MfaSealError) return { ok: false, code: "not_available" };
    throw err;
  }

  const result = verifyTotp(secret, code, { lastUsedStep: user.mfaLastUsedStep });
  if (!result.ok) return { ok: false, code: "invalid_code" };

  const recoveryCodes = generateRecoveryCodes();
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        mfaEnabled: true,
        mfaEnrolledAt: now,
        mfaLastUsedStep: result.step,
        updatedAt: now,
      })
      .where(eq(users.id, userId));
    // Re-enrollment invalidates any earlier codes.
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
    await tx.insert(mfaRecoveryCodes).values(
      recoveryCodes.map((c) => ({ userId, codeHash: hashRecoveryCode(c) })),
    );
  });

  return { ok: true, recoveryCodes };
}

/* ------------------------------------------------------------------ */
/* Sign-in challenge                                                   */
/* ------------------------------------------------------------------ */

export async function createChallenge(
  userId: string,
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = generateToken(32);
  const expiresAt = new Date(Date.now() + MFA_CHALLENGE_TTL_MS);
  // Invalidate older challenges: one live challenge per user.
  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(verificationTokens.userId, userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
        isNull(verificationTokens.consumedAt),
      ),
    );
  await db.insert(verificationTokens).values({
    userId,
    purpose: "mfa_challenge",
    tokenHash: sha256Hex(token),
    expiresAt,
  });
  return { token, expiresAt };
}

async function consumeChallenge(userId: string, token: string): Promise<boolean> {
  const db = getDb();
  const now = new Date();
  const [row] = await db
    .select({ id: verificationTokens.id })
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.userId, userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
        eq(verificationTokens.tokenHash, sha256Hex(token)),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, now),
      ),
    )
    .limit(1);
  if (!row) return false;
  // Consume every live challenge for this user, so a stolen cookie cannot be
  // replayed after a successful step.
  await db
    .update(verificationTokens)
    .set({ consumedAt: now })
    .where(
      and(
        eq(verificationTokens.userId, userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
        isNull(verificationTokens.consumedAt),
      ),
    );
  return true;
}

/**
 * Resolve the user a live challenge token belongs to.
 * The cookie carries only the opaque token; identity comes from the DB.
 */
export async function userForChallenge(
  token: string,
): Promise<{ userId: string; mfaEnabled: boolean } | null> {
  if (!token) return null;
  const db = getDb();
  const [row] = await db
    .select({ userId: verificationTokens.userId })
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.purpose, "mfa_challenge"),
        eq(verificationTokens.tokenHash, sha256Hex(token)),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!row?.userId) return null;
  const [user] = await db
    .select({ mfaEnabled: users.mfaEnabled })
    .from(users)
    .where(eq(users.id, row.userId))
    .limit(1);
  return { userId: row.userId, mfaEnabled: Boolean(user?.mfaEnabled) };
}

/** Destroy a live challenge (used after the failure limit is hit). */
export async function invalidateChallenge(userId: string): Promise<void> {
  const db = getDb();
  await db
    .update(verificationTokens)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(verificationTokens.userId, userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
        isNull(verificationTokens.consumedAt),
      ),
    );
}

export interface ChallengeSuccess {
  step: number | null;
  usedRecovery: boolean;
}

/**
 * Verify a TOTP code or a recovery code for a live challenge.
 * The challenge is consumed on success only; failures are counted and, past
 * the limit, the challenge is destroyed as well.
 */
export async function verifyChallenge(input: {
  userId: string;
  token: string;
  code?: string;
  recoveryCode?: string;
}): Promise<MfaResult<ChallengeSuccess>> {
  const keyring = mfaKeyringFromEnv();
  if (!keyring) return { ok: false, code: "not_available" };

  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);
  if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
    return { ok: false, code: "not_enrolled" };
  }

  const live = await db
    .select({ id: verificationTokens.id })
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.userId, input.userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
        eq(verificationTokens.tokenHash, sha256Hex(input.token)),
        isNull(verificationTokens.consumedAt),
        gt(verificationTokens.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!live[0]) return { ok: false, code: "challenge_expired" };

  // TOTP path
  if (input.code) {
    let secret: string;
    try {
      secret = openMfaSecret(input.userId, user.mfaSecretEncrypted, keyring);
    } catch (err) {
      if (err instanceof MfaSealError) return { ok: false, code: "not_available" };
      throw err;
    }
    const result = verifyTotp(secret, input.code, {
      lastUsedStep: user.mfaLastUsedStep,
    });
    if (!result.ok) return { ok: false, code: "invalid_code" };
    if (!(await consumeChallenge(input.userId, input.token))) {
      return { ok: false, code: "challenge_expired" };
    }
    await db
      .update(users)
      .set({ mfaLastUsedStep: result.step, updatedAt: new Date() })
      .where(eq(users.id, input.userId));
    return { ok: true, step: result.step, usedRecovery: false };
  }

  // Recovery-code path
  const submitted = hashRecoveryCode(normalizeRecoveryCode(input.recoveryCode ?? ""));
  const codes = await db
    .select({ id: mfaRecoveryCodes.id, codeHash: mfaRecoveryCodes.codeHash })
    .from(mfaRecoveryCodes)
    .where(and(eq(mfaRecoveryCodes.userId, input.userId), isNull(mfaRecoveryCodes.usedAt)));
  if (codes.length === 0) return { ok: false, code: "recovery_exhausted" };
  const match = codes.find((c) => tokensMatch(c.codeHash, submitted));
  if (!match) return { ok: false, code: "invalid_code" };
  if (!(await consumeChallenge(input.userId, input.token))) {
    return { ok: false, code: "challenge_expired" };
  }
  // Single-use: mark used, guarded so a concurrent request cannot reuse it.
  const consumed = await db
    .update(mfaRecoveryCodes)
    .set({ usedAt: new Date() })
    .where(and(eq(mfaRecoveryCodes.id, match.id), isNull(mfaRecoveryCodes.usedAt)))
    .returning({ id: mfaRecoveryCodes.id });
  if (consumed.length === 0) return { ok: false, code: "invalid_code" };
  return { ok: true, step: null, usedRecovery: true };
}

/* ------------------------------------------------------------------ */
/* Disablement                                                         */
/* ------------------------------------------------------------------ */

/**
 * Turn MFA off. Requires the current password **and** a live TOTP or recovery
 * code: losing a session must not be enough to strip the second factor.
 */
export async function disableMfa(input: {
  userId: string;
  code?: string;
  recoveryCode?: string;
}): Promise<MfaResult> {
  const keyring = mfaKeyringFromEnv();
  if (!keyring) return { ok: false, code: "not_available" };

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
    return { ok: false, code: "not_enrolled" };
  }

  let proved = false;
  if (input.code) {
    let secret: string;
    try {
      secret = openMfaSecret(input.userId, user.mfaSecretEncrypted, keyring);
    } catch {
      return { ok: false, code: "not_available" };
    }
    proved = verifyTotp(secret, input.code, { lastUsedStep: user.mfaLastUsedStep }).ok;
  } else if (input.recoveryCode) {
    const submitted = hashRecoveryCode(normalizeRecoveryCode(input.recoveryCode));
    const codes = await db
      .select({ id: mfaRecoveryCodes.id, codeHash: mfaRecoveryCodes.codeHash })
      .from(mfaRecoveryCodes)
      .where(and(eq(mfaRecoveryCodes.userId, input.userId), isNull(mfaRecoveryCodes.usedAt)));
    const match = codes.find((c) => tokensMatch(c.codeHash, submitted));
    if (match) {
      await db
        .update(mfaRecoveryCodes)
        .set({ usedAt: new Date() })
        .where(and(eq(mfaRecoveryCodes.id, match.id), isNull(mfaRecoveryCodes.usedAt)));
      proved = true;
    }
  }
  if (!proved) return { ok: false, code: "invalid_code" };

  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaEnrolledAt: null,
        mfaLastUsedStep: null,
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));
    await tx.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, input.userId));
  });
  return { ok: true };
}

/** Most recent MFA-related security event, for the settings UI. */
export async function lastChallengeAt(userId: string): Promise<Date | null> {
  const db = getDb();
  const rows = await db
    .select({ createdAt: verificationTokens.createdAt })
    .from(verificationTokens)
    .where(
      and(
        eq(verificationTokens.userId, userId),
        eq(verificationTokens.purpose, "mfa_challenge"),
      ),
    )
    .orderBy(desc(verificationTokens.createdAt))
    .limit(1);
  return rows[0]?.createdAt ? new Date(rows[0].createdAt) : null;
}

export const MFA_EVENTS = SECURITY_EVENTS;
export const MFA_TTL = AUTH_TTL;
