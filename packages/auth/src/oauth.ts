import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Google OAuth (authorization-code + PKCE) — pure helpers.
 *
 * Everything here is deterministic and side-effect free so the whole flow can
 * be unit tested without a network or a browser. Route handlers own cookies
 * and redirects; this module owns the protocol maths.
 *
 * Security properties encoded below:
 * - `state` is 32 random bytes, single-use, and compared in constant time.
 * - PKCE S256 challenge (RFC 7636) — an intercepted code is useless without
 *   the verifier, which never leaves the server cookie.
 * - `parseGoogleUserinfo` refuses anything without a non-empty `sub`, and
 *   reports `emailVerified` strictly (only literal `true`).
 */

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_USERINFO_ENDPOINT = "https://openidconnect.googleapis.com/v1/userinfo";

/** Minimal scopes: identity + verified email. No Drive, no profile extras. */
export const GOOGLE_SCOPES = ["openid", "email", "profile"] as const;

export function isGoogleConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function googleConfig(
  env: NodeJS.ProcessEnv = process.env,
): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const base = env.APP_URL ?? env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const redirectUri =
    env.GOOGLE_OAUTH_REDIRECT_URL ?? `${base.replace(/\/$/, "")}/api/auth/google/callback`;
  return { clientId, clientSecret, redirectUri };
}

/** 32-byte URL-safe random string for the `state` parameter. */
export function createOAuthState(): string {
  return randomBytes(32).toString("base64url");
}

/** PKCE verifier (43–128 chars, RFC 7636) and its S256 challenge. */
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

