import { randomUUID } from "node:crypto";
import { getDb, closeDb } from "../client.js";
import * as s from "../schema/index.js";

/**
 * Reference catalogue only: sports, permissions, roles and role grants.
 *
 * This is the data the application needs in order to function at all (a club
 * cannot be created without a sport, a membership cannot be created without a
 * role). It contains no users, clubs or any other tenant data, so it is safe
 * to run against a freshly emptied database.
 *
 * Guarded by NODE_ENV + explicit ALLOW_SEED flag, same as the demo seed.
 */

export const SPORTS: Array<[string, string]> = [
  ["Cricket", "cricket"],
  ["Football", "football"],
  ["Basketball", "basketball"],
  ["Rugby", "rugby"],
];

export const PERMISSIONS: Array<[string, string]> = [
  ["club.view", "View club dashboard"],
  ["club.manage", "Manage club settings"],
  ["members.view", "View members"],
  ["members.create", "Invite/create members"],
  ["members.approve", "Approve membership applications"],
  ["members.suspend", "Suspend members"],
  ["teams.view", "View teams"],
  ["teams.manage", "Manage teams and squads"],
  ["fixtures.view", "View fixtures"],
  ["fixtures.manage", "Create/reschedule fixtures"],
  ["training.manage", "Manage training sessions"],
  ["attendance.manage", "Mark attendance"],
  ["finance.view", "View financial records"],
  ["finance.manage", "Manage invoices, payments, refunds"],
  ["website.view", "View website config"],
  ["website.manage", "Edit website content"],
  ["website.publish", "Publish website"],
  ["reports.view", "View reports"],
  ["invitations.manage", "Send and revoke invitations"],
  ["roles.manage", "Assign roles and overrides"],
];

export const ROLE_GRANTS: Record<string, string[]> = {
  platform_admin: ["*"],
  club_owner: ["*"],
  club_admin: [
    "club.view", "club.manage", "members.view", "members.create",
    "members.approve", "members.suspend", "teams.view", "teams.manage",
    "fixtures.view", "fixtures.manage", "training.manage",
    "attendance.manage", "finance.view", "finance.manage",
    "website.view", "website.manage", "website.publish",
    "reports.view", "invitations.manage", "roles.manage",
  ],
  webmaster: ["club.view", "website.view", "website.manage", "website.publish"],
  finance_officer: ["club.view", "finance.view", "finance.manage", "reports.view", "members.view"],
  coach: [
    "club.view", "members.view", "teams.view", "fixtures.view",
    "fixtures.manage", "training.manage", "attendance.manage",
  ],
  team_manager: ["club.view", "members.view", "teams.view", "fixtures.view", "attendance.manage"],
  player: ["club.view", "teams.view", "fixtures.view"],
  parent: ["club.view", "teams.view", "fixtures.view"],
  fan: ["club.view", "teams.view", "fixtures.view"],
  general_member: ["club.view", "teams.view", "fixtures.view"],
};

export const ROLES: Array<[string, string, string, string]> = [
  ["platform_admin", "Platform Admin", "platform", "TeamBaze staff, global access"],
  ["club_owner", "Club Owner", "club", "Owns the club tenant"],
  ["club_admin", "Club Admin", "club", "Full club administration"],
  ["webmaster", "Webmaster", "club", "Website builder management"],
  ["finance_officer", "Finance Officer", "club", "Invoices, payments, reports"],
  ["coach", "Coach", "club", "Teams, training, attendance"],
  ["team_manager", "Team Manager", "club", "Squad administration"],
  ["player", "Player", "club", "Plays in teams"],
  ["parent", "Parent/Guardian", "club", "Linked child access only"],
  ["fan", "Fan/Supporter", "club", "Public content only"],
  ["general_member", "General Member", "club", "Standard membership"],
];

type Db = ReturnType<typeof getDb>;

/** Idempotent: upserts by natural key, so re-runs never duplicate. */
export async function seedCatalog(db: Db): Promise<void> {
  for (const [name, slug] of SPORTS) {
    await db
      .insert(s.sports)
      .values({ name, slug, description: `${name} (seed)` })
      .onConflictDoNothing({ target: s.sports.slug });
  }

  const permIdByKey = new Map<string, string>();
  for (const [key, description] of PERMISSIONS) {
    const id = randomUUID();
    await db.insert(s.permissions).values({ id, key, description }).onConflictDoNothing({ target: s.permissions.key });
    permIdByKey.set(key, id);
  }
  const roleIdByKey = new Map<string, string>();
  for (const [key, name, scope, description] of ROLES) {
    const id = randomUUID();
    await db
      .insert(s.roles)
      .values({ id, key, name, scope: scope as "platform" | "club", description })
      .onConflictDoNothing({ target: s.roles.key });
    roleIdByKey.set(key, id);
  }
  // Resolve real ids (upsert-safe on re-runs)
  const allPerms = await db.select().from(s.permissions);
  for (const p of allPerms) permIdByKey.set(p.key, p.id);
  const allRoles = await db.select().from(s.roles);
  for (const r of allRoles) roleIdByKey.set(r.key, r.id);
  for (const [roleKey, grants] of Object.entries(ROLE_GRANTS)) {
    const roleId = roleIdByKey.get(roleKey);
    if (!roleId) continue;
    const keys = grants.includes("*") ? [...permIdByKey.keys()] : grants;
    for (const k of keys) {
      const pid = permIdByKey.get(k);
      if (!pid) continue;
      await db.insert(s.rolePermissions).values({ roleId, permissionId: pid }).onConflictDoNothing();
    }
  }
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed in production (NODE_ENV=production).");
  }
  if (process.env.ALLOW_SEED !== "true") {
    throw new Error("Refusing to seed: set ALLOW_SEED=true explicitly for dev seeding.");
  }
  const db = getDb();
  await seedCatalog(db);
  console.log(
    `Catalogue seeded: ${SPORTS.length} sports, ${PERMISSIONS.length} permissions, ${ROLES.length} roles. No tenant data created.`,
  );
  await closeDb();
}

// Only run the standalone CLI flow when executed directly. When imported
// (e.g. by seed/index.ts), importing this module must not seed + closeDb,
// which would kill the importer's shared connection mid-run.
const isDirectRun =
  process.argv[1] !== undefined &&
  import.meta.url === `file://${process.argv[1]}`;

if (isDirectRun) {
  main().catch(async (err) => {
    console.error(err);
    try { await closeDb(); } catch { /* noop */ }
    process.exit(1);
  });
}
