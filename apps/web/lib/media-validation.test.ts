import { describe, expect, it } from "vitest";
import { brandingObjectKey, validateImage } from "./media-validation";

describe("branding image validation", () => {
  it("accepts a real PNG signature", () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    expect(validateImage({ type: "image/png", size: bytes.length, bytes })).toMatchObject({ ok: true, extension: "png" });
  });
  it("rejects unsupported MIME types and spoofed signatures", () => {
    expect(validateImage({ type: "text/html", size: 1, bytes: new Uint8Array([1]) })).toMatchObject({ ok: false });
    expect(validateImage({ type: "image/png", size: 4, bytes: new Uint8Array([1, 2, 3, 4]) })).toMatchObject({ ok: false });
  });
  it("builds club-scoped object keys", () => {
    expect(brandingObjectKey("club-1", "logo", "asset-1", "png")).toBe("clubs/club-1/branding/logo/asset-1.png");
  });
});
