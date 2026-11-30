import { randomUUID } from "node:crypto";
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "../src/tenant.js";
import { invoices, teams } from "../src/schema/index.js";
import {
  addMembership,
  createClub,
  createUser,
  isDbAvailable,
  testDb,
  truncateAll,
} from "./helpers.js";

const maybe = isDbAvailable() ? describe : describe.skip;

maybe("tenant isolation", () => {
  const t = testDb();
  const { db, client } = t;
  let clubA = "";
  let clubB = "";
  let userA = "";
  let userB = "";

  beforeAll(async () => {
    await truncateAll(client);
    userA = await createUser(db, "alice@tenant.test");
    userB = await createUser(db, "bob@tenant.test");
    clubA = await createClub(db, "club-a-test");
    clubB = await createClub(db, "club-b-test");
    await addMembership(db, clubA, userA, "active");
    await addMembership(db, clubB, userB, "active");
  });

  afterAll(async () => {
    await client.end({ timeout: 5 });
  });

  it("a user in Club A cannot resolve membership in Club B", async () => {
    await expect(
      requireActiveMembership(db, { userId: userA, clubId: clubB }),
    ).rejects.toThrow(/Access denied/);
  });

  it("a user in Club B cannot resolve membership in Club A", async () => {
    await expect(
      requireActiveMembership(db, { userId: userB, clubId: clubA }),
    ).rejects.toThrow(/Access denied/);
  });

  it("suspended memberships do not grant access", async () => {
    const suspended = await createUser(db, "suspended@tenant.test");
    await addMembership(db, clubA, suspended, "suspended");
    await expect(
      requireActiveMembership(db, { userId: suspended, clubId: clubA }),
    ).rejects.toThrow(/Access denied/);
  });

  it("duplicate ACTIVE memberships for the same user+club are rejected", async () => {
    await expect(addMembership(db, clubA, userA, "active")).rejects.toThrow();
  });

  it("club-scoped queries never leak across clubs", async () => {
    const teamA = randomUUID();
    const teamB = randomUUID();
    await db.insert(teams).values({ id: teamA, clubId: clubA, name: "A XI", slug: "a-xi" });
    await db.insert(teams).values({ id: teamB, clubId: clubB, name: "B XI", slug: "b-xi" });
    const rows = await db.select().from(teams).where(eq(teams.clubId, clubA));
    expect(rows.every((r) => r.clubId === clubA)).toBe(true);
    expect(rows.some((r) => r.id === teamB)).toBe(false);
  });

  it("finance rows are club-scoped", async () => {
    const invA = randomUUID();
    await db.insert(invoices).values({
      id: invA, clubId: clubA, invoiceNumber: "ISO-001",
      currency: "GBP", amountDue: 1000, status: "issued",
    });
    const rowsB = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.clubId, clubB)));
    expect(rowsB.some((r) => r.id === invA)).toBe(false);
  });
});
