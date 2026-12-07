import { describe, expect, it } from "vitest";
import {
  activityLabel,
  formatCount,
  formatDate,
  formatRelativeDay,
  initials,
  metricCards,
  roleLabel,
} from "./club-workspace-format";

describe("display helpers", () => {
  it("builds initials from the first and last name", () => {
    expect(initials("Alex Morgan")).toBe("AM");
    expect(initials("  alex  morgan ")).toBe("AM");
    expect(initials("Cher")).toBe("C");
    expect(initials("")).toBe("?");
  });

  it("prefers meaningful club roles", () => {
    expect(roleLabel(["coach", "club_admin"])).toBe("Club Admin");
    expect(roleLabel(["player", "club_owner"])).toBe("Club Owner");
    expect(roleLabel(["team_manager"])).toBe("Team Manager");
    expect(roleLabel([])).toBe("Club Member");
  });

  it("formats counts with grouping", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(1234)).toBe("1,234");
  });

  it("formats dates deterministically and handles invalid input", () => {
    const date = new Date("2026-03-05T12:00:00Z");
    expect(formatDate(date)).toMatch(/5 Mar 2026/);
    expect(formatDate("not-a-date")).toBe("Date unavailable");
  });

  it("uses honest relative day labels", () => {
    const now = new Date("2026-03-05T12:00:00Z");
    expect(formatRelativeDay(new Date("2026-03-05T09:00:00Z"), now)).toBe("Today");
    expect(formatRelativeDay(new Date("2026-03-04T09:00:00Z"), now)).toBe("Yesterday");
    expect(formatRelativeDay(new Date("2026-02-20T09:00:00Z"), now)).toMatch(/20 Feb/);
    expect(formatRelativeDay("nope", now)).toBe("Date unavailable");
  });

  it("maps audit actions to readable labels without hiding unknowns", () => {
    expect(activityLabel("member.created")).toBe("New member added");
    expect(activityLabel("member.roles.changed")).toBe("Roles changed");
    expect(activityLabel("something.new")).toBe("something new");
  });
});

describe("metricCards", () => {
  const summary = {
    totalMembers: 12,
    activeMembers: 8,
    pendingMembers: 2,
    suspendedMembers: 1,
    pendingApplications: 3,
    totalTeams: 4,
    upcomingFixtures: 5,
  };

  it("derives every card from real counts", () => {
    const cards = metricCards(summary);
    expect(cards).toHaveLength(4);
    expect(cards[0].value).toBe("12");
    expect(cards[0].subtext).toContain("8 active");
    expect(cards[1].value).toBe("8");
    expect(cards[2].value).toBe("3"); // pending applications
    expect(cards[3].value).toBe("5"); // upcoming fixtures
    for (const card of cards) expect(Number.isNaN(Number(card.value.replace(/,/g, "")))).toBe(false);
  });

  it("returns no cards when data is unavailable, never fabricated ones", () => {
    expect(metricCards(null)).toEqual([]);
  });

  it("handles an empty club as zeroes, not placeholders", () => {
    const cards = metricCards({ ...summary, totalMembers: 0, activeMembers: 0, pendingMembers: 0, suspendedMembers: 0, pendingApplications: 0, totalTeams: 0, upcomingFixtures: 0 });
    expect(cards.map((c) => c.value)).toEqual(["0", "0", "0", "0"]);
  });
});
