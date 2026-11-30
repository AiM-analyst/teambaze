import {
  boolean,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { roleScopeEnum } from "./enums.js";
import { clubMemberships } from "./memberships.js";
import { users } from "./users.js";

/**
 * RBAC model.
 *
 * - roles: catalogue entries, scoped `platform` (global) or `club`.
 * - permissions: granular `resource.action` strings (club.view, …).
 * - role_permissions: which permissions each role grants.
 * - membership_roles: attaches a club-scoped role to a club membership.
 *   A user may hold several roles in one club and different roles per club.
 * - permission_overrides: explicit per-membership grant/deny that wins
 *   over role grants (deny wins over grant).
 *
 * Permission naming convention: `<resource>.<action>` in snake_case,
 * e.g. club.view, members.approve, finance.manage, website.publish.
 */

export const roles = pgTable(
  "roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: varchar("key", { length: 64 }).notNull().unique(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    scope: roleScopeEnum("scope").notNull().default("club"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("roles_scope_idx").on(t.scope)],
);

export const permissions = pgTable("permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  description: text("description"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const rolePermissions = pgTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.roleId, t.permissionId] })],
);

export const membershipRoles = pgTable(
  "membership_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => clubMemberships.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    grantedBy: uuid("granted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("membership_roles_membership_idx").on(t.membershipId),
    uniqueIndex("membership_roles_unique").on(t.membershipId, t.roleId),
  ],
);

export const permissionOverrides = pgTable(
  "permission_overrides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    membershipId: uuid("membership_id")
      .notNull()
      .references(() => clubMemberships.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    /** true = explicit grant, false = explicit deny (deny wins over grants). */
    allowed: boolean("allowed").notNull().default(true),
    grantedBy: uuid("granted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("permission_overrides_membership_idx").on(t.membershipId),
    uniqueIndex("permission_overrides_unique").on(t.membershipId, t.permissionId),
  ],
);

/** Platform-wide admin assignments (separate from club memberships). */
export const platformAdmins = pgTable(
  "platform_admins",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grantedBy: uuid("granted_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("platform_admins_user_unique").on(t.userId)],
);

export type Role = typeof roles.$inferSelect;
export type Permission = typeof permissions.$inferSelect;
