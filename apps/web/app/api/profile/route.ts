import { eq } from "drizzle-orm";
import { getDb, users } from "@teambaze/database";
import { getCurrentUser } from "../../../lib/auth";

export const dynamic = "force-dynamic";

const clean = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, max) : "";

function validImageUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/api/media/")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export async function GET(): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  return Response.json({ ok: true, profile: {
    firstName: session.user.firstName ?? "",
    lastName: session.user.lastName ?? "",
    displayName: session.user.displayName ?? "",
    profileImageUrl: session.user.profileImageUrl ?? "",
    email: session.user.email,
  } });
}

export async function PATCH(req: Request): Promise<Response> {
  const session = await getCurrentUser();
  if (!session) return Response.json({ error: "unauthenticated" }, { status: 401 });
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || Array.isArray(body)) return Response.json({ error: "invalid_request", message: "Send a JSON object." }, { status: 400 });
  const firstName = clean(body.firstName, 100);
  const lastName = clean(body.lastName, 100);
  const displayName = clean(body.displayName, 200) || [firstName, lastName].filter(Boolean).join(" ");
  const profileImageUrl = clean(body.profileImageUrl, 2048);
  if (!displayName) return Response.json({ error: "invalid_request", message: "Add a display name." }, { status: 400 });
  if (!validImageUrl(profileImageUrl)) return Response.json({ error: "invalid_request", message: "Use an http(s) image URL or a saved TeamBaze media URL." }, { status: 400 });
  const [updated] = await getDb().update(users).set({ firstName: firstName || null, lastName: lastName || null, displayName, profileImageUrl: profileImageUrl || null, updatedAt: new Date() }).where(eq(users.id, session.user.id)).returning({ id: users.id, firstName: users.firstName, lastName: users.lastName, displayName: users.displayName, profileImageUrl: users.profileImageUrl, email: users.email });
  return Response.json({ ok: true, profile: updated });
}
