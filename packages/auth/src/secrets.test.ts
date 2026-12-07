import { describe, expect, it } from "vitest";
import {
  SecretSealError,
  maskSecret,
  openSecret,
  sealSecret,
  secretKeyringFromEnv,
} from "./secrets.js";

const KEY = Buffer.alloc(32, 7).toString("base64");

describe("secret sealing", () => {
  const keyring = secretKeyringFromEnv({ SECRETS_KEY: KEY } as NodeJS.ProcessEnv)!;

  it("round-trips a secret for its own scope", () => {
    const sealed = sealSecret("stripe:secret:club-a", "sk_live_abc123", keyring);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("sk_live_abc123");
    expect(openSecret("stripe:secret:club-a", sealed, keyring)).toBe("sk_live_abc123");
  });

  it("refuses to open a secret sealed for another club", () => {
    const sealed = sealSecret("stripe:secret:club-a", "sk_live_abc123", keyring);
    expect(() => openSecret("stripe:secret:club-b", sealed, keyring)).toThrow(SecretSealError);
  });

  it("rejects a tampered ciphertext", () => {
    const sealed = sealSecret("scope", "value", keyring);
    const parts = sealed.split(".");
    parts[4] = Buffer.from("tampered").toString("base64url");
    expect(() => openSecret("scope", parts.join("."), keyring)).toThrow(SecretSealError);
  });

  it("rejects an unknown key version", () => {
    const sealed = sealSecret("scope", "value", keyring);
    const parts = sealed.split(".");
    parts[1] = "99";
    expect(() => openSecret("scope", parts.join("."), keyring)).toThrow(SecretSealError);
  });

  it("falls back to AUTH_SECRET when SECRETS_KEY is absent", () => {
    const fromAuth = secretKeyringFromEnv({ AUTH_SECRET: "dev-secret" } as NodeJS.ProcessEnv);
    expect(fromAuth).not.toBeNull();
    expect(fromAuth!.current.key).toHaveLength(32);
  });

  it("returns null when no key material is configured", () => {
    expect(secretKeyringFromEnv({} as NodeJS.ProcessEnv)).toBeNull();
    expect(secretKeyringFromEnv({ SECRETS_KEY: "too-short" } as NodeJS.ProcessEnv)).toBeNull();
  });

  it("masks a credential to its last four characters", () => {
    expect(maskSecret("sk_live_abcd1234")).toBe("••••1234");
    expect(maskSecret("abc")).toBe("••••");
  });
});
