import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

/**
 * Enrollment state machine, against the real data layer.
 *
 * Proves the invariants that matter more than the happy path:
 * - starting enrollment never enables MFA;
 * - a wrong code leaves enrollment pending;
 * - recovery codes are stored hashed and only handed out once activated;
 * - an enabled account cannot start a second enrollment.
 *
 * Runs only when DATABASE_URL points at the test database; the TOTP maths is
 * covered by packages/auth, so this file drives it rather than re-testing it.
 */
const maybe = process.env.DATABASE_URL ? describe : describe.skip;

maybe("MFA enrollment states", () => {
  let userId = "";
  let secret = "";
  let codes: string[] = [];

  beforeAll(async () => {
    // A throwaway 32-byte key: this process only, never persisted.
    process.env.MFA_SECRET_KEY = randomBytes(32).toString("base64");
    process.env.MFA_SECRET_KEY_VERSION = "1";

    const { getDb, users } = await import("@teambaze/database");
    const db = getDb();
    const email = `mfa-enroll-${Date.now()}@example.test`;
    const [row] = await db
      .insert(users)
      .values({ email, normalizedEmail: email, displayName: "MFA Enroll" })
      .returning({ id: users.id });
    userId = row.id;
  });

  afterAll(async () => {
    if (!userId) return;
    const { getDb, users } = await import("@teambaze/database");
    await getDb().delete(users).where(eq(users.id, userId));
  });

  it("reports availability from the environment", async () => {
    const { mfaAvailable } = await import("./mfa");
    expect(mfaAvailable()).toBe(true);
    const saved = process.env.MFA_SECRET_KEY;
    delete process.env.MFA_SECRET_KEY;
    expect(mfaAvailable()).toBe(false);
    process.env.MFA_SECRET_KEY = saved;
    expect(mfaAvailable()).toBe(true);
  });

  it("starts enrollment without enabling MFA and seals the secret", async () => {
    const { beginEnrollment } = await import("./mfa");
    const { getDb, users } = await import("@teambaze/database");

    const result = await beginEnrollment(userId, "mfa-enroll@example.test");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.uri.startsWith("otpauth://totp/")).toBe(true);
    secret = result.secret;

    const [row] = await getDb().select().from(users).where(eq(users.id, userId));
    expect(row.mfaEnabled).toBe(false);
    expect(row.mfaEnrolledAt).toBeNull();
    expect(row.mfaSecretEncrypted?.startsWith("v1.")).toBe(true);
    expect(row.mfaSecretEncrypted).not.toContain(secret);
  });

  it("rejects a wrong activation code and stays pending", async () => {
    const { confirmEnrollment } = await import("./mfa");
    const { getDb, users } = await import("@teambaze/database");

    const result = await confirmEnrollment(userId, "000000");
    expect(result).toEqual({ ok: false, code: "invalid_code" });

    const [row] = await getDb().select().from(users).where(eq(users.id, userId));
    expect(row.mfaEnabled).toBe(false);
  });

  it("rejects activation when no enrollment was started", async () => {
    const { confirmEnrollment } = await import("./mfa");
    const { getDb, users } = await import("@teambaze/database");
    const email = `mfa-bare-${Date.now()}@example.test`;
    const [bare] = await getDb()
      .insert(users)
      .values({ email, normalizedEmail: email, displayName: "No enrollment" })
      .returning({ id: users.id });

    const result = await confirmEnrollment(bare.id, "123456");
    expect(result).toEqual({ ok: false, code: "not_enrolled" });

    await getDb().delete(users).where(eq(users.id, bare.id));
  });

  it("activates with a valid code and hands out hashed recovery codes", async () => {
    const { confirmEnrollment } = await import("./mfa");
    const { getDb, mfaRecoveryCodes, users } = await import("@teambaze/database");
    const { totpCode } = await import("@teambaze/auth");

    const result = await confirmEnrollment(userId, totpCode(secret, Date.now()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    codes = result.recoveryCodes;
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);

    const [row] = await getDb().select().from(users).where(eq(users.id, userId));
    expect(row.mfaEnabled).toBe(true);
    expect(row.mfaEnrolledAt).toBeInstanceOf(Date);

    const stored = await getDb()
      .select({ codeHash: mfaRecoveryCodes.codeHash })
      .from(mfaRecoveryCodes)
      .where(eq(mfaRecoveryCodes.userId, userId));
    expect(stored).toHaveLength(10);
    // Plaintext never lands in the database.
    for (const s of stored) {
      expect(codes).not.toContain(s.codeHash);
      expect(s.codeHash).toHaveLength(64);
    }
  });

  it("refuses a second enrollment while MFA is on", async () => {
    const { beginEnrollment } = await import("./mfa");
    const result = await beginEnrollment(userId, "mfa-enroll@example.test");
    expect(result).toEqual({ ok: false, code: "already_enabled" });
  });

  it("rejects a replayed activation step", async () => {
    const { confirmEnrollment } = await import("./mfa");
    const { totpCode } = await import("@teambaze/auth");
    // Already enabled: the route-level guard is `already_enabled`, and the
    // replay guard itself is proven in packages/auth.
    const again = await confirmEnrollment(userId, totpCode(secret, Date.now()));
    expect(again).toEqual({ ok: false, code: "already_enabled" });
  });
});
