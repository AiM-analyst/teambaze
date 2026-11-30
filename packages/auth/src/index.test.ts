import { describe, expect, it } from "vitest";
import {
  evaluateLockout,
  generateOtp,
  generateToken,
  hashPassword,
  isValidEmail,
  maskEmail,
  normalizeEmail,
  resendRetryAfter,
  sessionCookieOptions,
  sha256Hex,
  tokensMatch,
  validatePassword,
  verifyPassword,
} from "./index.js";

describe("email helpers", () => {
  it("normalizes case + whitespace", () => {
    expect(normalizeEmail("  Alex@Club.ORG ")).toBe("alex@club.org");
  });
  it("validates format", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("a@b")).toBe(false);
  });
  it("masks without leaking", () => {
    const m = maskEmail("alex.director@apexacademy.org");
    expect(m).not.toContain("alex.director");
    expect(m.endsWith("@apexacademy.org")).toBe(true);
  });
});

describe("password policy", () => {
  it("rejects weak passwords with all failures listed", () => {
    const r = validatePassword("short");
    expect(r.valid).toBe(false);
    expect(r.failures.length).toBeGreaterThanOrEqual(3);
    expect(r.strength).toBe("weak");
  });
  it("accepts a compliant password", () => {
    const r = validatePassword("ApexStriker2024!");
    expect(r).toMatchObject({ valid: true, strength: "strong" });
  });
  it("requires every category", () => {
    expect(validatePassword("alllowercase1!").valid).toBe(false); // no uppercase
    expect(validatePassword("ALLUPPERCASE1!").valid).toBe(false); // no lowercase
    expect(validatePassword("NoNumbersHere!").valid).toBe(false); // no number
    expect(validatePassword("NoSymbol123A").valid).toBe(false); // no symbol
  });
});

describe("password hashing", () => {
  it("verifies correct password, rejects wrong one", () => {
    const h = hashPassword("ApexStriker2024!");
    expect(verifyPassword("ApexStriker2024!", h)).toBe(true);
    expect(verifyPassword("wrong-password1!", h)).toBe(false);
  });
  it("salts uniquely", () => {
    expect(hashPassword("same1!Aa")).not.toBe(hashPassword("same1!Aa"));
  });
  it("rejects malformed hashes without throwing", () => {
    expect(verifyPassword("x", "garbage")).toBe(false);
    expect(verifyPassword("x", "")).toBe(false);
  });
});

describe("tokens", () => {
  it("generates unique opaque tokens", () => {
    expect(generateToken()).not.toBe(generateToken());
    expect(generateToken()).toMatch(/^[0-9a-f]{64}$/);
  });
  it("generates 6-digit OTPs", () => {
    for (let i = 0; i < 20; i++) expect(generateOtp()).toMatch(/^\d{6}$/);
  });
  it("hashes + compares timing-safe", () => {
    const raw = generateToken(16);
    const h = sha256Hex(raw);
    expect(tokensMatch(h, sha256Hex(raw))).toBe(true);
    expect(tokensMatch(h, sha256Hex("other"))).toBe(false);
  });
});

describe("lockout", () => {
  it("allows attempts below threshold", () => {
    const now = new Date();
    const fails = [1, 2, 3].map((m) => new Date(now.getTime() - m * 60_000));
    const r = evaluateLockout(fails, now);
    expect(r.lockedUntil).toBeNull();
    expect(r.attemptsRemaining).toBe(2);
  });
  it("locks out at 5 failures inside 15 minutes", () => {
    const now = new Date();
    const fails = [1, 2, 3, 4, 5].map((m) => new Date(now.getTime() - m * 60_000));
    const r = evaluateLockout(fails, now);
    expect(r.lockedUntil).not.toBeNull();
    expect(r.attemptsRemaining).toBe(0);
  });
  it("ignores stale failures outside the window", () => {
    const now = new Date();
    const fails = [30, 31, 32, 33, 34].map(
      (m) => new Date(now.getTime() - m * 60_000),
    );
    expect(evaluateLockout(fails, now).lockedUntil).toBeNull();
  });
});

describe("resend cooldown", () => {
  it("returns 0 when never sent", () => {
    expect(resendRetryAfter(null)).toBe(0);
  });
  it("enforces cooldown then releases", () => {
    const now = new Date();
    const just = new Date(now.getTime() - 10_000);
    expect(resendRetryAfter(just, now)).toBeGreaterThan(0);
    const old = new Date(now.getTime() - 120_000);
    expect(resendRetryAfter(old, now)).toBe(0);
  });
});

describe("session cookie", () => {
  it("is httpOnly + lax, 30d on remember", () => {
    const c = sessionCookieOptions(true, true);
    expect(c).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      maxAge: 30 * 24 * 3600,
    });
    expect(sessionCookieOptions(false, false).secure).toBe(false);
  });
});
