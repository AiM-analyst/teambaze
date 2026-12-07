import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { VerifyForm } from "../../components/auth/VerifyForm";

/* Email verification — 6-digit OTP + link via /api/auth/verify. */
export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams?: { email?: string };
}) {
  return (
    <AuthShell
      active="sign-up"
      stage={
        <AuthStage
          live="Step 2 of 4 · Verify email"
          kicker="Safeguarding & Compliance First"
          title="Enter the code we emailed you"
          body="Your 6-digit code and link expire 15 minutes after signup. After verification you sign in and create or join your club."
          metrics={[
            { value: "6-digit", label: "Code or link" },
            { value: "15 min", label: "Expires after signup" },
            { value: "Next", label: "Sign in & set up club" },
          ]}
          foot="— then sign in to continue setup."
        />
      }
    >
      <p className="tb-auth__eyebrow">
        <span className="tb-pulse" aria-hidden="true" /> Awaiting Auth
      </p>
      <div>
        <h1>Verify your email address</h1>
      </div>
      <VerifyForm initialEmail={searchParams?.email ?? ""} />
      <p className="tb-auth__help">
        For safeguarding and verified access, email confirmation is mandatory.
      </p>
    </AuthShell>
  );
}
