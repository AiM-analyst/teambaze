/**
 * Server-only authentication helpers for App Router route handlers and
 * server components. NEVER import from client components.
 *
 * Session model: opaque random token in an HTTP-only SameSite=Lax cookie
 * (`tb_session`); only the SHA-256 hash is stored in `sessions`.
 * Rate limiting reads `login_security_events` — no extra tables.
 */
import { cookies, headers } from "next/headers";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import {
  auditLogs,
  getActiveMembership,
  getDb,
  getMembershipRoles,
  hasPermission,
  isPlatformAdmin,
  loginSecurityEvents,
  requireActiveMembership,
  requirePermission,
  resolvePermissions,
  sessions,
  users,
  type User,
} from "@teambaze/database";
import {
  AUTH_TTL,
  SECURITY_EVENTS,
  SESSION_COOKIE,
  evaluateLockout,
  generateToken,
  sessionCookieOptions,
  sha256Hex,
  type SecurityEvent,
} from "@teambaze/auth";

export const CONSENT_VERSIONS = {
  terms: "terms-2026-11-30-v1",
  privacy: "privacy-2026-11-30-v1",
  operational: "operational-notifications-2026-11-30-v1",
} as const;

/* ------------------------------------------------------------------ */

export function getClientIp(h: Headers): string | null {
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || null;
  const real = h.get("x-real-ip");
  return real?.trim() || null;
}

export function getUserAgent(h: Headers): string | null {
  return h.get("user-agent");
}

