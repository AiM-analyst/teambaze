import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Generic secret sealing for third-party credentials (Stripe keys, webhook
 * signing secrets, …).
 *
 * Same discipline as MFA secrets: AES-256-GCM, versioned keyring, AAD binds
 * the ciphertext to its owner so a sealed value cannot be moved between
 * clubs. A plaintext credential is never written to the database — when no
 * key material is available the caller must refuse the write.
 *
 * Key material, in order of preference:
 * 1. `SECRETS_KEY` — base64, exactly 32 bytes (recommended for production).
 * 2. `AUTH_SECRET` — hashed to 32 bytes. Keeps local development working
 * without extra configuration; production should set SECRETS_KEY.
 */

export type SecretSealErrorCode =
  | "key_unavailable"
  | "malformed"
  | "unknown_key_version"
  | "decrypt_failed";

export class SecretSealError extends Error {
  readonly code: SecretSealErrorCode;
  constructor(code: SecretSealErrorCode) {
    super(`Secret ${code}`);
    this.name = "SecretSealError";
    this.code = code;
  }
}

export interface SecretKeyring {
  current: { version: number; key: Buffer };
  previous: Map<number, Buffer>;
}

export function secretKeyringFromEnv(env: NodeJS.ProcessEnv = process.env): SecretKeyring | null {
  let key: Buffer | null = null;
  const raw = env.SECRETS_KEY;
  if (raw) {
    const buf = Buffer.from(raw, "base64");
    if (buf.length === 32) key = buf;
  }
  if (!key && env.AUTH_SECRET) {
    key = createHash("sha256").update(env.AUTH_SECRET, "utf8").digest();
  }
  if (!key) return null;

  const version = Number.parseInt(env.SECRETS_KEY_VERSION ?? "1", 10);
  const previous = new Map<number, Buffer>();
  const prevRaw = env.SECRETS_KEY_PREVIOUS;
  if (prevRaw) {
    try {
      const parsed = JSON.parse(prevRaw) as Record<string, string>;
      for (const [v, b64] of Object.entries(parsed)) {
        const buf = Buffer.from(b64, "base64");
        if (buf.length === 32) previous.set(Number.parseInt(v, 10), buf);
      }
    } catch {
      // A malformed rotation map must not break the current key.
    }
  }
  return { current: { version: Number.isFinite(version) ? version : 1, key }, previous };
}

function aad(scope: string): Buffer {
  return Buffer.from(`secret:${scope}`, "utf8");
}

/** Seal a secret for one owner scope, e.g. `stripe:secret:<clubId>`. */
export function sealSecret(scope: string, plaintext: string, keyring: SecretKeyring): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyring.current.key, iv);
  cipher.setAAD(aad(scope));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    String(keyring.current.version),
    iv.toString("base64url"),
    tag.toString("base64url"),
    ct.toString("base64url"),
  ].join(".");
}

export function openSecret(scope: string, sealed: string, keyring: SecretKeyring): string {
  const parts = sealed.split(".");
  if (parts.length !== 5 || parts[0] !== "v1") throw new SecretSealError("malformed");
  const version = Number.parseInt(parts[1], 10);
  const key =
    version === keyring.current.version ? keyring.current.key : keyring.previous.get(version);
  if (!key) throw new SecretSealError("unknown_key_version");
  try {
    const iv = Buffer.from(parts[2], "base64url");
    const tag = Buffer.from(parts[3], "base64url");
    const ct = Buffer.from(parts[4], "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(aad(scope));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  } catch {
    throw new SecretSealError("decrypt_failed");
  }
}

/** Show only the last four characters of a credential, never the whole value. */
export function maskSecret(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 4) return "••••";
  return `••••${trimmed.slice(-4)}`;
}
