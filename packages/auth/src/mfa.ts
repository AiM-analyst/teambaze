import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Multi-factor authentication primitives — TOTP (RFC 6238) and recovery codes.
 *
 * No dependencies: TOTP is HMAC-SHA1 + base32, both implemented here and
 * tested against the RFC 6238 reference vectors.
 *
 * Storage discipline:
 * - the TOTP secret is sealed with AES-256-GCM before it reaches the database
 *   (the `users.mfa_secret_encrypted` column is useless without
 *   `MFA_SECRET_KEY`, which lives only in the server environment);
 * - recovery codes are stored as SHA-256 hashes and are single-use;
 * - neither a secret nor a code is ever logged or returned after enrollment.
 */

/* ------------------------------------------------------------------ */
/* Secret encryption (AES-256-GCM, versioned, AAD-bound)               */
/* ------------------------------------------------------------------ */

export type MfaSealErrorCode =
  | "key_unavailable"
  | "malformed"
  | "unknown_key_version"
  | "aad_mismatch"
  | "decrypt_failed";

export class MfaSealError extends Error {
  readonly code: MfaSealErrorCode;
  constructor(code: MfaSealErrorCode) {
    super(`MFA secret ${code}`);
    this.name = "MfaSealError";
    this.code = code;
  }
}

export interface MfaKeyring {
  current: { version: number; key: Buffer };
  previous: Map<number, Buffer>;
}

/**
 * Load the keyring from the environment. Returns null when unconfigured —
 * callers must then refuse enrollment rather than store a plaintext secret.
 */
export function mfaKeyringFromEnv(env: NodeJS.ProcessEnv = process.env): MfaKeyring | null {
  const raw = env.MFA_SECRET_KEY;
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) return null;
  const version = Number.parseInt(env.MFA_SECRET_KEY_VERSION ?? "1", 10);
  const previous = new Map<number, Buffer>();
  const prevRaw = env.MFA_SECRET_KEY_PREVIOUS;
  if (prevRaw) {
    try {
      const parsed = JSON.parse(prevRaw) as Record<string, string>;
      for (const [v, b64] of Object.entries(parsed)) {
        const buf = Buffer.from(b64, "base64");
        if (buf.length === 32) previous.set(Number.parseInt(v, 10), buf);
      }
    } catch {
      // Ignore a malformed rotation map: the current key still works.
    }
  }
  return { current: { version: Number.isFinite(version) ? version : 1, key }, previous };
}

/** AAD binds the ciphertext to one user, so rows cannot be swapped. */
function mfaAad(userId: string): Buffer {
  return Buffer.from(`mfa:${userId}`, "utf8");
}

export function sealMfaSecret(
  userId: string,
  secret: string,
  keyring: MfaKeyring,
): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyring.current.key, iv);
  cipher.setAAD(mfaAad(userId));
  const ct = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    String(keyring.current.version),
    iv.toString("base64url"),
    tag.toString("base64url"),
    ct.toString("base64url"),
  ].join(".");
}

export function openMfaSecret(
  userId: string,
  sealed: string,
  keyring: MfaKeyring,
): string {
  const parts = sealed.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") throw new MfaSealError("malformed");
  const version = Number.parseInt(parts[1], 10);
  const key =
    version === keyring.current.version
      ? keyring.current.key
      : keyring.previous.get(version);
  if (!key) throw new MfaSealError("unknown_key_version");
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    const ct = Buffer.from(parts[4], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(mfaAad(userId));
    decipher.setAuthTag(tag);
    const out = Buffer.concat([decipher.update(ct), decipher.final()]);
    return out.toString("utf8");
  } catch {
    throw new MfaSealError("decrypt_failed");
  }
}

