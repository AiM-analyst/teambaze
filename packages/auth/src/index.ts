/**
 * @teambaze/auth — built-in credential authentication core.
 *
 * Pure functions only (Node crypto, no DB, no framework). Route handlers in
 * apps/web compose these with @teambaze/database queries. Zero dependencies.
 *
 * Provider decision (see docs/AUTHENTICATION-DESIGN-AUDIT.md §6): the
 * existing schema (users / sessions / verificationTokens / passwordResets /
 * loginSecurityEvents) was designed for exactly this flow, so no external
 * auth provider is introduced. Google OAuth stays "awaiting configuration".
 */

import {
  createHash,
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";

/* ------------------------------------------------------------------ */
/* Email handling                                                      */
/* ------------------------------------------------------------------ */

/** Lowercase + trim. Uniqueness is enforced on this form (normalizedEmail). */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/** "alex.director@apexacademy.org" -> "a•••@apexacademy.org" for safe UI display. */
export function maskEmail(email: string): string {
  const at = email.indexOf("@");
  if (at <= 1) return "•••";
  return `${email[0]}•••${email.slice(at)}`;
}

/* ------------------------------------------------------------------ */
/* Password policy (unified signup + reset, Stitch State 03)           */
/* ------------------------------------------------------------------ */

export const PASSWORD_POLICY = {
  minLength: 8,
  requireLowercase: true,
  requireUppercase: true,
  requireNumber: true,
  requireSymbol: true,
} as const;

export type PasswordStrength = "weak" | "fair" | "strong";

export interface PasswordCheck {
  valid: boolean;
  failures: string[];
  satisfied: {
    length: boolean;
    casing: boolean;
    number: boolean;
    symbol: boolean;
  };
  strength: PasswordStrength;
}

const SYMBOL_RE = /[^A-Za-z0-9]/;

export function validatePassword(password: string): PasswordCheck {
  const satisfied = {
    length: password.length >= PASSWORD_POLICY.minLength,
    casing:
      /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /[0-9]/.test(password),
    symbol: SYMBOL_RE.test(password),
  };
  const failures: string[] = [];
  if (!satisfied.length)
    failures.push(`At least ${PASSWORD_POLICY.minLength} characters`);
  if (!satisfied.casing)
    failures.push("Uppercase and lowercase letters");
  if (!satisfied.number) failures.push("At least one number");
  if (!satisfied.symbol) failures.push("At least one symbol");

  const met = Object.values(satisfied).filter(Boolean).length;
  const strength: PasswordStrength =
    met <= 1 || password.length < PASSWORD_POLICY.minLength
      ? "weak"
      : met === 4 && password.length >= 12
        ? "strong"
        : "fair";
  return { valid: failures.length === 0, failures, satisfied, strength };
}

/* ------------------------------------------------------------------ */
/* Password hashing (scrypt — server-side, never client AES)           */
/* ------------------------------------------------------------------ */

const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, keyLen: 64 } as const;

