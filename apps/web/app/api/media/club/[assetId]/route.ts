/** Authorised media retrieval for club/private assets and R2 objects. */
import { and, eq } from "drizzle-orm";
import { getDb, mediaAssets, mediaPayloads } from "@teambaze/database";
import { getStorageAdapter } from "@teambaze/storage";
import { getCurrentUser, requireClubAccess } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";
interface RouteParams { params: { assetId: string } }

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
 if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.assetId)) {
   return new Response("Not found", { status: 404 });
 }
 const [asset] = await getDb().select().from(mediaAssets).where(eq(mediaAssets.id, params.assetId)).limit(1);
 if (!asset?.clubId) return new Response("Not found", { status: 404 });
 if (asset.visibility !== "public") {
 const session = await getCurrentUser();
 if (!session) return new Response("Not found", { status: 404 });
 try { await requireClubAccess(asset.clubId); } catch { return new Response("Not found", { status: 404 }); }
 }
 if (asset.storageProvider === "neon") {
   const [payload] = await getDb().select({ bytes: mediaPayloads.bytes }).from(mediaPayloads)
     .innerJoin(mediaAssets, eq(mediaAssets.id, mediaPayloads.assetId))
     .where(and(eq(mediaPayloads.assetId, asset.id), eq(mediaAssets.objectKey, asset.objectKey))).limit(1);
   if (!payload) return new Response("Not found", { status: 404 });
   return new Response(new Uint8Array(payload.bytes), { headers: {
     "Content-Type": asset.mimeType ?? "application/octet-stream",
     "Cache-Control": "private, no-cache",
     "X-Content-Type-Options": "nosniff",
   } });
 }
 const stored = await Promise.resolve().then(() => getStorageAdapter(asset.storageProvider).get(asset.objectKey)).catch(() => null);
 if (!stored) return new Response("Not found", { status: 404 });
 return new Response(stored.body as BodyInit, { headers: { "Content-Type": stored.contentType, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
