import { isGoogleConfigured } from "@teambaze/auth";
import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { SignInForm } from "../../components/auth/SignInForm";
import { ArrowRight, Check } from "lucide-react";

/* Codes returned by /api/auth/google/callback → human copy. Unknown codes
 * fall through to a generic message so a stray query param never renders raw. */
const OAUTH_ERROR_COPY: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled. Use email below, or try again.",
  google_state_invalid: "That sign-in attempt expired. Please start again.",
  google_exchange_failed: "Google couldn't complete the sign-in. Please try again.",
  google_userinfo_failed: "Google didn't return account details. Please try again.",
  google_email_unverified:
    "Your Google email isn't verified, so it can't be linked to an existing account. Verify it with Google, or sign in with your password.",
  google_unavailable: "Google sign-in isn't configured on this deployment — use email.",
  google_account_unavailable:
    "That account is currently unavailable. Contact support for help.",
};

/* Sign in — real credential authentication via /api/auth/signin. */
export default function SignInPage({
  searchParams,
}: {
  searchParams?: { next?: string; email?: string; error?: string; account_deleted?: string };
}) {
  const oauthError = searchParams?.error
    ? OAUTH_ERROR_COPY[searchParams.error] ?? "Google sign-in failed. Please try again."
    : undefined;
  return (
    <AuthShell
      active="sign-in"
      stage={
        <AuthStage
          live="Live Telemetry: Squads Active Today"
          kicker="System Broadcast"
          title="Matchday Readiness at Your Fingertips"
          body="Real-time team rosters, score updates, and shared scheduling for youth and pro clubs."
          metrics={[
            { value: "Live", label: "Team rosters" },
            { value: "Instant", label: "Score updates" },
            { value: "One", label: "Shared schedule" },
          ]}
          foot="— Everything Behind the Game."
        />
      }
    >
      <p className="tb-auth__eyebrow">
        <span className="tb-pulse" aria-hidden="true" /> Sports Operations Gateway
      </p>
      <div>
        <h1>Welcome back</h1>
        <p className="tb-auth__lede">
          Sign in to access your sports organisation, teams, and matchday operations.
        </p>
        {searchParams?.account_deleted === "1" && (
          <p className="tb-auth__help" role="status">
            Your account has been deleted. Club records were retained for organisational continuity.
          </p>
        )}
      </div>
      <p className="tb-auth__switch">
        New to TeamBaze? <a href="/sign-up">Create an account <ArrowRight size={16} aria-hidden="true" /></a>
      </p>
      <SignInForm
        initialEmail={searchParams?.email ?? ""}
        next={searchParams?.next ?? ""}
        googleEnabled={isGoogleConfigured()}
        initialError={oauthError ?? ""}
      />
      <div className="tb-auth__trust">
        <span><Check size={16} aria-hidden="true" /> Secure session cookies</span>
        <span><Check size={16} aria-hidden="true" /> Account lockout protection</span>
      </div>
      <p className="tb-auth__help">
        Trouble signing in? Contact your organisation administrator or Support.
      </p>
    </AuthShell>
  );
}
