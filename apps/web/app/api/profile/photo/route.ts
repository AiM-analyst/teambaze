import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { clubMemberships, getDb, mediaAssets, mediaPayloads, users } from "@teambaze/database";
import { getCurrentUser } from "../../../../lib/auth";
import { brandingObjectKey, MAX_IMAGE_BYTES, validateImage } from "../../../../lib/media-validation";

export const dynamic = "force-dynamic";

export async function POST(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "invalid_request", message: "Choose an image file." }, { status: 400 });
  if (file.size > MAX_IMAGE_BYTES) return Response.json({ error: "invalid_image", message: "Images must be 5 MB or smaller." }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const validated = validateImage({ type: file.type, size: file.size, bytes });
  if (!validated.ok) return Response.json({ error: "invalid_image", message: validated.message }, { status: 400 });
  const [membership] = await getDb().select({ clubId: clubMemberships.clubId }).from(clubMemberships).where(and(eq(clubMemberships.userId, session.user.id), eq(clubMemberships.membershipStatus, "active"))).limit(1);
  if (!membership) return Response.json({ error: "no_active_club", message: "Join a club before uploading a profile photo." }, { status: 409 });
  const id = randomUUID();
  const objectKey = brandingObjectKey(membership.clubId, "variant", id, validated.extension);
  const db = getDb();
  await db.transaction(async (tx) => {
    await tx.insert(mediaAssets).values({ id, clubId: membership.clubId, uploadedBy: session.user.id, storageProvider: "neon", objectKey, fileName: file.name.slice(0, 255), mimeType: validated.contentType, fileSize: file.size, visibility: "private" });
    await tx.insert(mediaPayloads).values({ assetId: id, bytes: Buffer.from(bytes) });
    await tx.update(users).set({ profileImageUrl: `/api/media/club/${id}`, updatedAt: new Date() }).where(eq(users.id, session.user.id));
  });
  return Response.json({ ok: true, profileImageUrl: `/api/media/club/${id}` }, { status: 201 });
}
