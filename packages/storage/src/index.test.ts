import { describe, expect, it } from "vitest";
import { MemoryStorage } from "./index.js";

describe("storage adapters", () => {
  it("stores and retrieves bytes", async () => {
    const storage = new MemoryStorage();
    const body = new Uint8Array([1, 2, 3]);
    const stored = await storage.put("club/logo.png", body, "image/png");
    expect(stored.objectKey).toBe("club/logo.png");
    const read = await storage.get("club/logo.png");
    expect(Array.from(read?.body ?? [])).toEqual([1, 2, 3]);
    await storage.delete("club/logo.png");
    expect(await storage.get("club/logo.png")).toBeNull();
  });
});
