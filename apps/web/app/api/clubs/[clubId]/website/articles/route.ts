import { createWebsiteArticle, getDb, listWebsiteArticles, updateWebsiteArticle } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

type Context = { params: { clubId: string } };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers = { "Cache-Control": "private, no-store" };

function readContent(value: unknown) {
  const raw = (value ?? {}) as Record<string, unknown>;
  function field(key: string, limit: number) {
    return typeof raw[key] === "string" ? raw[key].trim().slice(0, limit) : "";
  }
  const title = field("title", 200);
  return title ? { title, summary: field("summary", 400), body: field("body", 20000) } : null;
}

function invalid() {
  return Response.json({ error: "invalid_request" }, { status: 400, headers });
}

export async function GET(_req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId }) => {
    const articles = await listWebsiteArticles(getDb(), clubId);
    return Response.json({ articles }, { headers });
  });
}

export async function POST(req: Request, { params }: Context) {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const parsed = await readJsonBody(req);
    if (!parsed.ok) return parsed.response;
    const content = readContent(parsed.value);
    if (!content) return invalid();
    const result = await createWebsiteArticle(getDb(), { clubId, actorUserId: user.id, content });
    return Response.json(result, { status: result.ok ? 201 : 409, headers });
  });
}

export async function PATCH(req: Request, { params }: Context) {
  const parsed = await readJsonBody(req);
  if (!parsed.ok) return parsed.response;
  const { articleId, action } = (parsed.value ?? {}) as { articleId?: unknown; action?: unknown };
  if (typeof articleId !== "string" || !uuid.test(articleId)) return invalid();
  if (action !== "save" && action !== "publish" && action !== "unpublish") return invalid();

  const content = action === "save" ? readContent(parsed.value) : null;
  if (action === "save" && !content) return invalid();
  const change = content ? { action: "save" as const, content } : { action: action as "publish" | "unpublish" };
  return withClubAccess(params.clubId, [content ? "website.manage" : "website.publish"], async ({ clubId, user }) => {
    const result = await updateWebsiteArticle(getDb(), { clubId, articleId, actorUserId: user.id, change });
    return Response.json(result, { status: result.ok ? 200 : result.code === "not_found" ? 404 : 400, headers });
  });
}
