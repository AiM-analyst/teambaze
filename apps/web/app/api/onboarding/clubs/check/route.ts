/**
 * Live duplicate club-name check for the identity form.
 *
 * Advisory only: the POST /api/onboarding/clubs handler still enforces the
 * unique slug constraint and returns 409 slug_taken. This endpoint exists so
 * the form can warn while the user types instead of after a failed submit.
 */
import { getDb, isClubSlugTaken } from "@teambaze/database";
import { getCurrentUser } from "../../../../../lib/auth";
import { slugify } from "../../../../../lib/onboarding-validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  // Must mirror POST /api/onboarding/clubs exactly: slug comes from shortName
  // when present, otherwise name. Otherwise the warning would fire on the wrong key.
  const params = new URL(req.url).searchParams;
  const slug = slugify(params.get("shortName") || params.get("name") || "");
  if (slug.length < 2) {
    return Response.json({ taken: false, slug }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const taken = await isClubSlugTaken(getDb(), slug);
    return Response.json({ taken, slug }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    // Never block the form on a check failure; POST remains authoritative.
    return Response.json({ taken: false, slug, degraded: true }, { headers: { "Cache-Control": "no-store" } });
  }
}
