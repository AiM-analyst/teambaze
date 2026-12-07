import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { ResetForm } from "../../components/auth/ResetForm";
import { Check } from "lucide-react";

/* Set a new password via the one-time link — revokes all other sessions. */
export default function ResetPasswordPage() {
  return (
    <AuthShell
      active="recovery"
      stage={
        <AuthStage
          live="Live Security Telemetry"
          kicker="Enterprise-Grade Protection"
          title="Security that travels with your teams"
          body="Protecting player records, payment routing, and scoresheets with hashed credentials and single-use recovery links."
          metrics={[
            { value: "Single-use", label: "Reset links" },
            { value: "60 min", label: "Link expiry" },
            { value: "All devices", label: "Signed out on reset" },
          ]}
          foot="— security that never misses a whistle."
        />
      }
    >
      <p className="tb-auth__eyebrow">Account Recovery · Secure Protocol</p>
      <div>
        <h1>Create a new password</h1>
        <p className="tb-auth__lede">
          Your new password must be different from previous passwords used on
          TeamBaze.
        </p>
      </div>
      <ResetForm />
      <div className="tb-auth__trust">
        <span><Check size={16} aria-hidden="true" /> Encrypted in transit</span>
        <span><Check size={16} aria-hidden="true" /> All sessions signed out on reset</span>
      </div>
    </AuthShell>
  );
}
