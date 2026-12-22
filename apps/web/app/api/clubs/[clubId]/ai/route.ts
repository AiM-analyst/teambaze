/** Permission-aware Club AI endpoint using the club's sealed OpenAI key. */
import { getClubDashboardData, getClubIntegrationSecret, getDb } from "@teambaze/database";
import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

interface RouteParams { params: { clubId: string } }

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    let body: { prompt?: string };
    try { body = await req.json() as { prompt?: string }; } catch { return Response.json({ error: "invalid_request", message: "Request body must be valid JSON." }, { status: 400 }); }
    const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 2000) : "";
    if (!prompt) return Response.json({ error: "invalid_request", message: "Ask a question first." }, { status: 400 });
    const integration = await getClubIntegrationSecret(getDb(), clubId, "openai");
    const keyring = secretKeyringFromEnv();
    if (!integration || !keyring) return Response.json({ error: "not_configured", message: "Connect an OpenAI key in Settings → Integrations first." }, { status: 409 });
    let apiKey: string;
    try { apiKey = openSecret(`openai:secret:${clubId}`, integration.secretSealed, keyring); } catch { return Response.json({ error: "secret_unavailable", message: "The saved OpenAI credential could not be opened safely." }, { status: 503 }); }

    const dashboard = await getClubDashboardData(getDb(), clubId);
    const context = JSON.stringify({ summary: dashboard.summary, recentRegistrations: dashboard.registrations.map((r) => ({ name: r.name, status: r.status })), recentActivity: dashboard.activity.map((a) => ({ action: a.action, actor: a.actorName })) });
    const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: process.env.OPENAI_MODEL ?? "gpt-4o-mini", temperature: 0.2, messages: [
        { role: "system", content: "You are TeamBaze club operations assistant. Use only the supplied club summary. Do not invent records, expose secrets, or make changes. If the summary is insufficient, say so." },
        { role: "user", content: `Club summary: ${context}\n\nQuestion: ${prompt}` },
      ] }),
    });
    const data = await upstream.json().catch(() => ({})) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } };
    if (!upstream.ok) return Response.json({ error: "provider_error", message: data.error?.message ?? "OpenAI could not answer right now." }, { status: upstream.status === 401 ? 502 : 503 });
    return Response.json({ ok: true, answer: data.choices?.[0]?.message?.content ?? "I could not produce an answer for that question." });
  });
}
