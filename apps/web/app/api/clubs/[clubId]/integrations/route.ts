/**
 * GET /api/clubs/:clubId/integrations — honest configuration status.
 *
 * Returns only booleans and env-var NAMES, never values. Gated on
 * `club.manage` because it describes the club's own setup.
 */
import { disconnectClubIntegration, getClubIntegration, getDb, saveClubIntegration } from "@teambaze/database";
import { maskSecret, sealSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { withClubAccess } from "../../../../../lib/club-route";
import { invalidFields, readJsonBody } from "../../../../../lib/club-write-http";
import { allIntegrationStatuses } from "../../../../../lib/integrations";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const [openai, playcricket] = await Promise.all([
      getClubIntegration(getDb(), clubId, "openai"),
      getClubIntegration(getDb(), clubId, "playcricket"),
    ]);
    return Response.json({ ok: true, clubId, integrations: allIntegrationStatuses(), connections: { openai, playcricket } });
  });
}

export async function PUT(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;
    const provider = typeof raw.provider === "string" ? raw.provider.trim().toLowerCase() : "";
    const secret = typeof raw.secret === "string" ? raw.secret.trim() : "";
    const config = raw.config && typeof raw.config === "object" ? raw.config as Record<string, unknown> : {};
    const errors: Array<{ field: string; message: string }> = [];
    if (!["openai", "playcricket"].includes(provider)) errors.push({ field: "provider", message: "Choose OpenAI or PlayCricket." });
    if (!secret) errors.push({ field: "secret", message: "Paste the credential you want to connect." });
    if (provider === "openai" && !/^sk[-_]/i.test(secret)) errors.push({ field: "secret", message: "That does not look like an OpenAI API key." });
    const playClubId = typeof config.clubId === "string" ? config.clubId.trim() : "";
    if (provider === "playcricket" && !playClubId) errors.push({ field: "clubId", message: "Enter the PlayCricket club ID." });
    if (errors.length) return invalidFields(errors);
    const keyring = secretKeyringFromEnv();
    if (!keyring) return Response.json({ error: "secrets_unavailable", message: "Secure credential storage is not configured on this deployment." }, { status: 503 });
    await saveClubIntegration(getDb(), {
      clubId,
      provider,
      secretSealed: sealSecret(`${provider}:secret:${clubId}`, secret, keyring),
      config: provider === "playcricket" ? { clubId: playClubId } : {},
      connectedBy: user.id,
    });
    return Response.json({ ok: true, provider, keyHint: maskSecret(secret), connection: await getClubIntegration(getDb(), clubId, provider) });
  });
}

export async function DELETE(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const provider = new URL(req.url).searchParams.get("provider")?.trim().toLowerCase() ?? "";
    if (!["openai", "playcricket"].includes(provider)) return Response.json({ error: "invalid_request", message: "Choose an integration to disconnect." }, { status: 400 });
    await disconnectClubIntegration(getDb(), clubId, provider);
    return Response.json({ ok: true, provider });
  });
}
