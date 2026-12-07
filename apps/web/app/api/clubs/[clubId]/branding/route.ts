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
          shortName: parsed.value.shortName,
          history: parsed.value.history,
          primaryColour: parsed.value.primaryColour,
          secondaryColour: parsed.value.secondaryColour,
          logoUrl: parsed.value.logoUrl,
          coverImageUrl: parsed.value.coverImageUrl,
          faviconAssetId: parsed.value.faviconAssetId,
          coverAssetId: parsed.value.coverAssetId,
          homeVenueId: parsed.value.homeVenueId,
          socialProfiles: parsed.value.socialProfiles,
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
