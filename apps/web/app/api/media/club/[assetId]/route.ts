/** Authorised media retrieval for club/private assets and R2 objects. */
import { eq } from "drizzle-orm";
import { getDb, mediaAssets } from "@teambaze/database";
import { getStorageAdapter } from "@teambaze/storage";
import { getCurrentUser, requireClubAccess } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";
interface RouteParams { params: { assetId: string } }

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
 const [asset] = await getDb().select().from(mediaAssets).where(eq(mediaAssets.id, params.assetId)).limit(1);
 if (!asset?.clubId) return new Response("Not found", { status: 404 });
 if (asset.visibility !== "public") {
 const session = await getCurrentUser();
 if (!session) return new Response("Not found", { status: 404 });
 try { await requireClubAccess(asset.clubId); } catch { return new Response("Not found", { status: 404 }); }
 }
 const stored = await getStorageAdapter().get(asset.objectKey);
 if (!stored) return new Response("Not found", { status: 404 });
 return new Response(stored.body as BodyInit, { headers: { "Content-Type": stored.contentType, "Cache-Control": "private, max-age=3600" } });
}
