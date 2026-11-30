"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";

/* Password-recovery request: always shows the generic dispatched state
 * (State 05) regardless of account existence. */
export function ForgotForm() {
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [dispatched, setDispatched] = React.useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || dispatched) return;
    setLoading(true);
    try {
      await fetch("/api/auth/password/forgot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
    } catch {
      /* generic state regardless */
    } finally {
      setLoading(false);
      setDispatched(true);
    }
  }

  if (dispatched) {
    return (
      <Alert tone="success" title="Reset Link Dispatched">
        Check your corporate inbox for single-use recovery credentials. The link
        expires in 60 minutes and can only be used once.
        <br />
        <a href="/sign-in">Return to Login</a> ·{" "}
        <button type="button" className="tb-linkbtn" onClick={() => setDispatched(false)}>
          Resend
        </button>
      </Alert>
    );
  }

  return (
    <form className="tb-auth__form" onSubmit={onSubmit}>
      <TextInput
        label="Email address"
        id="recovery-email"
        name="email"
        type="email"
        autoComplete="email"
        placeholder="name@organisation.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <Button variant="primary" fullWidth type="submit" loading={loading}>
        {loading ? "Sending…" : "Send Reset Link"}
      </Button>
    </form>
  );
}
