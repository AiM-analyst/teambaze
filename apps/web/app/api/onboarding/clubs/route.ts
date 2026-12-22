/** Create a real club tenant and its owner membership. */
import { createClubWithOwner, getDb, isClubSlugTaken, type OrganisationType } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";
import { ACTIVE_CLUB_COOKIE } from "../../../../lib/club-workspace";
import { slugify, validateClubCreate } from "../../../../lib/onboarding-validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  if (!session.user.emailVerifiedAt) return Response.json({ error: "email_unverified" }, { status: 403 });
  let body: unknown;
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
  const parsed = validateClubCreate(body);
  if (!parsed.ok) return Response.json({ error: "invalid_request", fields: parsed.errors }, { status: 400 });
  const nameSlug = slugify(parsed.value.name);
  const slug = slugify(parsed.value.shortName || parsed.value.name);
  if (slug.length < 2) return Response.json({ error: "invalid_request", message: "Choose a club name that can form a URL slug." }, { status: 400 });
  const db = getDb();
  const [nameTaken, shortNameTaken] = await Promise.all([
    isClubSlugTaken(db, nameSlug),
    isClubSlugTaken(db, slug),
  ]);
  if (nameTaken) {
    return Response.json({ error: "name_taken", message: "A club with this name already exists." }, { status: 409 });
  }
  if (shortNameTaken) {
    return Response.json({ error: "short_name_taken", message: "That short name is already in use. Choose another one." }, { status: 409 });
  }
  const result = await createClubWithOwner(db, {
    userId: session.user.id,
    ...parsed.value,
    slug,
    organisationType: parsed.value.organisationType as OrganisationType,
  });
  if (!result.ok) {
    const status = result.code === "slug_taken" ? 409 : 400;
    return Response.json({ error: result.code }, { status });
  }
  const parts = [`${ACTIVE_CLUB_COOKIE}=${result.value.club.id}`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=2592000"];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return Response.json(
    { ok: true, clubId: result.value.club.id, membershipId: result.value.membershipId },
    { headers: { "Set-Cookie": parts.join("; "), "Cache-Control": "no-store" } },
  );
}
