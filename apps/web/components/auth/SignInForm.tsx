"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";
import { PasswordField } from "./PasswordField";

/* Sign-in form: posts to /api/auth/signin, generic errors (State 01),
 * lockout + unverified states surfaced honestly. */
export function SignInForm({
  initialEmail = "",
  next = "",
}: {
  initialEmail?: string;
  next?: string;
}) {
  const [email, setEmail] = React.useState(initialEmail);
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [attempts, setAttempts] = React.useState<number | null>(null);
  const [unverified, setUnverified] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    setAttempts(null);
    setUnverified(false);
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
      };
      if (res.ok && data.ok) {
        window.location.assign(data.next || "/welcome");
        return;
      }
      setError(data.message || "Something went wrong. Please try again.");
      if (typeof data.attemptsRemaining === "number") setAttempts(data.attemptsRemaining);
      if (data.error === "unverified") setUnverified(true);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {error && (
        <Alert tone={unverified ? "warning" : "danger"} title={unverified ? "Email not verified" : "Sign-in failed"}>
          {error}{" "}
          {unverified && (
            <a href={`/verify-email?email=${encodeURIComponent(email)}`}>Verify now →</a>
          )}
        </Alert>
      )}
      <Button variant="social" fullWidth disabled aria-describedby="google-note">
        Continue with Google
      </Button>
      <p className="tb-auth__help" id="google-note">
        Google sign-in is being configured — use email for now.
      </p>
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
