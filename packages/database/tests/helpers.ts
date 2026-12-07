import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import * as schema from "../src/schema/index.js";

/**
 * Test helpers. Integration tests require DATABASE_URL pointing at a
 * throwaway database (e.g. teambaze_test). They are skipped gracefully
 * when DATABASE_URL is absent so `npm test` never fails in CI without a DB.
 */

export function isDbAvailable(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export function testDb() {
  const url = process.env.DATABASE_URL ?? "postgresql://teambaze:teambaze@localhost:5432/teambaze_test";
  const client = postgres(url, { max: 1, prepare: false });
  const db = drizzle(client, { schema });
  return { db, client, schema };
}

/** Wipe all rows (test DB only) — truncate in FK-safe order via cascade. */
export async function truncateAll(client: postgres.Sql): Promise<void> {
  await client`TRUNCATE
    audit_logs, email_delivery_logs, notifications, notification_preferences,
    media_assets, website_publications, website_domains, website_navigation,
    website_page_versions, website_pages, club_websites, website_themes,
    financial_transactions, refunds, donations, sponsorships, payment_plans,
    payment_allocations, payments, invoice_items, invoices, financial_categories,
    attendance_records, training_sessions, competition_stages, competition_entries,
    competitions, fixtures, venues, seasons, registration_applications,
    registration_codes, invitations, staff_profiles, parent_guardian_relationships,
    player_profiles, team_memberships, teams, membership_roles,
    permission_overrides, role_permissions, platform_admins, club_memberships,
    roles, permissions, sessions, verification_tokens, password_resets,
    email_change_requests, login_security_events, external_identities,
    onboarding_drafts, clubs, sports, users
    RESTART IDENTITY CASCADE`;
}

export async function createUser(
  db: ReturnType<typeof testDb>["db"],
  email: string,
) {
  const id = randomUUID();
  await db.insert(schema.users).values({
    id,
    email,
    normalizedEmail: email.toLowerCase(),
    displayName: email,
  });
  return id;
}

export async function createClub(
  db: ReturnType<typeof testDb>["db"],
  slug: string,
  ownerUserId?: string,
) {
  const id = randomUUID();
  await db.insert(schema.clubs).values({
    id,
    name: slug,
    slug,
    clubStatus: "active",
    ownerUserId,
  });
  return id;
}

export async function addMembership(
  db: ReturnType<typeof testDb>["db"],
  clubId: string,
  userId: string,
  status: "pending" | "active" | "rejected" | "suspended" | "inactive" = "active",
) {
  const id = randomUUID();
  await db.insert(schema.clubMemberships).values({
    id,
    clubId,
    userId,
    membershipStatus: status,
    membershipType: "general",
  });
  return id;
}

export { sql };
