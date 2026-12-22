/** Pure validation helpers for real onboarding forms. */
import { ORGANISATION_TYPES, type OrganisationType } from "@teambaze/database";
import { dialCodeForCountry, phoneMatchesCountry } from "./regions";

export interface FieldError { field: string; message: string }
export type Validation<T> = { ok: true; value: T } | { ok: false; errors: FieldError[] };

const clean = (v: unknown, max: number): string =>
  typeof v === "string" ? v.replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "";

export function slugify(value: string): string {
  return value.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_-]+/g, "-").replace(/^-|-$/g, "").slice(0, 90);
}

export function validateClubCreate(body: unknown): Validation<{
  name: string; organisationType: OrganisationType; shortName: string | null; description: string | null; history: string | null;
  contactEmail: string | null; contactPhone: string | null; websiteUrl: string | null; address: string | null; city: string | null;
  state: string | null; country: string | null; timezone: string; currency: string; homeVenueName: string | null;
}> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, errors: [{ field: "", message: "Request body must be a JSON object." }] };
  const b = body as Record<string, unknown>;
  const errors: FieldError[] = [];
  const name = clean(b.name, 200);
  if (name.length < 2) errors.push({ field: "name", message: "Enter a club name of at least 2 characters." });
  const org = clean(b.organisationType, 32);
  if (!ORGANISATION_TYPES.includes(org as OrganisationType)) errors.push({ field: "organisationType", message: "Choose a valid organisation type." });
  const timezone = clean(b.timezone, 64) || "Europe/London";
  try { new Intl.DateTimeFormat("en-GB", { timeZone: timezone }); } catch { errors.push({ field: "timezone", message: "Choose a valid time zone." }); }
  const currency = clean(b.currency, 3).toUpperCase();
  if (!currency) errors.push({ field: "currency", message: "Choose a currency." });
  else if (!/^[A-Z]{3}$/.test(currency)) errors.push({ field: "currency", message: "Currency must be a three-letter code." });
  const contactEmail = clean(b.contactEmail, 255);
  if (!contactEmail) errors.push({ field: "contactEmail", message: "Enter a contact email." });
  else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail)) errors.push({ field: "contactEmail", message: "Enter a valid contact email." });
  const country = clean(b.country, 2).toUpperCase();
  if (!country) errors.push({ field: "country", message: "Choose a country." });
  else if (!/^[A-Z]{2}$/.test(country)) errors.push({ field: "country", message: "Country must be a two-letter code." });
  const contactPhone = clean(b.contactPhone, 32);
  if (!contactPhone) errors.push({ field: "contactPhone", message: "Enter a contact phone number." });
  else if (!/^\+\d[\d\s().-]{6,30}$/.test(contactPhone)) errors.push({ field: "contactPhone", message: "Use an international phone number, including the country code." });
  else if (country && dialCodeForCountry(country) && !phoneMatchesCountry(contactPhone, country)) {
    errors.push({ field: "contactPhone", message: `Phone number must use the ${dialCodeForCountry(country)} country code.` });
  }
  const address = clean(b.address, 500);
  if (!address) errors.push({ field: "address", message: "Enter a street or ground address." });
  const state = clean(b.state, 120);
  if (!state) errors.push({ field: "state", message: "Choose or enter a state, province, or region." });
  const city = clean(b.city, 120);
  if (!city) errors.push({ field: "city", message: "Choose or enter a city." });
  const description = clean(b.description, 5000);
  if (!description) errors.push({ field: "description", message: "Add a short club description." });
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: {
    name, organisationType: org as OrganisationType, shortName: clean(b.shortName, 64) || null,
    description, history: clean(b.history, 5000) || null,
    contactEmail, contactPhone,
    websiteUrl: clean(b.websiteUrl, 2048) || null, address: clean(b.address, 500) || null,
    city, state, country,
    timezone, currency, homeVenueName: clean(b.homeVenueName, 200) || `${name} Home Ground`,
  } };
}

export function validateTeamCreate(body: unknown): Validation<{ name: string; slug: string; ageGroup: string | null }> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, errors: [{ field: "", message: "Request body must be a JSON object." }] };
  const b = body as Record<string, unknown>;
  const name = clean(b.name, 200);
  const slug = slugify(clean(b.slug || b.name, 120));
  const errors: FieldError[] = [];
  if (name.length < 2) errors.push({ field: "name", message: "Enter a team name of at least 2 characters." });
  if (slug.length < 2) errors.push({ field: "slug", message: "Enter a valid team slug." });
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { name, slug, ageGroup: clean(b.ageGroup, 64) || null } };
}

export const INVITABLE_ROLES = ["club_admin", "coach", "team_manager", "finance_officer", "webmaster", "general_member"] as const;

export function validateInvitation(body: unknown): Validation<{ email: string; intendedRole: string }> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, errors: [{ field: "", message: "Request body must be a JSON object." }] };
  const b = body as Record<string, unknown>;
  const email = clean(b.email, 255).toLowerCase();
  const intendedRole = clean(b.intendedRole, 64);
  const errors: FieldError[] = [];
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errors.push({ field: "email", message: "Enter a valid email address." });
  if (!(INVITABLE_ROLES as readonly string[]).includes(intendedRole)) errors.push({ field: "intendedRole", message: "Choose an assignable staff role." });
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { email, intendedRole } };
}

export function validateBranding(body: unknown): Validation<{
  shortName: string | null; history: string | null; primaryColour: string | null; secondaryColour: string | null;
  logoUrl: string | null; coverImageUrl: string | null; faviconAssetId: string | null; coverAssetId: string | null;
  homeVenueId: string | null; socialProfiles: Record<string, string>;
}> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, errors: [{ field: "", message: "Request body must be a JSON object." }] };
  const b = body as Record<string, unknown>;
  const errors: FieldError[] = [];
  const colour = (field: string): string | null => {
    const v = clean(b[field], 9);
    if (v && !/^#[0-9a-fA-F]{6}$/.test(v)) errors.push({ field, message: "Use a hex colour such as #0B1220." });
    return v || null;
  };
  const uuid = (field: string): string | null => {
    const v = clean(b[field], 36);
    if (v && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) errors.push({ field, message: "Choose a valid saved asset." });
    return v || null;
  };
  const url = (field: string): string | null => {
    const v = clean(b[field], 2048);
    if (v && !/^https?:\/\//i.test(v) && !v.startsWith("/api/media/")) errors.push({ field, message: "Use an http(s) URL or a saved club media URL." });
    return v || null;
  };
  const profilesRaw = b.socialProfiles;
  const profiles: Record<string, string> = {};
  if (profilesRaw && typeof profilesRaw === "object" && !Array.isArray(profilesRaw)) {
    for (const [key, value] of Object.entries(profilesRaw as Record<string, unknown>)) {
      const allowed = ["website", "facebook", "instagram", "x", "youtube", "linkedin"];
      if (!allowed.includes(key) || typeof value !== "string") continue;
      const v = clean(value, 2048);
      if (v && /^https?:\/\//i.test(v)) profiles[key] = v;
    }
  }
  const value = {
    shortName: clean(b.shortName, 64) || null, history: clean(b.history, 5000) || null,
    primaryColour: colour("primaryColour"), secondaryColour: colour("secondaryColour"),
    logoUrl: url("logoUrl"), coverImageUrl: url("coverImageUrl"), faviconAssetId: uuid("faviconAssetId"),
    coverAssetId: uuid("coverAssetId"), homeVenueId: uuid("homeVenueId"), socialProfiles: profiles,
  };
  if (errors.length) return { ok: false, errors };
  return { ok: true, value };
}
