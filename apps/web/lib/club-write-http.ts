/**
 * Small HTTP helpers shared by the club WRITE routes: body reading and the
 * request metadata recorded in the audit trail.
 *
 * Nothing here authenticates or authorises — that stays in withClubAccess()
 * and requireClubAccess(). This module only converts HTTP into values the
 * pure validators in lib/club-member-writes.ts accept.
 */

export interface RequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

/**
 * Best-effort caller metadata for audit rows. Behind a proxy the first
 * X-Forwarded-For entry is the client; otherwise there is no address.
 * Values are truncated — an audit row must not become an injection vector
 * or a storage problem.
 */
export function requestMeta(req: Request): RequestMeta {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || null;
  const ua = req.headers.get("user-agent");
  return {
    ipAddress: ip ? ip.slice(0, 64) : null,
    userAgent: ua ? ua.slice(0, 512) : null,
  };
}

export type BodyResult = { ok: true; value: unknown } | { ok: false; response: Response };

/**
 * Read a JSON request body. An empty body yields `null` so callers can
 * decide whether that is acceptable (suspend: yes; create: no).
 */
export async function readJsonBody(req: Request): Promise<BodyResult> {
  const raw = await req.text();
  if (raw.trim() === "") return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return {
      ok: false,
      response: Response.json(
        { error: "invalid_json", message: "Request body must be valid JSON." },
        { status: 400 },
      ),
    };
  }
}

/**
 * 404 for a membership id that does not exist *in the authorised club*.
 * A membership belonging to another club is indistinguishable from a
 * missing one — intentional: the response must not confirm that another
 * tenant's membership id is real.
 */
export function notFoundMember(): Response {
  return Response.json(
    { error: "not_found", message: "No such membership in this club." },
    { status: 404 },
  );
}

export function notFoundClub(): Response {
  return Response.json({ error: "not_found", message: "Club not found." }, { status: 404 });
}

/** 400 for a malformed `:membershipId` path param (checked before any query). */
export function invalidMembershipId(): Response {
  return Response.json(
    {
      error: "invalid_request",
      message: "One or more fields are not valid.",
      fields: [{ field: "membershipId", message: "membershipId must be a UUID." }],
    },
    { status: 400 },
  );
}

/** 400 for a body that failed a pure validator. */
export function invalidFields(errors: Array<{ field: string; message: string }>): Response {
  return Response.json(
    {
      error: "invalid_request",
      message: "One or more fields are not valid.",
      fields: errors,
    },
    { status: 400 },
  );
}
