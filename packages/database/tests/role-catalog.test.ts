import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { isDbAvailable, testDb, truncateAll } from "./helpers.js";
import { listAssignableClubRoles } from "../src/permissions.js";

const maybe = isDbAvailable() ? describe : describe.skip;

maybe("assignable role catalogue", () => {
  const { db, client, schema } = testDb();

  beforeAll(async () => {
    await truncateAll(client);
    await db.insert(schema.roles).values([
      { id: randomUUID(), key: "club_owner", name: "Club Owner", scope: "club" },
      { id: randomUUID(), key: "coach", name: "Coach", scope: "club" },
      { id: randomUUID(), key: "team_manager", name: "Team Manager", scope: "club" },
      // Deliberately mis-scoped: the catalogue must still refuse platform keys.
      { id: randomUUID(), key: "platform_admin", name: "Platform Admin", scope: "club" },
    ]);
  });

  afterAll(async () => {
    await truncateAll(client);
    await client.end();
  });

  it("offers club roles but never the protected owner or platform roles", async () => {
    const roles = await listAssignableClubRoles(db);
    expect(roles.map((r) => r.key)).toEqual(["coach", "team_manager"]);
  });

  it("never returns rows the PATCH handler would reject", async () => {
    const roles = await listAssignableClubRoles(db);
    expect(roles.every((r) => r.scope === "club" && r.key !== "club_owner")).toBe(true);
  });
});