export function googleAuthorizationUrl(input: {
  config: GoogleOAuthConfig;
  state: string;
  codeChallenge: string;
  loginHint?: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", input.config.clientId);
  url.searchParams.set("redirect_uri", input.config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  url.searchParams.set("state", input.state);
  url.searchParams.set("code_challenge", input.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  // No refresh tokens: we authenticate, we do not act on the user's behalf.
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");
  if (input.loginHint) url.searchParams.set("login_hint", input.loginHint);
  return url.toString();
}

/** Constant-time comparison of the callback `state` and the cookie value. */
export function stateMatches(cookieState: string | null, returnedState: string | null): boolean {
  if (!cookieState || !returnedState) return false;
  const a = Buffer.from(cookieState);
  const b = Buffer.from(returnedState);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface GoogleTokenResponse {
  accessToken: string;
  idToken: string | null;
  tokenType: string;
}

export type GoogleTokenResult =
  | { ok: true; token: GoogleTokenResponse }
  | { ok: false; error: string };

/** Parse the token endpoint body. Never trusts a non-2xx or missing token. */
export function parseGoogleTokenResponse(status: number, body: unknown): GoogleTokenResult {
  if (status < 200 || status >= 300) {
    const err =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `http_${status}`;
    return { ok: false, error: err };
  }
  if (!body || typeof body !== "object") return { ok: false, error: "malformed_token_response" };
  const obj = body as Record<string, unknown>;
  const accessToken = typeof obj.access_token === "string" ? obj.access_token : "";
  if (!accessToken) return { ok: false, error: "missing_access_token" };
  return {
    ok: true,
    token: {
      accessToken,
      idToken: typeof obj.id_token === "string" ? obj.id_token : null,
      tokenType: typeof obj.token_type === "string" ? obj.token_type : "Bearer",
    },
  };
}

export interface GoogleIdentity {
  /** Stable Google subject id — the only key used for account linking. */
  subject: string;
  email: string;
  /** True only when Google explicitly asserts a verified email. */
  emailVerified: boolean;
  name: string | null;
  picture: string | null;
}

export type GoogleUserinfoResult =
  | { ok: true; identity: GoogleIdentity }
  | { ok: false; error: string };

/**
 * Validate a userinfo payload. `email_verified` is treated strictly: only the
 * literal boolean `true` counts, because linking depends on it.
 */
export function parseGoogleUserinfo(body: unknown): GoogleUserinfoResult {
  if (!body || typeof body !== "object") return { ok: false, error: "malformed_userinfo" };
  const obj = body as Record<string, unknown>;
  const subject = typeof obj.sub === "string" ? obj.sub.trim() : "";
  const email = typeof obj.email === "string" ? obj.email.trim() : "";
  if (!subject) return { ok: false, error: "missing_sub" };
  if (!email) return { ok: false, error: "missing_email" };
  return {
    ok: true,
    identity: {
      subject,
      email,
      emailVerified: obj.email_verified === true,
      name: typeof obj.name === "string" && obj.name.trim() ? obj.name.trim() : null,
      picture: typeof obj.picture === "string" ? obj.picture : null,
    },
  };
}

/**
 * The linking decision, as a pure function so every branch is testable.
 *
 * `hasIdentityLink` — this Google subject is already attached to `existingUserId`.
 *
 * Rules:
 * - an existing link always wins (but the account must still be usable);
 * - never link on an unverified Google email — the caller must refuse;
 * - a verified Google email matching a local account links to that account;
 * - otherwise it is a new registration.
 */
export type OAuthDecision =
  | { action: "sign_in"; reason: "existing_link" }
  | { action: "link_and_sign_in"; reason: "verified_email_match" }
  | { action: "sign_up"; reason: "new_account" }
  | { action: "reject"; reason: "unverified_email_conflict" | "unverified_email" };

export function decideOAuthOutcome(input: {
  hasIdentityLink: boolean;
  localUserExists: boolean;
  googleEmailVerified: boolean;
}): OAuthDecision {
  if (input.hasIdentityLink) {
    return { action: "sign_in", reason: "existing_link" };
  }
  if (!input.googleEmailVerified) {
    return input.localUserExists
      ? { action: "reject", reason: "unverified_email_conflict" }
      : { action: "reject", reason: "unverified_email" };
  }
  return input.localUserExists
    ? { action: "link_and_sign_in", reason: "verified_email_match" }
    : { action: "sign_up", reason: "new_account" };
}

/** Cookie names for the flow; values are secrets, so httpOnly + short TTL. */
export const OAUTH_COOKIES = {
  state: "tb_oauth_state",
  verifier: "tb_oauth_verifier",
  next: "tb_oauth_next",
} as const;

export const OAUTH_COOKIE_TTL_SECONDS = 10 * 60;

export function oauthCookie(
  name: string,
  value: string,
  isProduction: boolean,
): string {
  const parts = [
    `${name}=${value}`,
    "Path=/api/auth/google",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${OAUTH_COOKIE_TTL_SECONDS}`,
  ];
  if (isProduction) parts.push("Secure");
  return parts.join("; ");
}

export function clearOAuthCookie(name: string): string {
  return `${name}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** Read one cookie from a Next.js `cookies()`-style store. */
export function readCookie(
  jar: { get(name: string): { value: string } | undefined },
  name: (typeof OAUTH_COOKIES)[keyof typeof OAUTH_COOKIES],
): string | null {
  return jar.get(name)?.value ?? null;
}

/** Error codes surfaced to /sign-in (never raw provider text). */
export const OAUTH_ERRORS = {
  cancelled: "google_cancelled",
  state: "google_state_invalid",
  exchange: "google_exchange_failed",
  userinfo: "google_userinfo_failed",
  unverified: "google_email_unverified",
  unavailable: "google_unavailable",
  account: "google_account_unavailable",
} as const;

export type OAuthErrorCode = (typeof OAUTH_ERRORS)[keyof typeof OAUTH_ERRORS];

export function signInErrorUrl(code: OAuthErrorCode, next?: string | null): string {
  const params = new URLSearchParams({ error: code });
  if (next) params.set("next", next);
  return `/sign-in?${params.toString()}`;
}
