/**
 * Lightweight wrapper for club-scoped API routes.
 *
 * Single pattern for all future club routes:
 *   return withClubAccess(params.clubId, ["some.permission"], async ({ clubId }) => {
 *     const rows = await db...where(eq(table.clubId, clubId));
 *     return Response.json({ ok: true, ... });
 *   });
 *
 * The wrapper owns ONLY the HTTP mapping (400/401/403). Authorization stays
 * in requireClubAccess() (lib/auth.ts) — the single source of truth — and
 * data scoping stays in the handler's explicit `club_id = ctx.clubId` query.
 * Always query with the `clubId` from the handler context (the authorised
 * value), never a re-read client input.
 */
import type { User } from "@teambaze/database";
import { requireClubAccess, type ClubAccess } from "./auth";

export interface ClubHandlerContext {
  user: User;
  access: ClubAccess;
  /** Authorised club ID — use this in every query's club filter. */
  clubId: string;
}

export async function withClubAccess(
  clubId: string | null | undefined,
  required: string[],
  handler: (ctx: ClubHandlerContext) => Promise<Response>,
): Promise<Response> {
  const id = clubId?.trim() ?? "";
  if (!id) {
    return Response.json(
      { error: "invalid_request", message: "Club ID is required." },
      { status: 400 },
    );
  }
  try {
    const { user, access } = await requireClubAccess(id, required);
    return await handler({ user, access, clubId: id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Access denied.";
    const status = message.includes("not authenticated") ? 401 : 403;
    return Response.json(
      { error: status === 401 ? "unauthenticated" : "forbidden", message },
      { status },
    );
  }
}
