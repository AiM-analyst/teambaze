import { expect, it } from "vitest";
import { normaliseBlocks } from "../../../packages/database/src/website-blocks";

it("preserves editable story sections while rejecting unsafe media and links", () => {
  const [section] = normaliseBlocks([{kind:"feature",text:"Club story",caption:"Our community",url:"javascript:alert(1)",ctaUrl:"javascript:alert(1)",items:[{value:"Our first paragraph"}],align:"right"}]);
  expect(section?.kind).toBe("feature"); expect(section?.items?.[0]?.value).toBe("Our first paragraph"); expect(section?.align).toBe("right"); expect(section?.url).toBeUndefined(); expect(section?.ctaUrl).toBeUndefined();
});
