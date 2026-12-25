import { apiFetch, type ApiResult } from "./member-api";

const base = (clubId: string, path: string) =>
  `/api/clubs/${encodeURIComponent(clubId)}${path}`;

export interface MembershipField {
  id: string;
  key: string;
  label: string;
  type: "text" | "date" | "select" | "checkbox";
  required: boolean;
  enabled: boolean;
  system?: boolean;
  options?: string[];
}

export interface MembershipGroup {
  id: string;
  name: string;
  description: string;
  colour: string;
}

export interface MembershipSettings {
  fields: MembershipField[];
  groups: MembershipGroup[];
  registration: {
    enabled: boolean;
    requireApproval: boolean;
    intro: string;
    roles: string[];
  };
}

export interface MembershipRequest {
  id: string;
  membershipId: string | null;
  name: string;
  email: string | null;
  type: string;
  status: string;
  createdAt: string;
  registrationType: string | null;
}

export const membershipApi = {
  settings: (clubId: string) =>
    apiFetch<{ ok: true; settings: MembershipSettings }>(base(clubId, "/membership-settings")),
  saveSettings: (clubId: string, settings: Partial<MembershipSettings>) =>
    apiFetch<{ ok: true; settings: MembershipSettings }>(base(clubId, "/membership-settings"), {
      method: "PATCH",
      body: JSON.stringify(settings),
    }),
  requests: (clubId: string) =>
    apiFetch<{ ok: true; requests: MembershipRequest[] }>(base(clubId, "/membership-requests")),
  exportUrl: (clubId: string, format: "csv" | "json" = "csv") =>
    base(clubId, `/members/export?format=${format}`),
};

export type MembershipApiResult<T> = ApiResult<T>;