export async function recordSecurityEvent(opts: {
  userId: string | null;
  eventType: SecurityEvent | string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: string | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(loginSecurityEvents).values({
    userId: opts.userId,
    eventType: opts.eventType,
    ipAddress: opts.ipAddress ?? null,
    userAgent: opts.userAgent ?? null,
    metadata: opts.metadata ?? null,
  });
}

export async function recordAudit(opts: {
  actorUserId?: string | null;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const db = getDb();
  await db.insert(auditLogs).values({
    actorUserId: opts.actorUserId ?? null,
    clubId: null,
    action: opts.action,
    resourceType: opts.resourceType ?? null,
    resourceId: opts.resourceId ?? null,
    metadata: opts.metadata ?? {},
  });
}

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

export interface SessionResult {
  user: User;
  sessionId: string;
}

export async function getCurrentUser(): Promise<SessionResult | null> {
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = getDb();
  const now = new Date();
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.sessionTokenHash, sha256Hex(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.user.accountStatus !== "active" || row.user.deletedAt) return null;
  return { user: row.user, sessionId: row.session.id };
}

export async function createSession(
  userId: string,
  remember: boolean,
  meta: { ipAddress: string | null; userAgent: string | null },
): Promise<{ token: string; expiresAt: Date }> {
  const db = getDb();
  const token = generateToken(32);
  const expiresAt = new Date(
    Date.now() + (remember ? AUTH_TTL.rememberMeMs : AUTH_TTL.sessionMs),
  );
  await db.insert(sessions).values({
    userId,
    sessionTokenHash: sha256Hex(token),
    expiresAt,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
  return { token, expiresAt };
}

export function sessionCookieHeader(token: string, remember: boolean): string {
  const o = sessionCookieOptions(
    remember,
    process.env.NODE_ENV === "production",
  );
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${o.maxAge}`,
  ];
  if (o.secure) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function revokeSessionByToken(token: string): Promise<void> {
  const db = getDb();
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.sessionTokenHash, sha256Hex(token)));
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
  const db = getDb();
  const rows = await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id });
  return rows.length;
}

/* ------------------------------------------------------------------ */
/* Login throttling (server-side; client attempt counters are cosmetic) */
/* ------------------------------------------------------------------ */

export interface LockoutState {
  locked: boolean;
  lockedUntil: Date | null;
  attemptsRemaining: number;
}

async function recentFailures(
  match: { userId: string } | { ip: string },
  windowMs: number,
): Promise<Date[]> {
  const db = getDb();
  const since = new Date(Date.now() - windowMs);
  const rows = await db
    .select({ createdAt: loginSecurityEvents.createdAt })
    .from(loginSecurityEvents)
    .where(
      and(
        eq(loginSecurityEvents.eventType, SECURITY_EVENTS.loginFailed),
        gt(loginSecurityEvents.createdAt, since),
        "userId" in match
          ? eq(loginSecurityEvents.userId, match.userId)
          : eq(loginSecurityEvents.ipAddress, match.ip),
      ),
    )
    .orderBy(desc(loginSecurityEvents.createdAt))
    .limit(AUTH_TTL.maxLoginAttempts + 5);
  return rows.map((r) => new Date(r.createdAt));
}

/** Account lockout: 5 failures in 15 min -> locked for 15 min. */
export async function checkAccountLockout(
  userId: string,
): Promise<LockoutState> {
  const failures = await recentFailures({ userId }, AUTH_TTL.loginWindowMs);
  const r = evaluateLockout(failures);
  const locked =
    r.lockedUntil !== null && r.lockedUntil.getTime() > Date.now();
  return {
    locked,
    lockedUntil: locked ? r.lockedUntil : null,
    attemptsRemaining: r.attemptsRemaining,
  };
}

/**
 * Count recent security events of one type for a user (or an IP).
 * Used by the OTP and MFA challenge throttles.
 */
export async function countRecentEvents(opts: {
  userId?: string;
  ip?: string | null;
  eventType: string;
  windowMs: number;
}): Promise<number> {
  if (!opts.userId && !opts.ip) return 0;
  const db = getDb();
  const since = new Date(Date.now() - opts.windowMs);
  const rows = await db
    .select({ id: loginSecurityEvents.id })
    .from(loginSecurityEvents)
    .where(
      and(
        eq(loginSecurityEvents.eventType, opts.eventType),
        gt(loginSecurityEvents.createdAt, since),
        opts.userId
          ? eq(loginSecurityEvents.userId, opts.userId)
          : eq(loginSecurityEvents.ipAddress, opts.ip!),
      ),
    )
    .limit(50);
  return rows.length;
}

/** IP throttling: 10 failures in 15 min -> back off. */
export async function checkIpLockout(ip: string | null): Promise<boolean> {
  if (!ip) return false;
  const failures = await recentFailures({ ip }, AUTH_TTL.loginWindowMs);
  return failures.length >= AUTH_TTL.maxLoginAttempts * 2;
}

/* ------------------------------------------------------------------ */
/* Request context + safe redirects                                    */
/* ------------------------------------------------------------------ */

export function requestContext(): {
  ip: string | null;
  userAgent: string | null;
} {
  const h = headers();
  return { ip: getClientIp(h), userAgent: getUserAgent(h) };
}

/* ------------------------------------------------------------------ */
/* Club authorization (tenant + RBAC). Every club-scoped handler must call */
/* requireClubAccess — never trust a client-supplied clubId on its own.    */
/* ------------------------------------------------------------------ */

export interface ClubAccess {
  membershipId: string;
  membershipType: string;
  roles: string[];
  permissions: Set<string>;
}

/**
 * Verify the current user holds an ACTIVE membership in `clubId` and
 * resolve their roles + effective permissions (deny-wins). Throws
 * "Access denied" when the user is unauthenticated, lacks membership,
 * or lacks any of `required` permissions.
 */
export async function requireClubAccess(
  clubId: string,
  required: string[] = [],
): Promise<{ user: User; access: ClubAccess }> {
  const session = await getCurrentUser();
  if (!session) throw new Error("Access denied: not authenticated.");
  const db = getDb();
  const membership = await requireActiveMembership(db, {
    userId: session.user.id,
    clubId,
  });
  const [roles, permissions] = await Promise.all([
    getMembershipRoles(db, membership.id),
    resolvePermissions(db, membership.id),
  ]);
  for (const p of required) {
    if (!permissions.has(p)) {
      throw new Error(`Access denied: missing permission "${p}".`);
    }
  }
  return { user: session.user, access: { membershipId: membership.id, membershipType: membership.membershipType, roles, permissions } };
}

/** Non-throwing membership check for UI gating (re-check on mutation). */
export async function getClubAccess(
  clubId: string,
): Promise<{ user: User; access: ClubAccess } | null> {
  const session = await getCurrentUser();
  if (!session) return null;
  const db = getDb();
  const membership = await getActiveMembership(db, {
    userId: session.user.id,
    clubId,
  });
  if (!membership) return null;
  const [roles, permissions] = await Promise.all([
    getMembershipRoles(db, membership.id),
    resolvePermissions(db, membership.id),
  ]);
  return { user: session.user, access: { membershipId: membership.id, membershipType: membership.membershipType, roles, permissions } };
}

/** Platform-wide admin check — orthogonal to all club roles. */
export async function isCurrentUserPlatformAdmin(): Promise<boolean> {
  const session = await getCurrentUser();
  if (!session) return false;
  return isPlatformAdmin(getDb(), session.user.id);
}

// Re-export data-layer permission helpers for route handlers.
export { hasPermission, requirePermission, isPlatformAdmin };

/** Only same-origin absolute paths; never auth pages as `next` targets loop. */
export function isSafeNext(path: string | null | undefined): boolean {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return false;
  if (path.includes("\\") || path.includes("\0")) return false;
  if (
    path.startsWith("/sign-in") ||
    path.startsWith("/sign-up") ||
    path.startsWith("/verify-email") ||
    path.startsWith("/api/")
  )
    return false;
  return true;
}
