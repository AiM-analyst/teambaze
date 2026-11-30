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
          live="TeamBaze Multi-Sport Grid"
          kicker="Safeguarding & Compliance First"
          title="Verified identities across every team"
          body="Verified contact details, credential checks, and emergency contact access across all teams."
          metrics={[
            { value: "Single-use", label: "Codes & links" },
            { value: "15 min", label: "Code expiry" },
            { value: "Verified", label: "Safeguarded access" },
          ]}
          foot="— safeguarding-aware onboarding."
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
