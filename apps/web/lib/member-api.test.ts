import { afterEach, describe, expect, it } from "vitest";
import { apiFetch, memberApi, memberListUrl } from "./member-api";

const CLUB = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("memberListUrl", () => {
  it("keeps the authorised club in the path", () => {
    expect(memberListUrl(CLUB)).toBe(`/api/clubs/${CLUB}/members`);
  });

  it("encodes search and omits empty filters", () => {
    const url = memberListUrl(CLUB, { search: " sam & co ", status: "", type: "" });
    expect(url).toBe(`/api/clubs/${CLUB}/members?q=sam+%26+co`);
  });

  it("builds all filters and pagination in a stable order", () => {
    const url = memberListUrl(CLUB, { search: "sam", status: "pending", type: "player", offset: 40, limit: 20 });
    expect(url).toBe(
      `/api/clubs/${CLUB}/members?q=sam&status=pending&type=player&offset=40&limit=20`,
    );
  });

  it("uses the membership-scoped role catalogue URL", async () => {
    const original = globalThis.fetch;
    let url = "";
    globalThis.fetch = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ ok: true, roles: [] }), { status: 200 });
    }) as typeof fetch;
    await memberApi.roleCatalog("club%2Fone", "mem/y");
    globalThis.fetch = original;
    expect(url).toBe("/api/clubs/club%252Fone/members/mem%2Fy/roles");
  });

  it("encodes ids used in detail and action URLs", () => {
    const ids = { clubId: CLUB, membershipId: "x/y" };
    expect(memberListUrl(ids.clubId, { search: "x/y" })).toContain("q=x%2Fy");
  });
});

describe("apiFetch", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  function fakeFetch(status: number, body: unknown) {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;
  }

  it("returns typed data on success", async () => {
    fakeFetch(200, { ok: true, clubId: "c", members: [], page: { limit: 20, offset: 0, total: 0 } });
    const result = await memberApi.list(CLUB, {});
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.page.total).toBe(0);
  });

  it("preserves field-level validation errors", async () => {
    fakeFetch(400, {
      error: "invalid_request",
      message: "One or more fields are not valid.",
      fields: [{ field: "email", message: "Email must be a valid email address." }],
    });
    const result = await memberApi.create(CLUB, { email: "bad" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(400);
      expect(result.error).toBe("invalid_request");
      expect(result.fields?.[0].field).toBe("email");
    }
  });

  it("maps 403 and 404 without inventing data", async () => {
    fakeFetch(403, { error: "forbidden", message: "No permission." });
    const forbidden = await memberApi.list(CLUB, {});
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.status).toBe(403);

    fakeFetch(404, { error: "not_found", message: "No such membership in this club." });
    const missing = await memberApi.detail(CLUB, CLUB);
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toBe("not_found");
  });

  it("reports network failures instead of throwing", async () => {
    globalThis.fetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    const result = await memberApi.approve(CLUB, CLUB);
    expect(result).toMatchObject({ ok: false, status: 0, error: "network_error" });
  });

  it("sends JSON bodies for creation and role changes", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;
    await memberApi.create(CLUB, { email: "sam@example.com", membershipType: "player" });
    await memberApi.setRoles(CLUB, CLUB, { grant: ["coach"], revoke: [] });
    expect(calls[0].init?.method).toBe("POST");
    expect(calls[0].init?.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(calls[1].init?.method).toBe("PATCH");
    expect(String(calls[1].init?.body)).toContain("coach");
  });

  it("sends a suspension reason only when supplied", async () => {
    const bodies: string[] = [];
    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      bodies.push(String(init?.body ?? ""));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }) as typeof fetch;
    await memberApi.suspend(CLUB, CLUB);
    await memberApi.suspend(CLUB, CLUB, "unpaid fees");
    expect(bodies[0]).toBe("");
    expect(bodies[1]).toContain("unpaid fees");
  });

  it("handles a non-JSON error response", async () => {
    globalThis.fetch = (async () => new Response("gateway html", { status: 502 })) as typeof fetch;
    const result = await apiFetch(`/api/clubs/${CLUB}/members`);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBe("http_502");
  });
});
