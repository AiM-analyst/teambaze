import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { SignUpForm } from "../../components/auth/SignUpForm";

/* Registration — real account creation via /api/auth/signup.
 * One central account; club roles come from invitations/approvals only. */
export default function SignUpPage() {
  return (
    <AuthShell
      active="sign-up"
      stage={
        <AuthStage
          live="One Account, Every Team"
          kicker="Verified Operator"
          title="Run your whole club from one account"
          body="Operations, rosters, fixtures, and revenue across your entire sports organisation — players, parents, fans and staff all sign in the same way."
          metrics={[
            { value: "One", label: "Shared identity" },
            { value: "Every", label: "Team in one hub" },
            { value: "Invite", label: "Staff roles only" },
          ]}
          foot="— Stadium Operations Engine."
        />
      }
    >
      <p className="tb-auth__eyebrow">Organisational Registration</p>
      <div>
        <h1>Create your TeamBaze account</h1>
        <p className="tb-auth__lede">
          Manage operations, rosters, fixtures, and revenue across your entire
          sports organisation from a single hub.
        </p>
      </div>
      <p className="tb-auth__switch">
        Already registered? <a href="/sign-in">Sign in →</a>
      </p>
      <SignUpForm />
      <div className="tb-auth__trust">
        <span>✓ Secure password hashing</span>
        <span>✓ One account for every club</span>
      </div>
    </AuthShell>
  );
}
