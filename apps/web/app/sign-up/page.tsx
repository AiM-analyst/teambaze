import { isGoogleConfigured } from "@teambaze/auth";
import { AuthShell, AuthStage } from "../../components/auth/AuthShell";
import { SignUpForm } from "../../components/auth/SignUpForm";
import { ArrowRight, Check } from "lucide-react";

/* Registration — real account creation via /api/auth/signup.
 * One central account; club roles come from invitations/approvals only. */
export default function SignUpPage() {
  return (
    <AuthShell
      active="sign-up"
      stage={
        <AuthStage
          live="Step 1 of 4 · Create account"
          kicker="Verified accounts only"
          title="Create your account, then verify it"
          body="One account per person. Verify your email, sign in, then create or join your club. Staff and admin roles are granted by club invitation only — never by public signup."
          metrics={[
            { value: "1", label: "Create account" },
            { value: "2", label: "Verify email · 15 min code" },
            { value: "3", label: "Sign in & set up club" },
          ]}
          foot="— one verified identity per person."
        />
      }
    >
      <p className="tb-auth__eyebrow">Step 1 of 4 · Create account</p>
      <div>
        <h1>Create your TeamBaze account</h1>
        <p className="tb-auth__lede">
          Manage operations, rosters, fixtures, and revenue across your entire
          sports organisation from a single hub.
        </p>
      </div>
      <p className="tb-auth__switch">
        Already registered? <a href="/sign-in">Sign in <ArrowRight size={16} aria-hidden="true" /></a>
      </p>
      <SignUpForm googleEnabled={isGoogleConfigured()} />
      <div className="tb-auth__trust">
        <span><Check size={16} aria-hidden="true" /> Secure password hashing</span>
        <span><Check size={16} aria-hidden="true" /> One account for every club</span>
      </div>
    </AuthShell>
  );
}
