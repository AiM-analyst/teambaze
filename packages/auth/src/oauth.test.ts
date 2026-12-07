import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GOOGLE_SCOPES,
  OAUTH_COOKIES,
  createOAuthState,
  createPkcePair,
  decideOAuthOutcome,
  googleAuthorizationUrl,
  googleConfig,
  isGoogleConfigured,
  oauthCookie,
  parseGoogleTokenResponse,
  parseGoogleUserinfo,
  signInErrorUrl,
  stateMatches,
} from "./oauth.js";

const config = {
  clientId: "client-123.apps.googleusercontent.com",
  clientSecret: "server-secret",
  redirectUri: "http://localhost:3000/api/auth/google/callback",
};

describe("configuration", () => {
  it("is not configured without both values", () => {
    expect(isGoogleConfigured({})).toBe(false);
    expect(isGoogleConfigured({ GOOGLE_CLIENT_ID: "x" })).toBe(false);
    expect(isGoogleConfigured({ GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "y" })).toBe(true);
  });

  it("derives the redirect URI from APP_URL", () => {
    const cfg = googleConfig({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      APP_URL: "https://app.teambaze.test/",
    });
    expect(cfg?.redirectUri).toBe("https://app.teambaze.test/api/auth/google/callback");
  });

  it("honours an explicit redirect override", () => {
    const cfg = googleConfig({
      GOOGLE_CLIENT_ID: "id",
      GOOGLE_CLIENT_SECRET: "secret",
      GOOGLE_OAUTH_REDIRECT_URL: "https://club.example/auth/callback",
    });
    expect(cfg?.redirectUri).toBe("https://club.example/auth/callback");
  });

  it("returns null when unconfigured", () => {
    expect(googleConfig({})).toBeNull();
  });
});

describe("state and PKCE", () => {
  it("creates unpredictable single-use state", () => {
    const a = createOAuthState();
    const b = createOAuthState();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(43);
  });

  it("matches state in constant time and rejects null/empty", () => {
    const state = createOAuthState();
    expect(stateMatches(state, state)).toBe(true);
    expect(stateMatches(state, `${state}x`)).toBe(false);
    expect(stateMatches(null, state)).toBe(false);
    expect(stateMatches(state, null)).toBe(false);
    expect(stateMatches("", "")).toBe(false);
  });

  it("derives an S256 challenge from the verifier", () => {
    const { verifier, challenge } = createPkcePair();
    expect(challenge).toBe(
      createHash("sha256").update(verifier).digest("base64url"),
    );
    expect(verifier).not.toBe(challenge);
  });
});

describe("authorization URL", () => {
  it("carries PKCE, state, scopes and never the client secret", () => {
    const state = createOAuthState();
    const { challenge } = createPkcePair();
    const url = new URL(
      googleAuthorizationUrl({ config, state, codeChallenge: challenge }),
    );
    expect(url.origin + url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(url.searchParams.get("client_id")).toBe(config.clientId);
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("state")).toBe(state);
    expect(url.searchParams.get("code_challenge")).toBe(challenge);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toBe(GOOGLE_SCOPES.join(" "));
    expect(url.searchParams.get("access_type")).toBe("online");
    expect(url.toString()).not.toContain(config.clientSecret);
  });

  it("passes an optional login hint", () => {
    const url = new URL(
      googleAuthorizationUrl({
        config,
        state: "s",
        codeChallenge: "c",
        loginHint: "sam@example.com",
      }),
    );
    expect(url.searchParams.get("login_hint")).toBe("sam@example.com");
  });
});

describe("provider responses", () => {
  it("parses a token response", () => {
    const result = parseGoogleTokenResponse(200, {
      access_token: "at",
      id_token: "it",
      token_type: "Bearer",
    });
    expect(result).toEqual({
      ok: true,
      token: { accessToken: "at", idToken: "it", tokenType: "Bearer" },
    });
  });

  it("refuses non-2xx and tokenless responses", () => {
    expect(parseGoogleTokenResponse(400, { error: "invalid_grant" })).toEqual({
      ok: false,
      error: "invalid_grant",
    });
    expect(parseGoogleTokenResponse(200, {})).toEqual({
      ok: false,
      error: "missing_access_token",
    });
    expect(parseGoogleTokenResponse(200, null)).toEqual({
      ok: false,
      error: "malformed_token_response",
    });
  });

  it("requires a subject and an email", () => {
    expect(parseGoogleUserinfo({ email: "a@b.co" }).ok).toBe(false);
    expect(parseGoogleUserinfo({ sub: "1" }).ok).toBe(false);
  });

  it("treats email_verified strictly", () => {
    const base = { sub: "123", email: "a@b.co", name: "A B", picture: "p" };
    const verified = parseGoogleUserinfo({ ...base, email_verified: true });
    const truthy = parseGoogleUserinfo({ ...base, email_verified: "true" });
    const missing = parseGoogleUserinfo(base);
    expect(verified.ok && verified.identity.emailVerified).toBe(true);
    expect(truthy.ok && truthy.identity.emailVerified).toBe(false);
    expect(missing.ok && missing.identity.emailVerified).toBe(false);
  });
});

describe("linking decision", () => {
  it("signs in an existing link", () => {
    expect(
      decideOAuthOutcome({ hasIdentityLink: true, localUserExists: true, googleEmailVerified: true }),
    ).toEqual({ action: "sign_in", reason: "existing_link" });
    // Even an unverified Google claim signs in a pre-existing link.
    expect(
      decideOAuthOutcome({ hasIdentityLink: true, localUserExists: true, googleEmailVerified: false })
        .action,
    ).toBe("sign_in");
  });

  it("links only a verified email to an existing account", () => {
    expect(
      decideOAuthOutcome({ hasIdentityLink: false, localUserExists: true, googleEmailVerified: true }),
    ).toEqual({ action: "link_and_sign_in", reason: "verified_email_match" });
  });

  it("refuses to link an unverified email", () => {
    expect(
      decideOAuthOutcome({ hasIdentityLink: false, localUserExists: true, googleEmailVerified: false }),
    ).toEqual({ action: "reject", reason: "unverified_email_conflict" });
  });

  it("signs up a new verified account and rejects a new unverified one", () => {
    expect(
      decideOAuthOutcome({ hasIdentityLink: false, localUserExists: false, googleEmailVerified: true }),
    ).toEqual({ action: "sign_up", reason: "new_account" });
    expect(
      decideOAuthOutcome({ hasIdentityLink: false, localUserExists: false, googleEmailVerified: false }),
    ).toEqual({ action: "reject", reason: "unverified_email" });
  });
});

describe("cookies and error codes", () => {
  it("scopes flow cookies to the callback path and marks them httpOnly", () => {
    const cookie = oauthCookie(OAUTH_COOKIES.state, "abc", true);
    expect(cookie).toContain("tb_oauth_state=abc");
    expect(cookie).toContain("Path=/api/auth/google");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Secure");
    expect(oauthCookie(OAUTH_COOKIES.state, "abc", false)).not.toContain("Secure");
  });

  it("builds a sign-in error URL with our own code", () => {
    expect(signInErrorUrl("google_cancelled")).toBe("/sign-in?error=google_cancelled");
    expect(signInErrorUrl("google_state_invalid", "/members")).toBe(
      "/sign-in?error=google_state_invalid&next=%2Fmembers",
    );
  });
});