/** `scrypt$N$r$p$saltHex$hashHex`. Salt is random per password. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, SCRYPT_OPTS.keyLen, {
    N: SCRYPT_OPTS.N,
    r: SCRYPT_OPTS.r,
    p: SCRYPT_OPTS.p,
  });
  return `scrypt$${SCRYPT_OPTS.N}$${SCRYPT_OPTS.r}$${SCRYPT_OPTS.p}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

/** Timing-safe verification. Returns false (never throws) on bad input. */
export function verifyPassword(password: string, stored: string): boolean {
  try {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const [, n, r, p, saltHex, hashHex] = parts;
    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    if (salt.length !== 16 || expected.length !== SCRYPT_OPTS.keyLen)
      return false;
    const actual = scryptSync(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Tokens (verification OTP, magic links, password reset, sessions)    */
/* ------------------------------------------------------------------ */

/** Long opaque token (links, session cookies). Never stored raw. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}

/** 6-digit numeric OTP as string (may have leading zeros). */
export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** SHA-256 hex — what we persist; raw values only travel by email/cookie. */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/** Timing-safe comparison of two hex digests. */
export function tokensMatch(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, "hex");
    const b = Buffer.from(bHex, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Lifetimes / cooldowns (server-enforced; client timers are cosmetic) */
/* ------------------------------------------------------------------ */

export const AUTH_TTL = {
  /** "Remember me" session cookie. */
  rememberMeMs: 30 * 24 * 60 * 60 * 1000,
  /** Default session cookie (browser session + 24h cap). */
  sessionMs: 24 * 60 * 60 * 1000,
  /** Email-verification OTP + link validity. */
  verificationMs: 15 * 60 * 1000,
  /** Password-reset link validity. */
  passwordResetMs: 60 * 60 * 1000,
  /** Minimum gap between verification resends. */
  resendCooldownMs: 60 * 1000,
  /** Failed-login lockout after maxAttempts. */
  lockoutMs: 15 * 60 * 1000,
  /** Failed attempts counted inside this window. */
  loginWindowMs: 15 * 60 * 1000,
  maxLoginAttempts: 5,
} as const;

/** Cookie name, overridable per dev server instance so parallel ports on
 * localhost keep separate session cookies (cookies ignore ports). */
export const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME ?? "tb_session";

/**
 * Pure lockout evaluation over a list of recent failure timestamps.
 * Returns remaining attempts (>0) or locked-until (Date) when exhausted.
 */
export function evaluateLockout(
  failures: Date[],
  now: Date = new Date(),
  maxAttempts: number = AUTH_TTL.maxLoginAttempts,
  windowMs: number = AUTH_TTL.loginWindowMs,
  lockoutMs: number = AUTH_TTL.lockoutMs,
): { lockedUntil: Date | null; attemptsRemaining: number } {
  const cutoff = now.getTime() - windowMs;
  const recent = failures.filter((d) => d.getTime() >= cutoff);
  if (recent.length < maxAttempts)
    return { lockedUntil: null, attemptsRemaining: maxAttempts - recent.length };
  const latest = Math.max(...recent.map((d) => d.getTime()));
  return {
    lockedUntil: new Date(latest + lockoutMs),
    attemptsRemaining: 0,
  };
}

/** Seconds until a resend is allowed again (0 = allowed now). */
export function resendRetryAfter(
  lastSentAt: Date | null,
  now: Date = new Date(),
  cooldownMs: number = AUTH_TTL.resendCooldownMs,
): number {
  if (!lastSentAt) return 0;
  const wait = Math.ceil(
    (lastSentAt.getTime() + cooldownMs - now.getTime()) / 1000,
  );
  return Math.max(0, wait);
}

/* ------------------------------------------------------------------ */
/* Session cookie options                                              */
/* ------------------------------------------------------------------ */

export interface CookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: "lax";
  path: "/";
  maxAge: number;
}

/** remember=true -> 30-day persistent cookie, else 24h cap. */
export function sessionCookieOptions(
  remember: boolean,
  isProduction: boolean,
): CookieOptions {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(
      (remember ? AUTH_TTL.rememberMeMs : AUTH_TTL.sessionMs) / 1000,
    ),
  };
}

/* ------------------------------------------------------------------ */
/* Audit / security event names (written to login_security_events +    */
/* audit_logs by route handlers — never by the client)                 */
/* ------------------------------------------------------------------ */

export const SECURITY_EVENTS = {
  registrationInitiated: "registration_initiated",
  accountCreated: "account_created",
  emailVerified: "email_verified",
  loginSuccess: "login_success",
  loginFailed: "login_failed",
  passwordResetRequested: "password_reset_requested",
  passwordChanged: "password_changed",
  sessionRevoked: "session_revoked",
  accountSuspended: "account_suspended",
  // OTP / MFA throttling + outcomes
  otpFailed: "otp_failed",
  otpLocked: "otp_locked",
  oauthAccountLinked: "oauth_account_linked",
  oauthSignIn: "oauth_signin",
  oauthSignUp: "oauth_signup",
  oauthRejected: "oauth_rejected",
  mfaEnrolled: "mfa_enrolled",
  mfaDisabled: "mfa_disabled",
  mfaChallengePassed: "mfa_challenge_passed",
  mfaChallengeFailed: "mfa_challenge_failed",
  mfaRecoveryUsed: "mfa_recovery_used",
} as const;

export type SecurityEvent =
  (typeof SECURITY_EVENTS)[keyof typeof SECURITY_EVENTS];

/* ------------------------------------------------------------------ */
/* Re-exports: OAuth protocol helpers (pure) and MFA primitives        */
/* ------------------------------------------------------------------ */

export * from "./oauth.js";
export * from "./mfa.js";
export * from "./secrets.js";
