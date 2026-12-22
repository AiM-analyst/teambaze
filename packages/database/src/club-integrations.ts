import { and, eq } from "drizzle-orm";
import { clubIntegrations } from "./schema/index.js";
import type { Db } from "./client.js";

export interface ClubIntegrationSummary {
  provider: string;
  status: string;
  config: Record<string, string>;
  hasSecret: boolean;
  lastVerifiedAt: Date | null;
}

export async function getClubIntegration(db: Db, clubId: string, provider: string): Promise<ClubIntegrationSummary | null> {
  const [row] = await db.select().from(clubIntegrations).where(and(eq(clubIntegrations.clubId, clubId), eq(clubIntegrations.provider, provider))).limit(1);
  if (!row) return null;
  return { provider: row.provider, status: row.status, config: row.config, hasSecret: Boolean(row.secretSealed), lastVerifiedAt: row.lastVerifiedAt };
}

export async function getClubIntegrationSecret(db: Db, clubId: string, provider: string): Promise<{ secretSealed: string; config: Record<string, string> } | null> {
  const [row] = await db.select({ secretSealed: clubIntegrations.secretSealed, config: clubIntegrations.config }).from(clubIntegrations).where(and(eq(clubIntegrations.clubId, clubId), eq(clubIntegrations.provider, provider))).limit(1);
  return row?.secretSealed ? { secretSealed: row.secretSealed, config: row.config } : null;
}

export async function saveClubIntegration(db: Db, input: { clubId: string; provider: string; secretSealed?: string | null; config?: Record<string, string>; connectedBy: string }): Promise<void> {
  const now = new Date();
  await db.insert(clubIntegrations).values({
    clubId: input.clubId,
    provider: input.provider,
    secretSealed: input.secretSealed ?? null,
    config: input.config ?? {},
    status: "connected",
    lastVerifiedAt: now,
    connectedBy: input.connectedBy,
    updatedAt: now,
  }).onConflictDoUpdate({
    target: [clubIntegrations.clubId, clubIntegrations.provider],
    set: {
      secretSealed: input.secretSealed ?? null,
      config: input.config ?? {},
      status: "connected",
      lastVerifiedAt: now,
      connectedBy: input.connectedBy,
      updatedAt: now,
    },
  });
}

export async function disconnectClubIntegration(db: Db, clubId: string, provider: string): Promise<void> {
  await db.delete(clubIntegrations).where(and(eq(clubIntegrations.clubId, clubId), eq(clubIntegrations.provider, provider)));
}
