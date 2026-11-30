import { auditLogs } from "./schema/index.js";
import type { Db } from "./client.js";

/**
 * Transaction-aware audit writer.
 *
 * `audit_logs` is append-only for application code: this module can INSERT
 * and nothing else. Every write is expected to happen inside the SAME
 * transaction as the mutation it records, so a failed mutation leaves no
 * audit row and a successful one always has its row.
 *
 * Never log secrets: no passwords, tokens, session ids, card numbers or
 * payment credentials. Ids, statuses, role keys and user-supplied reasons
 * are fine.
 */

/** The drizzle transaction handle (`db.transaction(async (tx) => …)`). */
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Either the pool-bound db or an open transaction — both accept inserts. */
export type AuditDb = Db | Tx;

export interface AuditEntry {
  actorUserId?: string | null;
  /** Always set here: every audited action in this app is club-scoped. */
  clubId: string;
  /** Dotted, past-tense action name, e.g. "member.approved". */
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  oldValues?: Record<string, unknown> | null;
  newValues?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

function clean(value: string | null | undefined, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(CONTROL_CHARS, "").trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, max);
}

export async function writeAuditLog(db: AuditDb, entry: AuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    actorUserId: entry.actorUserId ?? null,
    clubId: entry.clubId,
    action: entry.action,
    resourceType: entry.resourceType ?? null,
    resourceId: entry.resourceId ?? null,
    oldValues: entry.oldValues ?? null,
    newValues: entry.newValues ?? null,
    metadata: entry.metadata ?? {},
    ipAddress: clean(entry.ipAddress, 64),
    userAgent: clean(entry.userAgent, 512),
  });
}
