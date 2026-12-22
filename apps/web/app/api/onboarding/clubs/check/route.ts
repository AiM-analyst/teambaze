/**
 * Live duplicate club-name and short-name check for the identity form.
 *
 * Advisory only: the POST /api/onboarding/clubs handler still enforces the
 * name/short-name checks and the unique slug constraint remain authoritative.
 * This endpoint exists so
 * the form can warn while the user types instead of after a failed submit.
 */
import { getDb, isClubSlugTaken } from "@teambaze/database";
import { getCurrentUser } from "../../../../../lib/auth";
import { slugify } from "../../../../../lib/onboarding-validation";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const nameSlug = slugify(params.get("name") || "");
  const shortNameInput = params.get("shortName") || "";
  const shortNameSlug = slugify(shortNameInput || params.get("name") || "");
  if (nameSlug.length < 2 && shortNameSlug.length < 2) {
    return Response.json(
      { taken: false, nameTaken: false, shortNameTaken: false, nameSlug, shortNameSlug },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const [nameTaken, shortNameTaken] = await Promise.all([
      nameSlug.length >= 2 ? isClubSlugTaken(db, nameSlug) : Promise.resolve(false),
      shortNameSlug.length >= 2 ? isClubSlugTaken(db, shortNameSlug) : Promise.resolve(false),
    ]);
    return Response.json(
      { taken: nameTaken || shortNameTaken, nameTaken, shortNameTaken, nameSlug, shortNameSlug },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Never block the form on a check failure; POST remains authoritative.
    return Response.json(
      { taken: false, nameTaken: false, shortNameTaken: false, nameSlug, shortNameSlug, degraded: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
