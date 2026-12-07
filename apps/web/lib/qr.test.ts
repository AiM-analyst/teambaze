import { afterEach, describe, expect, it, vi } from "vitest";
import { enrollmentQr } from "./qr";

const URI =
  "otpauth://totp/TeamBaze%3Asam%40example.com?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=TeamBaze&algorithm=SHA1&digits=6&period=30";

describe("enrollmentQr", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("qrcode");
  });

  it("renders a PNG data URL", async () => {
    const result = await enrollmentQr(URI);
    expect(result.error).toBeNull();
    expect(result.dataUrl?.startsWith("data:image/png;base64,")).toBe(true);
    expect(result.dataUrl!.length).toBeGreaterThan(500);
  });

  it("never embeds the otpauth URI or secret in the returned string", async () => {
    const result = await enrollmentQr(URI);
    expect(result.dataUrl).not.toContain("otpauth");
    expect(result.dataUrl).not.toContain("GEZDGNBVGY3TQOJQ");
  });

  it("produces different images for different secrets", async () => {
    const a = await enrollmentQr(URI);
    const b = await enrollmentQr(URI.replace("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "MZXW6YTBOI======".replace(/=/g, "")));
    expect(a.dataUrl).not.toBe(b.dataUrl);
  });

  it("refuses non-otpauth payloads instead of encoding them", async () => {
    for (const bad of ["https://example.com", "otpauth://hotp/x", "", "otpauth://totp/"]) {
      const result = await enrollmentQr(bad);
      if (bad === "otpauth://totp/") {
        // Prefix is valid; an empty label is still encodable — it must not throw.
        expect(result.dataUrl === null || result.dataUrl.startsWith("data:image/png")).toBe(true);
      } else {
        expect(result).toEqual({ dataUrl: null, error: "invalid_uri" });
      }
    }
  });

  it("rejects a non-string payload", async () => {
    // @ts-expect-error deliberately wrong type
    await expect(enrollmentQr(undefined)).resolves.toEqual({ dataUrl: null, error: "invalid_uri" });
    // @ts-expect-error deliberately wrong type
    await expect(enrollmentQr(null)).resolves.toEqual({ dataUrl: null, error: "invalid_uri" });
  });

  it("handles an unusually long label without throwing", async () => {
    const longLabel = `otpauth://totp/${"a".repeat(300)}?secret=${"A".repeat(32)}&issuer=TeamBaze`;
    const result = await enrollmentQr(longLabel);
    expect(result.error).toBeNull();
    expect(result.dataUrl).toMatch(/^data:image\/png;base64,/);
  });

  it("returns a null QR (not a throw) when the encoder fails", async () => {
    vi.resetModules();
    vi.doMock("qrcode", () => ({
      default: {
        toDataURL: async () => {
          throw new Error("encoder exploded");
        },
      },
    }));
    const { enrollmentQr: failing } = await import("./qr");
    await expect(failing(URI)).resolves.toEqual({ dataUrl: null, error: "qr_failed" });
  });

  it("refuses a data URL that is not a PNG or leaks the payload", async () => {
    vi.resetModules();
    vi.doMock("qrcode", () => ({
      default: { toDataURL: async (uri: string) => `data:text/plain,${uri}` },
    }));
    const { enrollmentQr: leaking } = await import("./qr");
    await expect(leaking(URI)).resolves.toEqual({ dataUrl: null, error: "qr_failed" });
  });
});
