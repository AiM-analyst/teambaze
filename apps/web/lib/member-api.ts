/**
 * Client-safe typed access to the existing member APIs.
 *
 * Every URL is built from the SERVER-PROVIDED clubId; a client never chooses
 * a tenant. Errors are normalised so components can show an honest message
 * without echoing raw server bodies.
 */
import type { MemberStatus, MemberType } from "./member-ui";

export interface MemberUser {
  id: string;
  displayName: string | null;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  /** Only present when the caller holds a PII-capable permission; else null. */
  email: string | null;
  emailMasked: string;
}

export interface Member {
  membershipId: string;
  membershipNumber: string;
  type: MemberType | string;
  status: MemberStatus;
  roles: string[];
  /** Under 18 — staff roles are not assignable. */
  junior: boolean;
  joinedAt: string | null;
  approvedAt: string | null;
  createdAt: string;
  user: MemberUser;
}

export interface MemberListParams {
  search?: string;
  status?: string;
  type?: string;
  offset?: number;
  limit?: number;
}

export interface MemberListResponse {
  ok: true;
  clubId: string;
  page: { limit: number; offset: number; total: number };
  members: Member[];
}

export interface MemberDetailResponse {
  ok: true;
  clubId: string;
  member: Member;
}

export interface RolesResponse {
  ok: true;
  roles: Array<{ key: string; name: string; scope: string }>;
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; message?: string; fields?: Array<{ field: string; message: string }>; details?: Record<string, unknown> };

export function memberListUrl(clubId: string, params: MemberListParams = {}): string {
  const url = new URL(`/api/clubs/${encodeURIComponent(clubId)}/members`, "http://local");
  if (params.search?.trim()) url.searchParams.set("q", params.search.trim());
  if (params.status) url.searchParams.set("status", params.status);
  if (params.type) url.searchParams.set("type", params.type);
  // The API takes an offset, not a page number; the workspace converts
  // its 1-based page into an offset before calling this helper.
  if (params.offset && params.offset > 0) url.searchParams.set("offset", String(params.offset));
  if (params.limit) url.searchParams.set("limit", String(params.limit));
  return url.pathname + url.search;
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: typeof body.error === "string" ? body.error : `http_${res.status}`,
        message: typeof body.message === "string" ? body.message : undefined,
        fields: Array.isArray(body.fields)
          ? (body.fields as Array<{ field: string; message: string }>)
          : undefined,
        details: body,
      };
    }
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, error: "network_error" };
  }
}

export const memberApi = {
  list: (clubId: string, params: MemberListParams) =>
    apiFetch<MemberListResponse>(memberListUrl(clubId, params)),

  detail: (clubId: string, membershipId: string) =>
    apiFetch<MemberDetailResponse>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}`,
    ),
  roleCatalog: (clubId: string, membershipId: string) =>
    apiFetch<RolesResponse>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}/roles`,
    ),

  create: (
    clubId: string,
    input: {
      email: string;
      membershipType?: MemberType | "";
      playerAge?: number | null;
      guardianUserId?: string | null;
    },
  ) =>
    apiFetch<{
      ok: true;
      member: Member;
      guardianLinked?: boolean;
      guardianLinkMessage?: string;
    }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members`,
      { method: "POST", body: JSON.stringify(input) },
    ),

  approve: (clubId: string, membershipId: string) =>
    apiFetch<{ ok: true; member: Member }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}/approve`,
      { method: "POST" },
    ),

  suspend: (clubId: string, membershipId: string, reason?: string) =>
    apiFetch<{ ok: true; member: Member }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}/suspend`,
      { method: "POST", body: reason ? JSON.stringify({ reason }) : undefined },
    ),

  reinstate: (clubId: string, membershipId: string) =>
    apiFetch<{ ok: true; member: Member }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}/reinstate`,
      { method: "POST" },
    ),

  setRoles: (
    clubId: string,
    membershipId: string,
    input: { grant: string[]; revoke: string[] },
  ) =>
    apiFetch<{ ok: true; roles: string[]; member: Member }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}/roles`,
      { method: "PATCH", body: JSON.stringify(input) },
    ),

  remove: (clubId: string, membershipId: string) =>
    apiFetch<{ ok: true; membershipId: string }>(
      `/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(membershipId)}`,
      { method: "DELETE" },
    ),
};
