import { describe, expect, it } from "vitest";
import { normaliseBlocks, slugifyPage } from "./website-blocks.js";

describe("website content blocks", () => {
  it("keeps only known block kinds", () => {
    const blocks = normaliseBlocks([
      { kind: "heading", text: "Welcome" },
      { kind: "script", text: "<script>alert(1)</script>" },
      { kind: "paragraph", text: "Hello" },
    ]);
    expect(blocks).toEqual([
      { kind: "heading", text: "Welcome" },
      { kind: "paragraph", text: "Hello" },
    ]);
  });

  it("drops non-object entries and non-string text", () => {
    expect(normaliseBlocks([null, "string", 42, { kind: "paragraph", text: 5 }])).toEqual([
      { kind: "paragraph", text: undefined },
    ]);
  });

  it("returns an empty list for non-array input", () => {
    expect(normaliseBlocks(undefined)).toEqual([]);
    expect(normaliseBlocks({ kind: "heading" })).toEqual([]);
  });

  it("truncates very long block text", () => {
    const blocks = normaliseBlocks([{ kind: "paragraph", text: "x".repeat(9000) }]);
    expect(blocks[0].text).toHaveLength(4000);
  });

  it("caps the number of blocks", () => {
    const many = Array.from({ length: 100 }, () => ({ kind: "paragraph", text: "a" }));
    expect(normaliseBlocks(many)).toHaveLength(40);
  });
});

describe("page slugs", () => {
  it("slugifies titles", () => {
    expect(slugifyPage("About Us")).toBe("about-us");
    expect(slugifyPage("  Contact & Directions  ")).toBe("contact-directions");
  });

  it("strips characters that would break a URL", () => {
    expect(slugifyPage("Café/Bar?")).toBe("cafebar");
  });
});
