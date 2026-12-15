/** Club-scoped branding media library. All writes require club.manage. */
import { and, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb, mediaAssets, mediaPayloads, writeAuditLog } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";
import { brandingObjectKey, MAX_IMAGE_BYTES, validateImage, type BrandingPurpose } from "../../../../../lib/media-validation";

export const dynamic = "force-dynamic";
interface RouteParams { params: { clubId: string } }
const PURPOSES: readonly BrandingPurpose[] = ["logo", "variant", "cover", "favicon"];

export async function GET(req: Request, { params }: RouteParams): Promise<Response> {
  const website = new URL(req.url).searchParams.get("scope") === "website";
  return withClubAccess(params.clubId, [website ? "website.manage" : "club.manage"], async ({ clubId }) => {
    const rows = await getDb().select().from(mediaAssets).where(and(
      eq(mediaAssets.clubId, clubId),
      website ? eq(mediaAssets.visibility, "public") : undefined,
    )).orderBy(desc(mediaAssets.createdAt));
    const assets = website
      ? rows.filter((asset) => asset.mimeType?.startsWith("image/"))
        .map((asset) => ({ ...asset, url: `/api/media/club/${asset.id}` }))
      : rows;
    return Response.json({ ok: true, clubId, assets });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  const website = new URL(req.url).searchParams.get("scope") === "website";
  return withClubAccess(params.clubId, [website ? "website.manage" : "club.manage"], async ({ clubId, user }) => {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ error: "invalid_request", message: "Upload must be multipart form data." }, { status: 400 });
    const file = form.get("file");
    const purpose = String(form.get("purpose") ?? "");
    if (!(file instanceof File)) return Response.json({ error: "invalid_request", message: "An image file is required." }, { status: 400 });
    if (!PURPOSES.includes(purpose as BrandingPurpose) || (website && purpose !== "cover")) {
      return Response.json({ error: "invalid_request", message: "Unknown branding purpose." }, { status: 400 });
    }
    if (file.size > MAX_IMAGE_BYTES) return Response.json({ error: "invalid_image", message: "Images must be 5 MB or smaller." }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateImage({ type: file.type, size: file.size, bytes });
    if (!validated.ok) return Response.json({ error: "invalid_image", message: validated.message }, { status: 400 });
    const id = randomUUID();
    const objectKey = brandingObjectKey(clubId, purpose as BrandingPurpose, id, validated.extension);
    const db = getDb();
    const asset = await db.transaction(async (tx) => {
      const rows = await tx.insert(mediaAssets).values({
        id,
        clubId,
        uploadedBy: user.id,
        storageProvider: "neon",
        objectKey,
        fileName: file.name.slice(0, 255),
        mimeType: validated.contentType,
        fileSize: file.size,
        visibility: "public",
      }).returning();
      await tx.insert(mediaPayloads).values({ assetId: id, bytes: Buffer.from(bytes) });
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
    return Response.json({ ok: true, clubId, asset: { ...asset, url: `/api/media/club/${id}` } }, { status: 201 });
  });
}
