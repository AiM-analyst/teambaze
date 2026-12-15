import { Alert, Badge, Card, Tabs } from "@teambaze/ui";
import { eq } from "drizzle-orm";
import { clubs, getDb } from "@teambaze/database";
import { BrandingForm } from "../../../components/onboarding/OnboardingFlow";
import { ClubProfileEditor } from "../../../components/operations/ClubProfileEditor";
import { MfaEnrollment } from "../../../components/security/MfaEnrollment";
import { getCurrentUser } from "../../../lib/auth";
import { getWorkspace } from "../../../lib/club-workspace";
import { allIntegrationStatuses } from "../../../lib/integrations";
import { formatDate } from "../../../lib/club-workspace-format";
import { Building2, CreditCard, Globe, ShieldCheck, UsersRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: { section?: string } }) {
  const [session, workspace] = await Promise.all([getCurrentUser(), getWorkspace()]);

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view settings.
        </Alert>
      </div>
    );
  }

  const [club] = await getDb()
    .select()
    .from(clubs)
    .where(eq(clubs.id, workspace.club.id))
    .limit(1);

  if (!club) {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Club record not found">
          The active club could not be loaded. Select a club and try again.
        </Alert>
      </div>
    );
  }

  const canManageClub = workspace.permissions.includes("club.manage");
  const integrations = allIntegrationStatuses();
  const address = [club.address, club.city, club.state, club.country]
    .filter(Boolean)
    .join(", ");
  const contact = [club.contactEmail, club.contactPhone].filter(Boolean).join(" · ");

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Settings &amp; Club Profile</h1>
          </div>
          <p>Manage the identity, access and connected services for {club.name}.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Club tier">
            <Building2 size={20} aria-hidden="true" />
            {club.clubStatus}
          </span>
          <span className="tb-dash-select" aria-label="Currency">
            <CreditCard size={20} aria-hidden="true" />
            {club.currency}
          </span>
        </div>
      </div>

      <Tabs
        key={`${club.id}-${searchParams.section ?? "profile"}`}
        label="Club settings sections"
        defaultTab={searchParams.section === "branding" && canManageClub ? "branding" : "profile"}
        tabs={[
          {
            id: "profile",
            label: "Club Profile",
            panel: (
              <Card>
                <div className="tb-cardhead">
                  <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                    <span className="tb-dash-kpiicon" aria-hidden="true">
                      <Building2 size={20} />
                    </span>
                    <div>
                      <h2>Club profile</h2>
                      <p className="tb-dash-caption">Registered details for this club</p>
                    </div>
                  </div>
                  <Badge tone="slate">{club.clubStatus}</Badge>
                </div>
                {workspace.permissions.includes("club.manage") && (
                  <ClubProfileEditor clubId={club.id} profile={{
                    name: club.name, contactEmail: club.contactEmail ?? "",
                    contactPhone: club.contactPhone ?? "", websiteUrl: club.websiteUrl ?? "",
                  }} />
                )}
                <dl className="tb-kv">
                  <dt>Official name</dt><dd>{club.name}</dd>
                  <dt>Short code</dt><dd>{club.shortName || "Not set"}</dd>
                  <dt>Legal name</dt><dd>{club.legalName || "Not set"}</dd>
                  <dt>Headquarters</dt><dd>{address || "Not provided"}</dd>
                  <dt>Contact</dt><dd>{contact || "Not provided"}</dd>
                  <dt>Portal URL</dt><dd>{club.websiteUrl || "Not provided"}</dd>
                  <dt>Currency</dt><dd>{club.currency}</dd>
                  <dt>Time zone</dt><dd>{club.timezone}</dd>
                  <dt>Last updated</dt><dd>{formatDate(club.updatedAt)}</dd>
                </dl>
              </Card>
            ),
          },
          ...(canManageClub ? [{
            id: "branding",
            label: "Branding",
            panel: <BrandingForm clubId={club.id} initialLogo={club.logoUrl} initialPrimary={club.primaryColour}
              initialSecondary={club.secondaryColour} assets={[]} inSettings />,
          }] : []),
          {
            id: "roles",
            label: "Roles",
            panel: (
              <Card>
                <div className="tb-cardhead">
                  <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                    <span className="tb-dash-kpiicon" aria-hidden="true">
                      <UsersRound size={20} />
                    </span>
                    <div>
                      <h2>Your club access</h2>
                      <p className="tb-dash-caption">Roles and permissions on this membership</p>
                    </div>
                  </div>
                  <Badge tone="slate">{workspace.roles.length} roles</Badge>
                </div>
                {workspace.roles.length === 0 ? (
                  <p className="tb-list__sub">No club roles are assigned to your active membership.</p>
                ) : (
                  <ul className="tb-list">
                    {workspace.roles.map((role) => (
                      <li key={role}>
                        <p className="tb-list__title">{role.replaceAll("_", " ")}</p>
                      </li>
                    ))}
                  </ul>
                )}
                <dl className="tb-kv">
                  <dt>Permissions granted</dt><dd>{workspace.permissions.length}</dd>
                  <dt>Permission keys</dt><dd>{workspace.permissions.join(", ") || "None"}</dd>
                </dl>
              </Card>
            ),
          },
          {
            id: "integrations",
            label: "Integrations",
            panel: (
              <Card>
                <div className="tb-cardhead">
                  <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                    <span className="tb-dash-kpiicon" aria-hidden="true">
                      <Globe size={20} />
                    </span>
                    <div>
                      <h2>Connected services</h2>
                      <p className="tb-dash-caption">Read from this deployment&apos;s environment</p>
                    </div>
                  </div>
                  <Badge tone="slate">
                    {integrations.filter((integration) => integration.configured).length} of{" "}
                    {integrations.length} configured
                  </Badge>
                </div>
                <p className="tb-auth__help">
                  These are read from this deployment&apos;s environment. Nothing here is simulated:
                  an unconfigured service is shown as unavailable rather than as a button that does nothing.
                </p>
                <ul className="tb-list">
                  {integrations.map((integration) => (
                    <li key={integration.key} className="tb-list__item">
                      <div className="tb-list__main">
                        <p className="tb-list__title">{integration.name}</p>
                        <p className="tb-list__sub">{integration.capability}</p>
                        <p className="tb-list__sub">{integration.note}</p>
                        {!integration.configured && integration.missing.length > 0 && (
                          <p className="tb-list__sub">
                            Missing: {integration.missing.join(", ")}
                          </p>
                        )}
                      </div>
                      <Badge tone={integration.configured ? "mint" : "slate"}>
                        {integration.configured ? "configured" : "not configured"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            ),
          },
          {
            id: "security",
            label: "Security",
            panel: (
              <Card>
                <div className="tb-cardhead">
                  <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
                    <span className="tb-dash-kpiicon" aria-hidden="true">
                      <ShieldCheck size={20} />
                    </span>
                    <div>
                      <h2>Your account security</h2>
                      <p className="tb-dash-caption">Two-factor authentication for your account</p>
                    </div>
                  </div>
                  <Badge tone={session?.user.mfaEnabled ? "mint" : "slate"}>
                    {session?.user.mfaEnabled ? "Two-factor on" : "Two-factor off"}
                  </Badge>
                </div>
                <MfaEnrollment initiallyEnabled={Boolean(session?.user.mfaEnabled)} />
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
