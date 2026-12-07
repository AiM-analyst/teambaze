import { describe, expect, it } from "vitest";
import {
  MfaSealError,
  RECOVERY_CODE_COUNT,
  base32Decode,
  base32Encode,
  formatSecretForDisplay,
  generateRecoveryCode,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  hotp,
  mfaKeyringFromEnv,
  normalizeRecoveryCode,
  openMfaSecret,
  sealMfaSecret,
  totpCode,
  totpStep,
  totpUri,
  verifyTotp,
  type MfaKeyring,
} from "./mfa.js";

// RFC 6238 Appendix B uses this ASCII secret; base32 of it is the classic
// authenticator test key.
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890", "ascii"));

function keyring(overrides: Partial<MfaKeyring> = {}): MfaKeyring {
  return {
    current: { version: 1, key: Buffer.alloc(32, 7) },
    previous: new Map(),
    ...overrides,
  };
}

describe("base32", () => {
  it("round-trips arbitrary bytes", () => {
    const buf = Buffer.from([0, 1, 2, 250, 251, 255, 128, 64]);
    expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true);
  });

  it("produces the RFC 6238 test secret", () => {
    expect(RFC_SECRET).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });

  it("rejects invalid characters", () => {
    expect(() => base32Decode("NOPE!")).toThrow();
  });
});

describe("TOTP (RFC 6238 vectors, SHA-1, 6 digits)", () => {
  // RFC 6238 Appendix B, truncated to 6 digits.
  const vectors: Array<[number, string]> = [
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ];

  it.each(vectors)("matches the RFC at %i", (seconds, expected) => {
    expect(totpCode(RFC_SECRET, seconds * 1000)).toBe(expected);
  });

  it("uses a 30 second step", () => {
    expect(totpStep(30_000)).toBe(1);
    expect(totpStep(59_999)).toBe(1);
    expect(totpStep(60_000)).toBe(2);
  });

  it("verifies the current code", () => {
    const now = 1_700_000_000_000;
    const code = totpCode(RFC_SECRET, now);
    expect(verifyTotp(RFC_SECRET, code, { nowMs: now })).toEqual({
      ok: true,
      step: totpStep(now),
    });
  });

  it("accepts one step of drift either side, and nothing further", () => {
    const now = 1_700_000_000_000;
    const period = 30;
    const prev = hotp(base32Decode(RFC_SECRET), totpStep(now) - 1);
    const next = hotp(base32Decode(RFC_SECRET), totpStep(now) + 1);
    const twoBack = hotp(base32Decode(RFC_SECRET), totpStep(now) - 2);
    expect(verifyTotp(RFC_SECRET, prev, { nowMs: now }).ok).toBe(true);
    expect(verifyTotp(RFC_SECRET, next, { nowMs: now }).ok).toBe(true);
    expect(verifyTotp(RFC_SECRET, twoBack, { nowMs: now }).ok).toBe(false);
    expect(verifyTotp(RFC_SECRET, prev, { nowMs: now, window: 0 }).ok).toBe(false);
    void period;
  });

  it("rejects a replayed step", () => {
    const now = 1_700_000_000_000;
    const step = totpStep(now);
    const code = hotp(base32Decode(RFC_SECRET), step);
    expect(verifyTotp(RFC_SECRET, code, { nowMs: now, lastUsedStep: step }).ok).toBe(false);
    expect(verifyTotp(RFC_SECRET, code, { nowMs: now, lastUsedStep: step - 1 }).ok).toBe(true);
  });

  it("rejects malformed codes", () => {
    expect(verifyTotp(RFC_SECRET, "12345").ok).toBe(false);
    expect(verifyTotp(RFC_SECRET, "1234567").ok).toBe(false);
    expect(verifyTotp(RFC_SECRET, "").ok).toBe(false);
  });

  it("generates distinct 160-bit secrets", () => {
    const a = generateTotpSecret();
    const b = generateTotpSecret();
    expect(a).not.toBe(b);
    expect(base32Decode(a).length).toBe(20);
  });
});

