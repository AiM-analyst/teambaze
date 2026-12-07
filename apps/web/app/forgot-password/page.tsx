import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { ForgotForm } from "../../components/auth/ForgotForm";
import { Check } from "lucide-react";

/* Password recovery request — generic dispatched state, no enumeration. */
export default function ForgotPasswordPage() {
  return (
    <AuthShell
      active="recovery"
      stage={
        <AuthStage
          live="Matchday Infrastructure Active"
          kicker="Continuous Operation"
          title="Zero Interruption to Your Match Schedule"
          body="Recover your access so your coaches, referees, and team administrators never miss a fixture whistle."
          metrics={[
            { value: "Single-use", label: "Reset links" },
            { value: "60 min", label: "Link expiry" },
            { value: "Guided", label: "Step-by-step help" },
          ]}
          foot="— recovery that keeps the game moving."
        />
      }
    >
      <p className="tb-auth__switch">
        <a href="/sign-in">Back to Sign In</a>
      </p>
      <div>
        <h1>Forgot your password?</h1>
        <p className="tb-auth__lede">
          No problem. Enter your registered account email and we will send you
          secure password reset instructions.
        </p>
      </div>
      <ForgotForm />
      <div className="tb-auth__trust">
        <span><Check size={16} aria-hidden="true" /> Single-use reset links</span>
        <span><Check size={16} aria-hidden="true" /> No account enumeration</span>
      </div>
      <p className="tb-auth__help">
        Organisation uses SSO? Sign in with your enterprise credentials instead. ·{" "}
        <a href="/entry-points">Contact Support</a>
      </p>
    </AuthShell>
  );
}
