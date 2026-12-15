"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";
import { PasswordField } from "./PasswordField";
import { POLICY_LABELS, checkPasswordClient } from "./password-client";
import { Check, Circle } from "lucide-react";

/* Registration form: live policy (State 03), duplicate state (State 02),
 * posts to /api/auth/signup. Public types only — staff/admin by invitation. */
const TYPES = [
  { value: "club_admin", label: "Club admin — I run a club" },
  { value: "coach", label: "Coach (may need a club code)" },
  { value: "player", label: "Player (may need a club code)" },
  { value: "parent", label: "Parent / Guardian (may need a club code)" },
  { value: "fan", label: "Fan / Supporter" },
  { value: "general", label: "General member" },
];

/** What choosing each type actually does — no role is granted by signup. */
const TYPE_HINTS: Record<string, string> = {
  club_admin:
    "You will set up your club next and become its owner. Staff roles for other people come from invitations you send.",
  coach:
    "Coaching access is granted by a club admin. If your club gave you a code, enter it below.",
  player: "Your club approves your membership before you appear in a squad.",
  parent: "Link to your child once a club admin approves both memberships.",
  fan: "Follow club news and fixtures. No club administration access.",
  general: "Standard membership. A club admin can add roles later.",
};

export function SignUpForm({
  googleEnabled = false,
}: {
  /** Server-decided: true only when GOOGLE_CLIENT_ID/SECRET are configured. */
  googleEnabled?: boolean;
}) {
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [type, setType] = React.useState("general");
  const [code, setCode] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [terms, setTerms] = React.useState(false);
  const [privacy, setPrivacy] = React.useState(false);
  const [operational, setOperational] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [duplicate, setDuplicate] = React.useState(false);

  const policy = checkPasswordClient(password);
  const mismatch = confirm.length > 0 && password !== confirm;
  const ready =
    name.trim().length >= 2 &&
    /.+@.+\..+/.test(email.trim()) &&
    policy.valid &&
    !mismatch &&
    terms &&
    privacy &&
    operational;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    if (!ready) {
      const missing = [
        name.trim().length < 2 ? "your full name" : "",
        !/.+@.+\..+/.test(email.trim()) ? "a valid email" : "",
        !policy.valid ? "a strong password" : "",
        mismatch || !confirm ? "matching passwords" : "",
        !terms ? "Terms acceptance" : "",
        !privacy ? "Privacy acceptance" : "",
        !operational ? "operational-notification consent" : "",
      ].filter(Boolean);
      setError(`Complete the following before creating your account: ${missing.join(", ")}.`);
      return;
    }
    setLoading(true);
    setError(null);
    setDuplicate(false);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          confirm,
          type,
          code: code.trim() || undefined,
          consent: { terms, privacy, operational },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        failures?: string[];
        error?: string;
      emailSent?: boolean;
      emailError?: string | null;
      };
      if (res.ok && data.ok) {
        const delivery = data.emailSent === false ? "&delivery=failed" : "";
      window.location.assign(`/verify-email?email=${encodeURIComponent(email.trim())}${delivery}`);
        return;
      }
      if (data.error === "email_registered") setDuplicate(true);
      setError(
        data.error === "weak_password" && data.failures?.length
          ? `Password needs: ${data.failures.join("; ")}.`
          : data.message || "Something went wrong. Please try again.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {duplicate ? (
        <Alert tone="warning" title="Email Already Registered">
          This email is already linked to an active TeamBaze account. Did you mean to sign in?{" "}
          <a href="/sign-in">Sign In Instead</a> ·{" "}
          <a href="/forgot-password">Reset Password for this Email</a>
        </Alert>
      ) : (
        error && <Alert tone="danger" title="Registration failed">{error}</Alert>
      )}
      {googleEnabled ? (
        <a className="tb-auth__social-link" href="/api/auth/google/start">
          <Button variant="social" fullWidth>
            Continue with Google
          </Button>
        </a>
      ) : (
        <>
          <Button variant="social" fullWidth disabled aria-describedby="google-note-signup">
            Continue with Google
          </Button>
          <p className="tb-auth__help" id="google-note-signup">
            Google sign-in is not configured on this deployment — register with email.
          </p>
        </>
      )}
      <form className="tb-auth__form" onSubmit={onSubmit}>
        <TextInput
          label="Full Name"
          id="signup-name"
          name="name"
          autoComplete="name"
          placeholder="Enter your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <TextInput
          label="Work / Personal Email"
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <div className="tb-field">
          <label className="tb-field__label" htmlFor="signup-type">
            I&apos;m joining as
          </label>
          <select
            id="signup-type"
            className="tb-input tb-select"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
          <p className="tb-field__hint" id="signup-type-hint">
 {TYPE_HINTS[type] ?? TYPE_HINTS.general}
 </p>
        </div>
        <TextInput
          label="Club registration code (optional)"
          id="signup-code"
          name="code"
          autoComplete="off"
          placeholder="Enter the code if your club gave you one"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          hint="Codes select your registration route. They never grant staff roles."
        />
        <PasswordField
          label="Password"
          id="signup-password"
          name="password"
          autoComplete="new-password"
          placeholder="Create a strong password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="tb-policy" role="status" aria-label="Password requirements">
          <p className="tb-policy__title">
            Password requirements · <strong>{policy.strength === "strong" ? "Strong password" : policy.strength === "fair" ? "Getting there" : "Weak password"}</strong>
          </p>
          <ul>
            {POLICY_LABELS.map((p) => (
              <li key={p.key} className={policy[p.key] ? "tb-policy__met" : "tb-policy__miss"}>
                <span aria-hidden="true">{policy[p.key] ? <Check size={14} /> : <Circle size={14} />}</span>{" "}
                {p.label} · {policy[p.key] ? "Met" : "Missing"}
              </li>
            ))}
            <li className={!mismatch && confirm.length > 0 ? "tb-policy__met" : "tb-policy__miss"}>
              <span aria-hidden="true">{!mismatch && confirm.length > 0 ? <Check size={14} /> : <Circle size={14} />}</span>{" "}
              Passwords match · {mismatch ? "Mismatch" : confirm.length > 0 ? "Met" : "Missing"}
            </li>
          </ul>
        </div>
        <PasswordField
          label="Confirm Password"
          id="signup-confirm"
          name="confirm"
          autoComplete="new-password"
          placeholder="Re-enter password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch ? "Passwords do not match." : undefined}
          required
        />
        <fieldset className="tb-consent">
          <legend>Agreements</legend>
          <label className="tb-auth__remember">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />{" "}
            I agree to the Terms of Service.
          </label>
          <label className="tb-auth__remember">
            <input type="checkbox" checked={privacy} onChange={(e) => setPrivacy(e.target.checked)} />{" "}
            I agree to the Privacy Policy.
          </label>
          <label className="tb-auth__remember">
            <input type="checkbox" checked={operational} onChange={(e) => setOperational(e.target.checked)} />{" "}
            I consent to essential operational notifications.
          </label>
        </fieldset>
        <Button variant="primary" fullWidth type="submit" loading={loading} disabled={loading}>
          {loading ? "Creating account…" : "Create Account"}
        </Button>
      </form>
    </>
  );
}
