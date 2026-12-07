/** Club-scoped branding media library. All writes require club.manage. */
import { desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, mediaAssets, writeAuditLog } from "@teambaze/database";
import { getStorageAdapter } from "@teambaze/storage";
import { withClubAccess } from "../../../../../lib/club-route";
import { brandingObjectKey, validateImage, type BrandingPurpose } from "../../../../../lib/media-validation";

export const dynamic = "force-dynamic";
interface RouteParams { params: { clubId: string } }
const PURPOSES: readonly BrandingPurpose[] = ["logo", "variant", "cover", "favicon"];

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const rows = await getDb().select().from(mediaAssets).where(eq(mediaAssets.clubId, clubId)).orderBy(desc(mediaAssets.createdAt));
    return Response.json({ ok: true, clubId, assets: rows });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ error: "invalid_request", message: "Upload must be multipart form data." }, { status: 400 });
    const file = form.get("file");
    const purpose = String(form.get("purpose") ?? "");
    if (!(file instanceof File)) return Response.json({ error: "invalid_request", message: "An image file is required." }, { status: 400 });
    if (!PURPOSES.includes(purpose as BrandingPurpose)) {
      return Response.json({ error: "invalid_request", message: "Unknown branding purpose." }, { status: 400 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateImage({ type: file.type, size: file.size, bytes });
    if (!validated.ok) return Response.json({ error: "invalid_image", message: validated.message }, { status: 400 });
    const id = randomUUID();
    const objectKey = brandingObjectKey(clubId, purpose as BrandingPurpose, id, validated.extension);
    const adapter = getStorageAdapter();
    const stored = await adapter.put(objectKey, bytes, validated.contentType);
    const db = getDb();
    let asset;
    try {
      asset = await db.transaction(async (tx) => {
      const rows = await tx.insert(mediaAssets).values({
        id,
        clubId,
        uploadedBy: user.id,
        storageProvider: adapter.provider,
        objectKey,
        fileName: file.name.slice(0, 255),
        mimeType: validated.contentType,
        fileSize: file.size,
        visibility: "public",
      }).returning();
      await writeAuditLog(tx, {
        actorUserId: user.id,
        clubId,
        action: "branding.asset_uploaded",
        resourceType: "media_asset",
        resourceId: id,
        metadata: { purpose, objectKey },
      });
        return rows[0];
      });
    } catch (error) {
      await adapter.delete(objectKey);
      throw error;
    }
    return Response.json({ ok: true, clubId, asset: { ...asset, url: stored.url } }, { status: 201 });
  });
}
