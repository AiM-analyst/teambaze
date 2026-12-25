import { describe, expect, it } from "vitest";
import {
  CLUB_ADMIN_NAV,
  NAV_REQUIRED_PERMISSION,
  filterNavByPermissions,
} from "../components/shell/nav-config";

function ids(groups: ReturnType<typeof filterNavByPermissions>): string[] {
  return groups.flatMap((g) => g.links.map((l) => l.id));
}

describe("filterNavByPermissions", () => {
  it("keeps the full Figma navigation for a user with every permission", () => {
    const all = Object.values(NAV_REQUIRED_PERMISSION).flatMap((permission) => Array.isArray(permission) ? permission : [permission]);
    expect(ids(filterNavByPermissions(CLUB_ADMIN_NAV, all))).toEqual(
      ids(CLUB_ADMIN_NAV),
    );
  });

  it("hides links whose permission is missing", () => {
    const visible = filterNavByPermissions(CLUB_ADMIN_NAV, [
      "members.view",
      "club.view",
    ]);
    expect(ids(visible)).toEqual([
      "overview",
      "ask-ai",
      "membership",
      "communications",
      "settings-access",
      "settings",
      "settings-email",
      "settings-comments",
    ]);
  });

  it("always keeps the dashboard links for active members", () => {
    const visible = filterNavByPermissions(CLUB_ADMIN_NAV, []);
    expect(ids(visible)).toEqual(["overview", "ask-ai"]);
  });

  it("drops empty groups instead of rendering blank headings", () => {
    const visible = filterNavByPermissions(CLUB_ADMIN_NAV, ["members.view"]);
    expect(visible.every((g) => g.links.length > 0)).toBe(true);
  });

  it("accepts a Set (permission resolution output)", () => {
    const visible = filterNavByPermissions(CLUB_ADMIN_NAV, new Set(["teams.view"]));
    expect(ids(visible)).toContain("teams");
    expect(ids(visible)).not.toContain("payments");
  });

  it("does not mutate the design config", () => {
    const before = JSON.stringify(CLUB_ADMIN_NAV);
    filterNavByPermissions(CLUB_ADMIN_NAV, []);
    expect(JSON.stringify(CLUB_ADMIN_NAV)).toBe(before);
  });
});
