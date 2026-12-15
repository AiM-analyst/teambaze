/**
 * POST /api/public/:clubSlug/enquiry
 *
 * Public contact form. No session: the published site slug is the only
 * input, and a draft site cannot receive messages. Rate-limited per IP so a
 * bot cannot flood a club's inbox.
 */
import { createWebsiteEnquiry, getDb } from "@teambaze/database";
import { isValidEmail } from "@teambaze/auth";
import { dispatchEmail } from "../../../../../lib/email";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubSlug: string };
}

/** Simple in-process throttle: 5 messages per IP per 10 minutes. */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const hits = new Map<string, number[]>();
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);

function throttled(ip: string, now: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (throttled(ip, Date.now())) {
    return Response.json(
      { error: "rate_limited", message: "Too many messages. Try again later." },
      { status: 429 },
    );
  }

  let body: { name?: string; email?: string; message?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim();
  const message = (body.message ?? "").trim();

  const errors: Array<{ field: string; message: string }> = [];
  if (name.length < 2) errors.push({ field: "name", message: "Enter your name." });
  if (!isValidEmail(email)) errors.push({ field: "email", message: "Enter a valid email address." });
  if (message.length < 10) errors.push({ field: "message", message: "Tell us a little more." });
  if (errors.length) {
    return Response.json(
      { error: "invalid_request", message: errors[0]!.message, fields: errors },
      { status: 400 },
    );
  }

  const result = await createWebsiteEnquiry(getDb(), {
    clubSlug: params.clubSlug,
    name,
    email,
    message,
  });
  if (!result.ok) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  const clubMessage = {
    to: result.contactEmail ?? "",
    subject: `New enquiry for ${result.clubName}`,
    text: `A new website enquiry was received from ${name} (${email}).\n\n${message}\n\nReply directly to ${email}.`,
    html: `<p>A new website enquiry was received from <strong>${escapeHtml(name)}</strong> (${escapeHtml(email)}).</p><p>${escapeHtml(message).replace(/\n/g, "<br />")}</p><p>Reply directly to ${escapeHtml(email)}.</p>`,
  };
  if (result.contactEmail) {
    await dispatchEmail({ userId: null, to: result.contactEmail, message: clubMessage, eventKey: "website.enquiry.received" });
  }
  await dispatchEmail({
    userId: null,
    to: email,
    message: {
      to: email,
      subject: `We received your message for ${result.clubName}`,
      text: `Thanks ${name}. ${result.clubName} received your message and will respond to ${email}.`,
      html: `<p>Thanks ${escapeHtml(name)}. ${escapeHtml(result.clubName)} received your message and will respond to ${escapeHtml(email)}.</p>`,
    },
    eventKey: "website.enquiry.confirmation",
  });
  return Response.json({ ok: true }, { status: 201 });
}