describe("otpauth URI", () => {
  it("carries issuer, secret and parameters", () => {
    const uri = totpUri("sam@example.com", RFC_SECRET);
    expect(uri.startsWith("otpauth://totp/")).toBe(true);
    const url = new URL(uri.replace("otpauth://", "https://"));
    expect(url.searchParams.get("secret")).toBe(RFC_SECRET);
    expect(url.searchParams.get("issuer")).toBe("TeamBaze");
    expect(url.searchParams.get("digits")).toBe("6");
    expect(url.searchParams.get("period")).toBe("30");
    expect(uri).toContain("sam%40example.com");
  });

  it("formats the secret in groups of four for manual entry", () => {
    expect(formatSecretForDisplay("ABCDEFGH")).toBe("ABCD EFGH");
  });
});

describe("secret sealing", () => {
  const userId = "11111111-1111-4111-8111-111111111111";

  it("round-trips a secret", () => {
    const sealed = sealMfaSecret(userId, RFC_SECRET, keyring());
    expect(sealed.startsWith("v1.1.")).toBe(true);
    expect(sealed).not.toContain(RFC_SECRET);
    expect(openMfaSecret(userId, sealed, keyring())).toBe(RFC_SECRET);
  });

  it("refuses a ciphertext moved to another user (AAD mismatch)", () => {
    const sealed = sealMfaSecret(userId, RFC_SECRET, keyring());
    expect(() =>
      openMfaSecret("22222222-2222-4222-8222-222222222222", sealed, keyring()),
    ).toThrow(MfaSealError);
  });

  it("refuses tampered ciphertext", () => {
    const sealed = sealMfaSecret(userId, RFC_SECRET, keyring());
    const parts = sealed.split(".");
    const ct = Buffer.from(parts[4], "base64url");
    ct[0] ^= 0xff;
    parts[4] = ct.toString("base64url");
    expect(() => openMfaSecret(userId, parts.join("."), keyring())).toThrow(MfaSealError);
  });

  it("refuses an unknown key version", () => {
    const sealed = sealMfaSecret(userId, RFC_SECRET, keyring());
    const other = keyring({ current: { version: 9, key: Buffer.alloc(32, 9) } });
    expect(() => openMfaSecret(userId, sealed, other)).toThrow(MfaSealError);
  });

  it("opens with a previous key during rotation", () => {
    const oldKey = Buffer.alloc(32, 3);
    const sealed = sealMfaSecret(userId, RFC_SECRET, {
      current: { version: 1, key: oldKey },
      previous: new Map(),
    });
    const rotated = keyring({
      current: { version: 2, key: Buffer.alloc(32, 4) },
      previous: new Map([[1, oldKey]]),
    });
    expect(openMfaSecret(userId, sealed, rotated)).toBe(RFC_SECRET);
  });

  it("produces a different ciphertext each time (fresh IV)", () => {
    const a = sealMfaSecret(userId, RFC_SECRET, keyring());
    const b = sealMfaSecret(userId, RFC_SECRET, keyring());
    expect(a).not.toBe(b);
  });

  it("returns no keyring when the env key is missing or the wrong size", () => {
    expect(mfaKeyringFromEnv({})).toBeNull();
    expect(mfaKeyringFromEnv({ MFA_SECRET_KEY: Buffer.alloc(16).toString("base64") })).toBeNull();
    const ok = mfaKeyringFromEnv({
      MFA_SECRET_KEY: Buffer.alloc(32).toString("base64"),
      MFA_SECRET_KEY_VERSION: "3",
    });
    expect(ok?.current.version).toBe(3);
  });
});

describe("recovery codes", () => {
  it("generates the configured number of unique codes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(RECOVERY_CODE_COUNT);
    expect(new Set(codes).size).toBe(RECOVERY_CODE_COUNT);
  });

  it("uses an unambiguous format", () => {
    for (let i = 0; i < 50; i += 1) {
      const code = generateRecoveryCode();
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(code).not.toMatch(/[01OI]/);
    }
  });

  it("normalises case, spaces and dashes before hashing", () => {
    const raw = "K7XF-3M9Q";
    expect(normalizeRecoveryCode(" k7xf 3m9q ")).toBe("K7XF3M9Q");
    expect(hashRecoveryCode("k7xf3m9q")).toBe(hashRecoveryCode(raw));
    expect(hashRecoveryCode(raw)).toHaveLength(64);
  });
});
