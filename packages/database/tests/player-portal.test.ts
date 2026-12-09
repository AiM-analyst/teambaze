import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { isDbAvailable, testDb, truncateAll, createUser, createClub, addMembership } from "./helpers.js";
import { getPlayerPortalSummary, getPlayerTrainingCalendar } from "../src/index.js";

describe.runIf(isDbAvailable())("player portal data layer", () => {
  let db: ReturnType<typeof testDb>["db"];
  let client: ReturnType<typeof testDb>["client"];

  beforeAll(async () => {
    ({ db, client } = testDb());
    await truncateAll(client);
  });
  afterAll(async () => {
    await client.end();
  });

  it("returns empty-safe summary and calendar for a user with no rows", async () => {
    const userId = await createUser(db, `pp-${randomUUID().slice(0, 8)}@test.local`);
    const clubId = await createClub(db, `portal-${randomUUID().slice(0, 8)}`);
    await addMembership(db, clubId, userId, "active");

    const summary = await getPlayerPortalSummary(db, clubId, userId);
    expect(summary.teams).toEqual([]);
    expect(summary.upcomingFixtures).toEqual([]);
    expect(summary.nextFixture).toBeNull();
    expect(summary.attendance.total).toBe(0);
    expect(summary.finance.outstandingCount).toBe(0);
    expect(summary.membership?.membershipStatus).toBe("active");

    const calendar = await getPlayerTrainingCalendar(db, clubId, userId);
    expect(calendar.upcoming).toEqual([]);
    expect(calendar.recentPast).toEqual([]);
  });
});
