import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { SignInForm } from "../../components/auth/SignInForm";

/* Sign in — real credential authentication via /api/auth/signin. */
export default function SignInPage({
  searchParams,
}: {
  searchParams?: { next?: string; email?: string };
}) {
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
      </div>
      <p className="tb-auth__switch">
        New to TeamBaze? <a href="/sign-up">Create an account →</a>
      </p>
      <SignInForm initialEmail={searchParams?.email ?? ""} next={searchParams?.next ?? ""} />
      <div className="tb-auth__trust">
        <span>✓ Secure session cookies</span>
        <span>✓ Account lockout protection</span>
      </div>
      <p className="tb-auth__help">
        Trouble signing in? Contact your organisation administrator or Support.
      </p>
    </AuthShell>
  );
}
