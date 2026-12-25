"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";
import { PasswordField } from "./PasswordField";

/* Sign-in form: posts to /api/auth/signin, generic errors (State 01),
 * lockout + unverified states surfaced honestly. */
export function SignInForm({
  initialEmail = "",
  next = "",
  googleEnabled = false,
  initialError = "",
}: {
  initialEmail?: string;
  next?: string;
  /** Server-decided: true only when GOOGLE_CLIENT_ID/SECRET are configured. */
  googleEnabled?: boolean;
  /** Message for an `?error=` code returned by the Google callback. */
  initialError?: string;
}) {
  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(initialError || null);
  const [mfaStep, setMfaStep] = React.useState(false);
  const [mfaCode, setMfaCode] = React.useState("");
  const [useRecovery, setUseRecovery] = React.useState(false);
  const [attempts, setAttempts] = React.useState<number | null>(null);
  const [unverified, setUnverified] = React.useState(false);
  const [publicSiteUrl, setPublicSiteUrl] = React.useState<string | null>(null);
  const [publicSiteName, setPublicSiteName] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setAttempts(null);
    setUnverified(false);
    setPublicSiteUrl(null);
    setPublicSiteName(null);
    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember, next: next || undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        next?: string;
        message?: string;
        attemptsRemaining?: number;
        error?: string;
        mfaRequired?: boolean;
        publicSiteUrl?: string;
        publicSiteName?: string;
      };
      if (res.ok && data.ok && data.mfaRequired) {
        // Password accepted; the session only exists after the second factor.
        setMfaStep(true);
        setError(null);
        return;
      }
      if (res.ok && data.ok) {
        window.location.assign(data.next || "/welcome");
        return;
      }
      setError(data.message || "Something went wrong. Please try again.");
      if (typeof data.attemptsRemaining === "number") setAttempts(data.attemptsRemaining);
      if (data.error === "unverified") setUnverified(true);
      if (data.error === "fan_public_only") {
        setPublicSiteUrl(typeof data.publicSiteUrl === "string" ? data.publicSiteUrl : "/");
        setPublicSiteName(typeof data.publicSiteName === "string" ? data.publicSiteName : "club website");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyMfa(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/mfa/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          useRecovery ? { recoveryCode: mfaCode } : { code: mfaCode },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        next?: string;
        message?: string;
        publicSiteUrl?: string;
      };
      if (res.ok && data.ok) {
        window.location.assign(data.next || "/overview");
        return;
      }
      setError(data.message || "That code didn't work. Try again.");
      if (data.publicSiteUrl) setPublicSiteUrl(data.publicSiteUrl);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Second step: the password was accepted, the session is not yet issued.
  if (mfaStep) {
    return (
      <>
        {error && (
          <Alert tone="danger" title="Verification failed">
            {error}
          </Alert>
        )}
        <form className="tb-auth__form" onSubmit={onVerifyMfa}>
          <h2>Enter your {useRecovery ? "recovery code" : "authenticator code"}</h2>
          <p className="tb-auth__help">
            {useRecovery
              ? "Each recovery code works once."
              : `Open your authenticator app and enter the 6-digit code for ${email}.`}
          </p>
          <TextInput
            label={useRecovery ? "Recovery code" : "6-digit code"}
            id="mfa-code"
            name="code"
            inputMode={useRecovery ? "text" : "numeric"}
            autoComplete="one-time-code"
            placeholder={useRecovery ? "XXXX-XXXX" : "123456"}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            required
          />
          <Button type="submit" fullWidth disabled={loading}>
            {loading ? "Verifying…" : "Verify and sign in"}
          </Button>
          <p className="tb-auth__help">
            <button
              type="button"
              className="tb-link-button"
              onClick={() => {
                setUseRecovery(!useRecovery);
                setMfaCode("");
                setError(null);
              }}
            >
              {useRecovery ? "Use authenticator app instead" : "Use a recovery code instead"}
            </button>
          </p>
        </form>
      </>
    );
  }

  return (
    <>
      {error && (
        <Alert tone={unverified ? "warning" : "danger"} title={unverified ? "Email not verified" : "Sign-in failed"}>
          {error}{" "}
          {unverified && (
            <a href={`/verify-email?email=${encodeURIComponent(email)}`}>Verify now</a>
          )}
          {publicSiteUrl && (
            <a href={publicSiteUrl}>Open {publicSiteName ?? "club website"}</a>
          )}
        </Alert>
      )}
      {googleEnabled ? (
        <a
          className="tb-auth__social-link"
          href={`/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`}
        >
          <Button variant="social" fullWidth>
            Continue with Google
          </Button>
        </a>
      ) : (
        <>
          <Button variant="social" fullWidth disabled aria-describedby="google-note">
            Continue with Google
          </Button>
          <p className="tb-auth__help" id="google-note">
            Google sign-in is not configured on this deployment — use email.
          </p>
        </>
      )}
      <form className="tb-auth__form" onSubmit={onSubmit} noValidate={false}>
        <TextInput
          label="Email Address"
          id="signin-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <PasswordField
          label="Password"
          id="signin-password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="tb-auth__row">
          <label className="tb-auth__remember">
            <input
              type="checkbox"
              name="remember"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />{" "}
            Remember me for 30 days
          </label>
          <a href="/forgot-password">Forgot password?</a>
        </div>
        <Button variant="primary" fullWidth type="submit" loading={loading}>
          {loading ? "Signing in…" : "Sign In"}
        </Button>
        {attempts !== null && !unverified && (
          <p className="tb-auth__help" role="status">
            {attempts} attempt{attempts === 1 ? "" : "s"} remaining before a 15-minute lockout.
          </p>
        )}
      </form>
    </>
  );
}
