import { eq } from "drizzle-orm";
import { clubs, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../lib/club-route";

export const dynamic = "force-dynamic";

type Field = {
  id: string;
  key: string;
  label: string;
  type: "text" | "date" | "select" | "checkbox";
  required: boolean;
  enabled: boolean;
  system?: boolean;
  options?: string[];
};

type Group = { id: string; name: string; description: string; colour: string };

export type MembershipSettings = {
  fields: Field[];
  groups: Group[];
  registration: {
    enabled: boolean;
    requireApproval: boolean;
    intro: string;
    roles: string[];
  };
};

const DEFAULT_SETTINGS: MembershipSettings = {
  fields: [
    { id: "name", key: "name", label: "Name", type: "text", required: true, enabled: true, system: true },
    { id: "gender", key: "gender", label: "Gender", type: "select", required: false, enabled: true, system: true, options: ["Female", "Male", "Non-binary", "Prefer not to say"] },
    { id: "date-of-birth", key: "dateOfBirth", label: "Date of birth", type: "date", required: false, enabled: true, system: true },
    { id: "email", key: "email", label: "Email address", type: "text", required: true, enabled: true, system: true },
    { id: "address", key: "address", label: "Address", type: "text", required: false, enabled: true, system: true },
  ],
  groups: [],
  registration: {
    enabled: true,
    requireApproval: true,
    intro: "Complete this form to join the club. A club administrator will review your application before access is granted.",
    roles: ["Club member", "Player", "Coach", "Parent", "Team admin"],
  },
};

function mergeSettings(raw: unknown): MembershipSettings {
  const value = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const membership = value.membership && typeof value.membership === "object"
    ? value.membership as Record<string, unknown>
    : {};
  const fields = Array.isArray(membership.fields) ? membership.fields : DEFAULT_SETTINGS.fields;
  const groups = Array.isArray(membership.groups) ? membership.groups : DEFAULT_SETTINGS.groups;
  const registration = membership.registration && typeof membership.registration === "object"
    ? membership.registration as Record<string, unknown>
    : {};
  return {
    fields: fields as Field[],
    groups: groups as Group[],
    registration: {
      enabled: typeof registration.enabled === "boolean" ? registration.enabled : DEFAULT_SETTINGS.registration.enabled,
      requireApproval: typeof registration.requireApproval === "boolean" ? registration.requireApproval : DEFAULT_SETTINGS.registration.requireApproval,
      intro: typeof registration.intro === "string" ? registration.intro : DEFAULT_SETTINGS.registration.intro,
      roles: Array.isArray(registration.roles) ? registration.roles.filter((role): role is string => typeof role === "string") : DEFAULT_SETTINGS.registration.roles,
    },
  };
}

export async function GET(_request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["club.view"], async ({ clubId }) => {
    const [row] = await getDb().select({ onboardingDraft: clubs.onboardingDraft }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });
    return Response.json({ ok: true, clubId, settings: mergeSettings(row.onboardingDraft) });
  });
}

export async function PATCH(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["club.manage"], async ({ clubId }) => {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json({ error: "invalid_request", message: "Membership settings must be an object." }, { status: 400 });
    }
    const db = getDb();
    const [row] = await db.select({ onboardingDraft: clubs.onboardingDraft }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    if (!row) return Response.json({ error: "not_found" }, { status: 404 });
    const current = mergeSettings(row.onboardingDraft);
    const input = body as Partial<MembershipSettings>;
    const next: MembershipSettings = {
      fields: Array.isArray(input.fields) ? input.fields as Field[] : current.fields,
      groups: Array.isArray(input.groups) ? input.groups as Group[] : current.groups,
      registration: input.registration && typeof input.registration === "object"
        ? { ...current.registration, ...(input.registration as MembershipSettings["registration"]) }
        : current.registration,
    };
    const draft = row.onboardingDraft && typeof row.onboardingDraft === "object" ? row.onboardingDraft : {};
    await db.update(clubs).set({ onboardingDraft: { ...draft, membership: next }, updatedAt: new Date() }).where(eq(clubs.id, clubId));
    return Response.json({ ok: true, clubId, settings: next });
  });
}
