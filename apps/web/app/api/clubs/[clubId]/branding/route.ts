/** Persist real branding references for the club. No public CMS expansion. */
import { and, eq } from "drizzle-orm";
import {
  clubs,
  getDb,
  mediaAssets,
  updateClubDraft,
  writeAuditLog,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { validateBranding } from "../../../../../lib/onboarding-validation";

export const dynamic = "force-dynamic";
interface RouteParams { params: { clubId: string } }

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    let body: unknown;
    try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
    const parsed = validateBranding(body);
    if (!parsed.ok) return Response.json({ error: "invalid_request", fields: parsed.errors }, { status: 400 });
    const supplied = body as Record<string, unknown>;
    const db = getDb();
    const assetIds = [parsed.value.faviconAssetId, parsed.value.coverAssetId].filter((id): id is string => Boolean(id));
    for (const id of assetIds) {
      const [asset] = await db
        .select({ id: mediaAssets.id })
        .from(mediaAssets)
        .where(and(eq(mediaAssets.id, id), eq(mediaAssets.clubId, clubId)))
        .limit(1);
      if (!asset) return Response.json({ error: "invalid_asset", message: "Branding assets must belong to this club." }, { status: 400 });
    }
    const [club] = await db.transaction(async (tx) => {
      const rows = await tx
        .update(clubs)
        .set({
          shortName: Object.hasOwn(supplied, "shortName") ? parsed.value.shortName : undefined,
          history: Object.hasOwn(supplied, "history") ? parsed.value.history : undefined,
          primaryColour: Object.hasOwn(supplied, "primaryColour") ? parsed.value.primaryColour : undefined,
          secondaryColour: Object.hasOwn(supplied, "secondaryColour") ? parsed.value.secondaryColour : undefined,
          logoUrl: Object.hasOwn(supplied, "logoUrl") ? parsed.value.logoUrl : undefined,
          coverImageUrl: Object.hasOwn(supplied, "coverImageUrl") ? parsed.value.coverImageUrl : undefined,
          faviconAssetId: Object.hasOwn(supplied, "faviconAssetId") ? parsed.value.faviconAssetId : undefined,
          coverAssetId: Object.hasOwn(supplied, "coverAssetId") ? parsed.value.coverAssetId : undefined,
          homeVenueId: Object.hasOwn(supplied, "homeVenueId") ? parsed.value.homeVenueId : undefined,
          socialProfiles: Object.hasOwn(supplied, "socialProfiles") ? parsed.value.socialProfiles : undefined,
          updatedAt: new Date(),
        })
        .where(eq(clubs.id, clubId))
        .returning();
      await writeAuditLog(tx, {
        actorUserId: user.id,
        clubId,
        action: "club.branding_updated",
        resourceType: "club",
        resourceId: clubId,
        newValues: parsed.value as Record<string, unknown>,
      });
      return rows;
    });
    await updateClubDraft(db, clubId, { branding: { saved: true } });
    return Response.json({ ok: true, clubId, branding: club });
  });
}
