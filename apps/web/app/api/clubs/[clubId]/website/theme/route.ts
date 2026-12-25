/**
 * PUT /api/clubs/:clubId/website/theme
 *
 * Body: colours, typography and header presentation options.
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
const HEADER_STYLES = ["classic", "compact", "minimal"] as const;
const HEADER_ALIGNMENTS = ["left", "center", "right"] as const;
const HEADER_LOGO_SHAPES = ["square", "rounded", "circle"] as const;
const HOMEPAGE_TEMPLATES = ["editorial", "classic"] as const;

export async function PUT(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["website.manage"], async ({ clubId, user }) => {
    const body = await readJsonBody(req);
    if (!body.ok) return body.response;
    const raw = (body.value ?? {}) as Record<string, unknown>;

    const errors: Array<{ field: string; message: string }> = [];
    for (const field of ["primaryColour", "secondaryColour", "accentColour", "headerBackgroundColour", "headerTextColour"] as const) {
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
    if (raw.headerStyle !== undefined && !(HEADER_STYLES as readonly string[]).includes(String(raw.headerStyle))) {
      errors.push({ field: "headerStyle", message: "Choose classic, compact or minimal." });
    }
    if (raw.headerAlignment !== undefined && !(HEADER_ALIGNMENTS as readonly string[]).includes(String(raw.headerAlignment))) {
      errors.push({ field: "headerAlignment", message: "Choose left, centre or right." });
    }
    if (raw.headerLogoShape !== undefined && !(HEADER_LOGO_SHAPES as readonly string[]).includes(String(raw.headerLogoShape))) {
      errors.push({ field: "headerLogoShape", message: "Choose square, rounded or circle." });
    }
    if (raw.homepageTemplate !== undefined && !(HOMEPAGE_TEMPLATES as readonly string[]).includes(String(raw.homepageTemplate))) {
      errors.push({ field: "homepageTemplate", message: "Choose editorial or classic." });
    }
    for (const field of ["headerTitle", "headerTagline"] as const) {
      if (raw[field] !== undefined && raw[field] !== null && typeof raw[field] !== "string") {
        errors.push({ field, message: "Header text must be a string." });
      }
    }
    for (const field of ["headerShowUtility", "headerShowNavigation", "headerShowJoin"] as const) {
      if (raw[field] !== undefined && typeof raw[field] !== "boolean") {
        errors.push({ field, message: "Choose whether this header element is shown." });
      }
    }
    for (const [field, max] of [["headerLinks", 4], ["headerSponsors", 4], ["footerAffiliations", 100]] as const) {
      if (raw[field] !== undefined && (!Array.isArray(raw[field]) || raw[field].length > max)) {
        errors.push({ field, message: `${field} must contain no more than ${max} entries.` });
      }
    }
    if (raw.homepageModules !== undefined &&
      (typeof raw.homepageModules !== "object" || raw.homepageModules === null || Array.isArray(raw.homepageModules))) {
      errors.push({ field: "homepageModules", message: "Homepage modules must be a settings object." });
    } else if (raw.homepageModules && typeof raw.homepageModules === "object") {
      for (const field of ["featuredContent", "mainContent", "matches", "leagueTable", "events", "photos", "videos"] as const) {
        const value = (raw.homepageModules as Record<string, unknown>)[field];
        if (value !== undefined && typeof value !== "boolean") {
          errors.push({ field: `homepageModules.${field}`, message: "Choose whether this homepage module is shown." });
        }
      }
    }
    if (raw.leagueBanner !== undefined && raw.leagueBanner !== null &&
      (typeof raw.leagueBanner !== "object" || Array.isArray(raw.leagueBanner))) {
      errors.push({ field: "leagueBanner", message: "Choose a league banner or no banner." });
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
