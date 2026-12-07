"use client";

import * as React from "react";
import { Alert, Button } from "@teambaze/ui";
import { OtpInput } from "./OtpInput";

/* Email verification: OTP boxes + link-token support (?token=),
 * resend cooldown, change-email, generic failure wording. */
export function VerifyForm({ initialEmail = "" }: { initialEmail?: string }) {
  const [digits, setDigits] = React.useState<string[]>(["", "", "", "", "", ""]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [done, setDone] = React.useState(false);
  const [already, setAlready] = React.useState(false);
  const [retryAfter, setRetryAfter] = React.useState(0);
  const [email, setEmail] = React.useState(initialEmail);
  const [showChange, setShowChange] = React.useState(false);
  const [newEmail, setNewEmail] = React.useState("");
  const code = digits.join("");

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    if (token) void verifyLink(token);
    const em = params.get("email");
    if (em && !initialEmail) setEmail(em);
    const delivery = params.get("delivery");
    if (delivery === "failed") {
      setNotice({
        tone: "warning",
        text: "Your account was created, but the verification email could not be sent. Ask the site administrator to check the mail service configuration, then resend when the timer allows.",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (retryAfter <= 0) return;
    const t = setTimeout(() => setRetryAfter((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [retryAfter]);

  async function verifyLink(token: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; already?: boolean; message?: string };
      if (res.ok && data.ok) {
        setDone(true);
        if (data.already) setAlready(true);
        return;
      }
      setError(data.message || "This link is invalid or has expired. Request a new one.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (loading || code.length !== 6 || !email) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; already?: boolean; message?: string };
      if (res.ok && data.ok) {
        setDone(true);
        if (data.already) setAlready(true);
        return;
      }
      setError(data.message || "That code isn't valid. Check it and try again.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
 if (loading || retryAfter > 0 || !email) return;
 setLoading(true);
 setError(null);
 setNotice(null);
    try {
      const res = await fetch("/api/auth/verify/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      retryAfter?: number;
      message?: string;
      emailSent?: boolean;
      emailError?: string | null;
    };
      if (res.ok && data.ok) {
      setRetryAfter(data.retryAfter ?? 60);
      setNotice(
        data.emailSent === false
          ? {
              tone: "warning",
              text: "A new code was created, but the email could not be sent. Check the mail service configuration before trying again.",
            }
          : { tone: "success", text: "A new verification email was sent." },
      );
      return;
    }
      if (res.status === 429) setRetryAfter(data.retryAfter ?? 60);
      setError(data.message || "Couldn't resend right now. Try again shortly.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function changeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !newEmail.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/verify/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentEmail: email, newEmail: newEmail.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (res.ok && data.ok) {
        setEmail(newEmail.trim());
        setDigits(["", "", "", "", "", ""]);
        setShowChange(false);
        setNewEmail("");
        setRetryAfter(60);
        return;
      }
      setError(data.message || "Couldn't change the address. Try again.");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (done) {
    return (
      <Alert tone="success" title={already ? "Email already verified" : "Verification Link Sent!"}>
        {already
          ? "This address was already verified. Continue to sign in."
          : "Your email is verified. All verification credentials are now single-use and consumed."}{" "}
        <a href="/sign-in">Continue to Sign In</a>
      </Alert>
    );
  }

  return (
    <>
      {notice && (
  <Alert tone={notice.tone} title={notice.tone === "warning" ? "Email not delivered" : "Verification email sent"}>
    {notice.text}
  </Alert>
)}
{error && <Alert tone="danger" title="Verification failed">{error}</Alert>}
      <p className="tb-auth__lede">
        We sent a 6-digit confirmation code and instant verification link to{" "}
        <strong>{email || "your inbox"}</strong>. It expires 15 minutes after issue.
      </p>
      <form className="tb-auth__form" onSubmit={verifyCode}>
        <OtpInput value={digits} onChange={setDigits} disabled={loading} error={!!error} />
        <Button variant="primary" fullWidth type="submit" loading={loading} disabled={code.length !== 6 || !email}>
          {loading ? "Verifying…" : "Verify Email & Continue"}
        </Button>
      </form>
      <div className="tb-auth__trust">
        <span>Didn&apos;t receive it? Check spam or club filters.</span>
        <button type="button" className="tb-linkbtn" onClick={resend} disabled={loading || retryAfter > 0 || !email}>
          {retryAfter > 0 ? `Resend available in ${retryAfter}s` : "Resend verification email"}
        </button>
      </div>
      <p className="tb-auth__help">
        <a href="/sign-in">Back to Sign In</a> ·{" "}
        <button type="button" className="tb-linkbtn" onClick={() => setShowChange((s) => !s)}>
          Use a different email address
        </button>
      </p>
      {showChange && (
        <form className="tb-auth__form" onSubmit={changeEmail}>
          <label className="tb-field__label" htmlFor="change-email">New email address</label>
          <input
            id="change-email"
            className="tb-input"
            type="email"
            autoComplete="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            required
          />
          <Button variant="secondary" fullWidth type="submit" loading={loading}>
            Change address & resend code
          </Button>
        </form>
      )}
    </>
  );
}
