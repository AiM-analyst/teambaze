/**
 * PUT /api/clubs/:clubId/website/theme
 *
 * Body: { primaryColour?, secondaryColour?, accentColour?, fontFamily?,
 *         layoutWidth?, showPoweredBy? }
 *
 * Colours are validated as hex and the font is capped to a known list, so a
 * stored theme can never inject CSS into the public site.
 */
import { getDb, saveWebsiteTheme } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { readJsonBody } from "../../../../../../lib/club-write-http";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

const HEX_RE = /^#[0-9a-fA-F]{3,8}$/;
const FONTS = ["system", "serif", "sans", "mono"] as const;

export async function PUT(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const errors: Array<{ field: string; message: string }> = [];
    for (const field of ["primaryColour", "secondaryColour", "accentColour"] as const) {
      const value = raw[field];
      if (value === undefined || value === null || value === "") continue;
      if (typeof value !== "string" || !HEX_RE.test(value.trim())) {
        errors.push({ field, message: "Use a hex colour such as #0b3d2e." });
      }
    }
    if (raw.fontFamily !== undefined && raw.fontFamily !== null && raw.fontFamily !== "") {
      if (typeof raw.fontFamily !== "string" || !(FONTS as readonly string[]).includes(raw.fontFamily)) {
        errors.push({ field: "fontFamily", message: "Choose one of the available fonts." });
      }
    }
    if (raw.layoutWidth !== undefined) {
      if (!["narrow", "standard", "wide"].includes(String(raw.layoutWidth))) {
        errors.push({ field: "layoutWidth", message: "Choose narrow, standard or wide." });
      }
    }
    if (errors.length) {
      return Response.json(
        { error: "invalid_request", message: errors[0]!.message, fields: errors },
        { status: 400 },
      );
    }

    const result = await saveWebsiteTheme(getDb(), {
      clubId,
      actorUserId: user.id,
      theme: raw,
    });
    return Response.json({ ok: true, clubId, theme: result.theme });
  });
}