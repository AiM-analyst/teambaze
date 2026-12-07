"use client";

import * as React from "react";
import { Alert, Button } from "@teambaze/ui";
import { PasswordField } from "./PasswordField";
import { POLICY_LABELS, checkPasswordClient } from "./password-client";
import { Check, Circle } from "lucide-react";

/* Set-new-password: token from ?token=, live policy, success = State 06. */
export function ResetForm() {
  const [token, setToken] = React.useState<string | null>(null);
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token"));
  }, []);

  const policy = checkPasswordClient(password);
  const mismatch = confirm.length > 0 && password !== confirm;
  const ready = !!token && policy.valid && !mismatch;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || !ready) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password, confirm }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        failures?: string[];
      };
      if (res.ok && data.ok) {
        setDone(true);
        return;
      }
      setError(
        data.failures?.length
          ? `Password needs: ${data.failures.join("; ")}.`
          : data.message || "This link is invalid or has expired. Request a new one.",
      );
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <Alert tone="warning" title="No reset link">
        Open the one-time link from your TeamBaze email to set a new password.{" "}
        <a href="/forgot-password">Request a new link</a>
      </Alert>
    );
  }

  if (done) {
    return (
      <Alert tone="success" title="Password updated!">
        Password successfully updated! You can now sign in with your new password.
        All other sessions were signed out. <a href="/sign-in">Continue to Sign In</a>
      </Alert>
    );
  }

  return (
    <>
      {error && <Alert tone="danger" title="Couldn't reset password">{error}</Alert>}
      <form className="tb-auth__form" onSubmit={onSubmit}>
        <PasswordField
          label="New Password"
          id="reset-new"
          name="new-password"
          autoComplete="new-password"
          placeholder="Enter new password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <div className="tb-policy" role="status" aria-label="Password requirements">
          <ul>
            {POLICY_LABELS.map((p) => (
              <li key={p.key} className={policy[p.key] ? "tb-policy__met" : "tb-policy__miss"}>
                <span aria-hidden="true">{policy[p.key] ? <Check size={14} /> : <Circle size={14} />}</span>{" "}
                {p.label} · {policy[p.key] ? "Met" : "Missing"}
              </li>
            ))}
          </ul>
        </div>
        <PasswordField
          label="Confirm New Password"
          id="reset-confirm"
          name="confirm-password"
          autoComplete="new-password"
          placeholder="Re-enter new password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={mismatch ? "Passwords do not match." : undefined}
          required
        />
        <Button variant="primary" fullWidth type="submit" loading={loading} disabled={!ready}>
          {loading ? "Updating…" : "Reset Password & Sign In"}
        </Button>
      </form>
    </>
  );
}
