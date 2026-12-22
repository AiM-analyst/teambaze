"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";

export function AccountDeletion() {
  const [password, setPassword] = React.useState("");
  const [confirmation, setConfirmation] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [oauthBusy, setOauthBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("delete_error");
    if (code === "google_mismatch") setError("The selected Google account does not match this TeamBaze account. Choose the original Google account and try again.");
    if (code === "google_not_linked") setError("No Google sign-in is linked to this account. Use your TeamBaze password instead.");
    if (code === "confirmation_required") setError("Type DELETE before starting account deletion.");
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(null); setMessage(null);
    try {
      const res = await fetch("/api/auth/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmation }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.message ?? "The account could not be deleted."); setBusy(false); return; }
      setMessage(data.message ?? "Your account has been deleted.");
      window.setTimeout(() => window.location.assign("/sign-in"), 700);
    } catch { setError("The account could not be deleted. Check your connection and try again."); setBusy(false); }
  }

  async function continueWithGoogle() {
    if (oauthBusy || confirmation.trim().toUpperCase() !== "DELETE") return;
    setOauthBusy(true); setError(null); setMessage(null);
    try {
      const res = await fetch("/api/auth/account/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation, provider: "google" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.reauthUrl) {
        setError(data.message ?? "Google re-authentication could not be started.");
        setOauthBusy(false);
        return;
      }
      window.location.assign(data.reauthUrl);
    } catch {
      setError("Google re-authentication could not be started. Check your connection and try again.");
      setOauthBusy(false);
    }
  }

  return (
    <div>
      <p className="tb-auth__help">Deleting your account revokes access immediately. Club records are retained so the organisation does not lose its operational history.</p>
      {error && <Alert tone="danger" title="Could not delete account">{error}</Alert>}
      {message && <Alert tone="success" title="Account deleted">{message}</Alert>}
      {!message && <form className="tb-auth__form" onSubmit={submit}>
        <TextInput label="Current password" id="delete-account-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <TextInput label='Type DELETE to confirm' id="delete-account-confirmation" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
        <Button type="submit" variant="destructive" disabled={busy || confirmation.trim().toUpperCase() !== "DELETE" || !password}>{busy ? "Deleting…" : "Delete my account"}</Button>
        <div className="tb-auth__help" aria-live="polite">Signed up with Google? Re-authenticate with Google instead of entering a TeamBaze password.</div>
        <Button type="button" variant="secondary" onClick={() => void continueWithGoogle()} disabled={busy || oauthBusy || confirmation.trim().toUpperCase() !== "DELETE"}>{oauthBusy ? "Opening Google…" : "Continue with Google to confirm"}</Button>
      </form>}
    </div>
  );
}
