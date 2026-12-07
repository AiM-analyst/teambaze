/** Replace or remove a club-owned branding asset. */
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, mediaAssets, writeAuditLog } from "@teambaze/database";
import { getStorageAdapter } from "@teambaze/storage";
import { withClubAccess } from "../../../../../../lib/club-route";
import { brandingObjectKey, validateImage, type BrandingPurpose } from "../../../../../../lib/media-validation";

export const dynamic = "force-dynamic";
interface RouteParams { params: { clubId: string; assetId: string } }

export async function DELETE(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const db = getDb();
    const [asset] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.id, params.assetId), eq(mediaAssets.clubId, clubId))).limit(1);
    if (!asset) return Response.json({ error: "not_found" }, { status: 404 });
    await db.transaction(async (tx) => {
      await tx.delete(mediaAssets).where(eq(mediaAssets.id, asset.id));
      await writeAuditLog(tx, { actorUserId: user.id, clubId, action: "branding.asset_removed", resourceType: "media_asset", resourceId: asset.id });
    });
    try {
      await getStorageAdapter().delete(asset.objectKey);
    } catch (error) {
      // Restore the metadata so the object remains addressable and can be retried.
      await db.insert(mediaAssets).values(asset).onConflictDoNothing();
      throw error;
    }
    return Response.json({ ok: true });
  });
}

export async function PATCH(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const db = getDb();
    const [asset] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.id, params.assetId), eq(mediaAssets.clubId, clubId))).limit(1);
    if (!asset) return Response.json({ error: "not_found" }, { status: 404 });
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return Response.json({ error: "invalid_request", message: "An image file is required." }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateImage({ type: file.type, size: file.size, bytes });
    if (!validated.ok) return Response.json({ error: "invalid_image", message: validated.message }, { status: 400 });
    const purpose = asset.objectKey.includes("/variant/") ? "variant" : asset.objectKey.includes("/cover/") ? "cover" : asset.objectKey.includes("/favicon/") ? "favicon" : "logo";
    const objectKey = brandingObjectKey(clubId, purpose as BrandingPurpose, randomUUID(), validated.extension);
    const adapter = getStorageAdapter();
    const stored = await adapter.put(objectKey, bytes, validated.contentType);
    let updated;
    try {
      updated = await db.transaction(async (tx) => {
        const rows = await tx.update(mediaAssets).set({
          objectKey,
          storageProvider: adapter.provider,
          fileName: file.name.slice(0, 255),
          mimeType: validated.contentType,
          fileSize: file.size,
        }).where(eq(mediaAssets.id, asset.id)).returning();
        await writeAuditLog(tx, { actorUserId: user.id, clubId, action: "branding.asset_replaced", resourceType: "media_asset", resourceId: asset.id });
        return rows[0];
      });
    } catch (error) {
      await adapter.delete(objectKey);
      throw error;
    }
    await adapter.delete(asset.objectKey);
    return Response.json({ ok: true, asset: { ...updated, url: stored.url } });
  });
}