/* ------------------------------------------------------------------ */
/* Base32 (RFC 4648) — the encoding authenticator apps expect          */
/* ------------------------------------------------------------------ */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error("invalid_base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/* ------------------------------------------------------------------ */
/* TOTP (RFC 6238)                                                     */
/* ------------------------------------------------------------------ */

export const TOTP = {
  digits: 6,
  periodSeconds: 30,
  /** Accept the previous and next step to absorb clock drift. */
  window: 1,
  issuer: "TeamBaze",
} as const;

/** 160-bit secret, base32 — what QR codes and manual entry carry. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/** HOTP value for a counter (RFC 4226), zero-padded to `digits`. */
export function hotp(secret: Buffer, counter: number, digits: number = TOTP.digits): string {
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const mac = createHmac("sha1", secret).update(buf).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const code =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);
  return String(code % 10 ** digits).padStart(digits, "0");
}

export function totpStep(nowMs: number, periodSeconds: number = TOTP.periodSeconds): number {
  return Math.floor(nowMs / 1000 / periodSeconds);
}

export function totpCode(
  secretBase32: string,
  nowMs: number,
  opts: { digits?: number; periodSeconds?: number } = {},
): string {
  return hotp(
    base32Decode(secretBase32),
    totpStep(nowMs, opts.periodSeconds ?? TOTP.periodSeconds),
    opts.digits ?? TOTP.digits,
  );
}

export interface TotpVerifyResult {
  ok: boolean;
  /** Counter value accepted — persist it to refuse replays of the same step. */
  step: number | null;
}

/**
 * Verify a submitted code within ±`window` steps.
 * `lastUsedStep` (when supplied) rejects any step already consumed, which is
 * what makes a replayed code useless inside its 30-second validity window.
 */
export function verifyTotp(
  secretBase32: string,
  submitted: string,
  opts: {
    nowMs?: number;
    window?: number;
    lastUsedStep?: number | null;
    periodSeconds?: number;
  } = {},
): TotpVerifyResult {
  const digits = TOTP.digits;
  const code = (submitted ?? "").replace(/\D/g, "");
  if (code.length !== digits) return { ok: false, step: null };
  const now = opts.nowMs ?? Date.now();
  const window = opts.window ?? TOTP.window;
  const period = opts.periodSeconds ?? TOTP.periodSeconds;
  const secret = base32Decode(secretBase32);
  const current = totpStep(now, period);
  for (let offset = -window; offset <= window; offset += 1) {
    const step = current + offset;
    if (step < 0) continue;
    if (opts.lastUsedStep != null && step <= opts.lastUsedStep) continue;
    const expected = hotp(secret, step, digits);
    const a = Buffer.from(expected);
    const b = Buffer.from(code);
    if (a.length === b.length && timingSafeEqual(a, b)) {
      return { ok: true, step };
    }
  }
  return { ok: false, step: null };
}

/** otpauth:// URI for authenticator apps (QR payload and manual entry). */
export function totpUri(email: string, secretBase32: string): string {
  const label = `${TOTP.issuer}:${email}`;
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer: TOTP.issuer,
    algorithm: "SHA1",
    digits: String(TOTP.digits),
    period: String(TOTP.periodSeconds),
  });
  return `otpauth://totp/${encodeURIComponent(label)}?${params.toString()}`;
}

/** Grouped for display: "ABCDEFGHIJKLMNOP" → "ABCD EFGH IJKL MNOP". */
export function formatSecretForDisplay(secretBase32: string): string {
  return (secretBase32.match(/.{1,4}/g) ?? []).join(" ");
}

/* ------------------------------------------------------------------ */
/* Recovery codes                                                      */
/* ------------------------------------------------------------------ */

/** No 0/O/1/I: unambiguous when read from paper. */
const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const RECOVERY_CODE_COUNT = 10;

/** "K7XF-3M9Q" style code from CSPRNG bytes. */
export function generateRecoveryCode(): string {
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    if (i === 3) out += "-";
  }
  return out;
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  const codes = new Set<string>();
  while (codes.size < count) codes.add(generateRecoveryCode());
  return [...codes];
}

/** Canonical form for storage and comparison: uppercase, alphanumerics only. */
export function normalizeRecoveryCode(input: string): string {
  return (input ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** SHA-256 hex — this is what the database stores. */
export function hashRecoveryCode(input: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(input), "utf8").digest("hex");
}
