import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, isNull } from "drizzle-orm";
import { createUser, isDbAvailable, testDb, truncateAll } from "./helpers.js";

const maybe = isDbAvailable() ? describe : describe.skip;

/**
 * Contract tests for the Phase 1 additions (migration 0001):
 * MFA recovery codes and the Google identity link.
 *
 * The TOTP/sealing maths is unit-tested in packages/auth; this file proves the
 * storage guarantees: single-use codes, one identity per provider account,
 * and the MFA columns persisting as designed.
 */
maybe("auth phase 1 schema", () => {
  const { db, client, schema } = testDb();

  beforeAll(async () => {
    await truncateAll(client);
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("stores recovery codes as single-use hashes", async () => {
    const userId = await createUser(db, "mfa-codes@example.com");
    const codeHash = randomUUID().replace(/-/g, "");

    await db.insert(schema.mfaRecoveryCodes).values({ userId, codeHash });

    const [row] = await db
      .select()
      .from(schema.mfaRecoveryCodes)
      .where(eq(schema.mfaRecoveryCodes.userId, userId));
    expect(row.codeHash).toBe(codeHash);
    expect(row.usedAt).toBeNull();

    // First consumption wins…
    const first = await db
      .update(schema.mfaRecoveryCodes)
      .set({ usedAt: new Date() })
      .where(
        and(eq(schema.mfaRecoveryCodes.id, row.id), isNull(schema.mfaRecoveryCodes.usedAt)),
      )
      .returning({ id: schema.mfaRecoveryCodes.id });
    expect(first).toHaveLength(1);

    // …and a replay matches no row.
    const second = await db
      .update(schema.mfaRecoveryCodes)
      .set({ usedAt: new Date() })
      .where(
        and(eq(schema.mfaRecoveryCodes.id, row.id), isNull(schema.mfaRecoveryCodes.usedAt)),
      )
      .returning({ id: schema.mfaRecoveryCodes.id });
    expect(second).toHaveLength(0);
  });

  it("rejects a duplicate recovery-code hash globally", async () => {
    const a = await createUser(db, "mfa-a@example.com");
    const b = await createUser(db, "mfa-b@example.com");
    const codeHash = `dup-${randomUUID()}`;
    await db.insert(schema.mfaRecoveryCodes).values({ userId: a, codeHash });
    await expect(
      db.insert(schema.mfaRecoveryCodes).values({ userId: b, codeHash }),
    ).rejects.toThrow();
  });

  it("deletes recovery codes with the user", async () => {
    const userId = await createUser(db, "mfa-cascade@example.com");
    await db
      .insert(schema.mfaRecoveryCodes)
      .values({ userId, codeHash: `cascade-${randomUUID()}` });
    await db.delete(schema.users).where(eq(schema.users.id, userId));
    const rows = await db
      .select()
      .from(schema.mfaRecoveryCodes)
      .where(eq(schema.mfaRecoveryCodes.userId, userId));
    expect(rows).toHaveLength(0);
  });

  it("persists MFA state columns", async () => {
    const userId = await createUser(db, "mfa-state@example.com");
    const enrolledAt = new Date();
    await db
      .update(schema.users)
      .set({
        mfaEnabled: true,
        mfaSecretEncrypted: "v1.1.aa.bb.cc",
        mfaEnrolledAt: enrolledAt,
        mfaLastUsedStep: 58_000_001,
      })
      .where(eq(schema.users.id, userId));

    const [row] = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, userId));
    expect(row.mfaEnabled).toBe(true);
    expect(row.mfaSecretEncrypted).toBe("v1.1.aa.bb.cc");
    expect(row.mfaEnrolledAt?.getTime()).toBe(enrolledAt.getTime());
    expect(row.mfaLastUsedStep).toBe(58_000_001);
  });

  it("allows exactly one link per provider account", async () => {
    const first = await createUser(db, "oauth-first@example.com");
    const second = await createUser(db, "oauth-second@example.com");
    const subject = `google-${randomUUID()}`;

    await db.insert(schema.externalIdentities).values({
      userId: first,
      provider: "google",
      providerSubject: subject,
      providerEmail: "oauth-first@example.com",
    });

    await expect(
      db.insert(schema.externalIdentities).values({
        userId: second,
        provider: "google",
        providerSubject: subject,
        providerEmail: "oauth-second@example.com",
      }),
    ).rejects.toThrow();

    // The same subject under a different provider is a different identity.
    await db.insert(schema.externalIdentities).values({
      userId: second,
      provider: "other",
      providerSubject: subject,
    });

    const links = await db
      .select()
      .from(schema.externalIdentities)
      .where(eq(schema.externalIdentities.providerSubject, subject));
    expect(links).toHaveLength(2);
  });

  it("cascades identity links when a user is deleted", async () => {
    const userId = await createUser(db, "oauth-cascade@example.com");
    await db.insert(schema.externalIdentities).values({
      userId,
      provider: "google",
      providerSubject: `cascade-${randomUUID()}`,
    });
    await db.delete(schema.users).where(eq(schema.users.id, userId));
    const rows = await db
      .select()
      .from(schema.externalIdentities)
      .where(eq(schema.externalIdentities.userId, userId));
    expect(rows).toHaveLength(0);
  });
});
