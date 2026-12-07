/**
 * GET  /api/auth/sessions — the signed-in user's own sessions.
 * POST /api/auth/sessions — revoke one session, or every other session.
 *
 * Body for POST: { sessionId } or { others: true }.
 *
 * Scoping is absolute: every query filters by the current user's id, so a
 * session id from another account can only ever produce 404.
 */
import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { getDb, sessions } from "@teambaze/database";
import { SECURITY_EVENTS } from "@teambaze/auth";
import {
  getCurrentUser,
  recordSecurityEvent,
  requestContext,
} from "../../../../lib/auth";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  const rows = await getDb()
    .select({
      id: sessions.id,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
      ipAddress: sessions.ipAddress,
      userAgent: sessions.userAgent,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, session.user.id), isNull(sessions.revokedAt)))
    .orderBy(desc(sessions.createdAt))
    .limit(50);

  return Response.json(
    {
      ok: true,
      sessions: rows.map((r) => ({
        id: r.id,
        current: r.id === session.sessionId,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
        ipAddress: r.ipAddress,
        userAgent: r.userAgent,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  let body: { sessionId?: string; others?: boolean };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const db = getDb();
  const now = new Date();

  if (body.others === true) {
    const revoked = await db
      .update(sessions)
      .set({ revokedAt: now })
      .where(
        and(
          eq(sessions.userId, session.user.id),
          isNull(sessions.revokedAt),
          ne(sessions.id, session.sessionId),
        ),
      )
      .returning({ id: sessions.id });
    const others = revoked;
    await recordSecurityEvent({
      userId: session.user.id,
      eventType: SECURITY_EVENTS.sessionRevoked,
      ...requestContext(),
      metadata: `others:${others.length}`,
    });
    return Response.json({ ok: true, revoked: others.length });
  }

  const sessionId = (body.sessionId ?? "").trim();
  if (!sessionId) {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  if (sessionId === session.sessionId) {
    return Response.json(
      {
        error: "current_session",
        message: "Use sign out to end this session.",
      },
      { status: 400 },
    );
  }

  const revoked = await db
    .update(sessions)
    .set({ revokedAt: now })
    .where(
      and(
        eq(sessions.id, sessionId),
        eq(sessions.userId, session.user.id),
        isNull(sessions.revokedAt),
      ),
    )
    .returning({ id: sessions.id });
  if (revoked.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  await recordSecurityEvent({
    userId: session.user.id,
    eventType: SECURITY_EVENTS.sessionRevoked,
    ...requestContext(),
    metadata: `session:${sessionId}`.slice(0, 100),
  });
  return Response.json({ ok: true, revoked: 1 });
}
