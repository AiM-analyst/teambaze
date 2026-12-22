"use client";

import * as React from "react";
import { Alert, Button, TextInput } from "@teambaze/ui";

/**
 * Two-factor enrollment for the signed-in user.
 *
 * Flow: start → scan the QR (or type the secret) → prove a code → recovery
 * codes. MFA stays disabled server-side until the code check succeeds, so an
 * abandoned enrollment changes nothing.
 *
 * The QR arrives as a PNG data URL; the secret and otpauth URI are only ever
 * held in this component's state and are never logged or persisted.
 */

type Step = "idle" | "starting" | "pending" | "activating" | "done";

interface EnrollmentResponse {
  ok?: boolean;
  otpauthUri?: string;
  secret?: string;
  qr?: string | null;
  qrError?: string | null;
  error?: string;
  message?: string;
  recoveryCodes?: string[];
}

export function MfaEnrollment({ initiallyEnabled = false }: { initiallyEnabled?: boolean }) {
  const [step, setStep] = React.useState<Step>(initiallyEnabled ? "done" : "idle");
  const [enabledBefore, setEnabledBefore] = React.useState(initiallyEnabled);
  const [qr, setQr] = React.useState<string | null>(null);
  const [otpauthUri, setOtpauthUri] = React.useState<string | null>(null);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [code, setCode] = React.useState("");
  const [recoveryCodes, setRecoveryCodes] = React.useState<string[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [disableOpen, setDisableOpen] = React.useState(false);
  const [disablePassword, setDisablePassword] = React.useState("");
  const [disableCode, setDisableCode] = React.useState("");

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setStep("starting");
    try {
      const res = await fetch("/api/auth/mfa/enroll", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as EnrollmentResponse;
      if (res.status === 409) {
        setEnabledBefore(true);
        setStep("done");
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.message ?? "Two-factor setup could not start. Please try again.");
        setStep("idle");
        return;
      }
      setQr(data.qr ?? null);
      setOtpauthUri(data.otpauthUri ?? null);
      setSecret(data.secret ?? null);
      setStep("pending");
    } catch {
      setError("Two-factor setup could not start. Please try again.");
      setStep("idle");
    } finally {
      setBusy(false);
    }
  }

  async function activate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const digits = code.replace(/\D/g, "");
    if (digits.length !== 6) {
      setError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setBusy(true);
    setError(null);
    setStep("activating");
    try {
      const res = await fetch("/api/auth/mfa/enroll/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: digits }),
      });
      const data = (await res.json().catch(() => ({}))) as EnrollmentResponse;
      if (!res.ok || !data.ok) {
        setError(data.message ?? "That code didn't work. Try the current one.");
        setStep("pending");
        return;
      }
      setRecoveryCodes(data.recoveryCodes ?? []);
      setQr(null);
      setSecret(null);
      setOtpauthUri(null);
      setCode("");
      setStep("done");
    } catch {
      setError("Verification failed. Please try again.");
      setStep("pending");
    } finally {
      setBusy(false);
    }
  }

  async function disable(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/auth/mfa/disable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: disablePassword, code: disableCode }) });
      const data = (await res.json().catch(() => ({}))) as EnrollmentResponse;
      if (!res.ok || !data.ok) { setError(data.message ?? "Two-factor authentication could not be disabled."); setBusy(false); return; }
      setEnabledBefore(false); setDisableOpen(false); setDisablePassword(""); setDisableCode(""); setStep("idle");
    } catch { setError("Two-factor authentication could not be disabled. Please try again."); }
    setBusy(false);
  }

  return (
    <div>
      {error && (
        <Alert tone="danger" title="Two-factor authentication">
          {error}
        </Alert>
      )}

      {step === "idle" && (
        <>
          <p>
            Add a second step at sign-in with an authenticator app. Your password alone
            will no longer be enough to access this account.
          </p>
          {enabledBefore ? (
            <p className="tb-auth__help">
              Two-factor authentication is already on for this account.
            </p>
          ) : (
            <Button onClick={start} disabled={busy}>
              {busy ? "Starting…" : "Set up authenticator app"}
            </Button>
          )}
        </>
      )}

      {step === "starting" && <p>Preparing your authenticator setup…</p>}

      {step === "pending" && (
        <form onSubmit={activate} className="tb-auth__form">
          <p>
            Scan this code with your authenticator app, then enter the six-digit code it
            shows to finish.
          </p>

          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL, no loader
            <img
              src={qr}
              alt="QR code for authenticator app setup"
              width={240}
              height={240}
              style={{ display: "block", margin: "16px auto", imageRendering: "pixelated" }}
            />
          ) : (
            <Alert tone="warning" title="QR code unavailable">
              Your camera can&apos;t be used for setup right now — enter the key below
              manually instead.
            </Alert>
          )}

          {secret && (
            <div>
              <p className="tb-auth__help">Or enter this key manually:</p>
              <p
                aria-label="Manual setup key"
                style={{ fontFamily: "monospace", letterSpacing: "0.15em", wordBreak: "break-all" }}
              >
                {secret}
              </p>
              {otpauthUri && (
                <p className="tb-auth__help">
                  Account: TeamBaze · Time-based · 6 digits · 30 seconds
                </p>
              )}
            </div>
          )}

          <TextInput
            label="6-digit code"
            id="mfa-enroll-code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <Button type="submit" fullWidth disabled={busy}>
            {busy ? "Verifying…" : "Turn on two-factor authentication"}
          </Button>
        </form>
      )}

      {step === "activating" && <p>Checking your code…</p>}

      {step === "done" && (
        <>
          {recoveryCodes.length > 0 ? (
            <>
              <Alert tone="success" title="Two-factor authentication is on">
                Save these recovery codes now — each works once and they will not be
                shown again.
              </Alert>
              <ul aria-label="Recovery codes">
                {recoveryCodes.map((c) => (
                  <li key={c} style={{ fontFamily: "monospace", letterSpacing: "0.1em" }}>
                    {c}
                  </li>
                ))}
              </ul>
              <p className="tb-auth__help">
                Store them somewhere safe and offline. Sign in with your password plus a
                code from your authenticator app; use a recovery code if you lose the app.
              </p>
            </>
          ) : (
            <>
              <p>Two-factor authentication is already on for this account. To change device or key, disable it first and set it up again.</p>
              {!disableOpen ? <Button variant="secondary" onClick={() => setDisableOpen(true)}>Disable authenticator</Button> : <form className="tb-auth__form" onSubmit={disable}><TextInput label="Current password" id="mfa-disable-password" type="password" value={disablePassword} onChange={(e) => setDisablePassword(e.target.value)} required /><TextInput label="Current authenticator code" id="mfa-disable-code" inputMode="numeric" value={disableCode} onChange={(e) => setDisableCode(e.target.value)} placeholder="123456" required /><div className="tb-operations-tabs"><Button type="submit" variant="destructive" disabled={busy || !disablePassword || disableCode.replace(/\D/g, "").length !== 6}>{busy ? "Disabling…" : "Disable authenticator"}</Button><Button type="button" variant="secondary" onClick={() => setDisableOpen(false)}>Cancel</Button></div></form>}
            </>
          )}
        </>
      )}
    </div>
  );
}
