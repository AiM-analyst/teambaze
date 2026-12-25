"use client";

import * as React from "react";
import Link from "next/link";
import { Alert, Badge, Button, Card } from "@teambaze/ui";
import { Building2, CheckCircle2, Globe2, Mail, ShieldCheck } from "lucide-react";
import { BrandingForm } from "../onboarding/OnboardingFlow";
import { ClubProfileEditor } from "../operations/ClubProfileEditor";
import { IntegrationsPanel } from "./IntegrationsPanel";
import { UserProfileEditor } from "./UserProfileEditor";
import { WebsiteDomains } from "../website/WebsiteDomains";
import "../website/website.css";
import type { IntegrationStatus } from "../../lib/integrations";

export type SettingsFlowSection = "access" | "website" | "automated" | "club" | "navigation" | "domain" | "ssl" | "email" | "social" | "roundup" | "comments" | "seasons";

type Profile = {
  name: string;
  contactEmail: string;
  contactPhone: string;
  websiteUrl: string;
  address: string;
  city: string;
  state: string;
  country: string;
  homeVenueName?: string;
};

type Props = {
  clubId: string;
  clubName: string;
  clubStatus: string;
  currency: string;
  timezone: string;
  logoUrl: string | null;
  primaryColour: string | null;
  secondaryColour: string | null;
  profile: Profile;
  address: string;
  contact: string;
  permissions: string[];
  roles: string[];
  user: { firstName: string; lastName: string; displayName: string; email: string; profileImageUrl: string };
  mfaEnabled: boolean;
  integrations: IntegrationStatus[];
  initialSection: SettingsFlowSection;
};

function ActionCard({ title, body, href, label = "Open" }: { title: string; body: string; href?: string; label?: string }) {
  return <Card><div className="tb-cardhead"><div><h2>{title}</h2><p className="tb-dash-caption">{body}</p></div>{href && <Link className="tb-btn tb-btn--secondary tb-btn--md" href={href}>{label}</Link>}</div></Card>;
}

function StatusCard({ title, body, status = "Ready" }: { title: string; body: string; status?: string }) {
  return <Card><div className="tb-cardhead"><div><h2>{title}</h2><p className="tb-dash-caption">{body}</p></div><Badge tone={status === "Ready" ? "mint" : "slate"}>{status}</Badge></div></Card>;
}

export function SettingsFlowWorkspace(props: Props) {
  const [domainsOpen, setDomainsOpen] = React.useState(false);
  const canManage = props.permissions.includes("club.manage");
  const canWebsiteView = props.permissions.includes("website.view");
  const canWebsiteManage = props.permissions.includes("website.manage");
  const section = props.initialSection;
  const heading = section === "access" ? "Access control" : section === "website" ? "Website settings" : section === "automated" ? "Automated messages" : section === "club" ? "Club information" : section === "navigation" ? "Navigation" : section === "domain" ? "Domain name" : section === "ssl" ? "SSL certificate" : section === "email" ? "Email addresses" : section === "social" ? "Social accounts" : section === "roundup" ? "Weekly roundup emails" : section === "comments" ? "Comments" : "Seasons";

  let content: React.ReactNode;
  if (section === "access") content = <>
    <Card><div className="tb-cardhead"><div><h2>Your access</h2><p className="tb-dash-caption">Roles and permissions are resolved from your active club membership.</p></div><Badge tone="slate">{props.roles.length} {props.roles.length === 1 ? "role" : "roles"}</Badge></div>{props.roles.length ? <ul className="tb-list">{props.roles.map((role) => <li key={role}><p className="tb-list__title">{role.replaceAll("_", " ")}</p></li>)}</ul> : <p className="tb-list__sub">No club roles are assigned.</p>}<dl className="tb-kv"><dt>Permissions granted</dt><dd>{props.permissions.length}</dd><dt>Permission keys</dt><dd>{props.permissions.join(", ") || "None"}</dd></dl></Card>
    <UserProfileEditor initial={{ ...props.user }} />
    <ActionCard title="Manage members and administrators" body="Invite people, review membership roles, and decide who can manage each club area." href="/members?view=database" label="Open membership" />
  </>;
  else if (section === "website") content = <>
    {!canWebsiteView && <Alert tone="warning" title="Website settings restricted">Your role does not include website access.</Alert>}
    {canWebsiteView && <>{canManage && <Card><div className="tb-cardhead"><div><h2>Brand and identity</h2><p className="tb-dash-caption">The same club colours and crest are used across the website and admin workspace.</p></div></div><BrandingForm clubId={props.clubId} initialLogo={props.logoUrl} initialPrimary={props.primaryColour} initialSecondary={props.secondaryColour} assets={[]} inSettings /></Card>}
    <ActionCard title="Design the website" body="Change the theme, homepage sections, and responsive presentation." href="/website?focus=design" label="Open design" />
    <ActionCard title="Manage site content" body="Move through homepage content, news, events, photos, videos, sponsors, documents, links, custom sections, staff and policies." href="/website?focus=content" label="Open site content" /></>}
  </>;
  else if (section === "automated") content = <>
    {canManage ? <><StatusCard title="Operational messages" body="Announcements are reviewed and sent from Communication → Compose. No automated message is sent without an administrator action." status="Manual review" />
    <ActionCard title="Create a member update" body="Select an audience, preview recipients, ask TeamBaze for a draft, then send in-app and by email." href="/communications?view=compose" label="Compose update" />
    <ActionCard title="Review delivery history" body="See one delivery status per recipient and investigate failures." href="/communications?view=sent" label="Open sent" /></> : <Alert tone="warning" title="Automated messages restricted">Club management permission is required to create or review outbound messages.</Alert>}
  </>;
  else if (section === "club") content = <>
    <Card><div className="tb-cardhead"><div><h2>Club information</h2><p className="tb-dash-caption">Registered details for {props.clubName}.</p></div><Badge tone="slate">{props.clubStatus}</Badge></div>{canManage ? <ClubProfileEditor clubId={props.clubId} profile={props.profile} /> : <Alert tone="info" title="Read-only club information">Only a club administrator can edit these details.</Alert>}<dl className="tb-kv"><dt>Headquarters</dt><dd>{props.address || "Not provided"}</dd><dt>Contact</dt><dd>{props.contact || "Not provided"}</dd><dt>Currency</dt><dd>{props.currency}</dd><dt>Time zone</dt><dd>{props.timezone}</dd></dl></Card>
  </>;
  else if (section === "navigation") content = <>
    {canWebsiteManage ? <><ActionCard title="Website navigation" body="Open the site builder to reorder the public navigation and review page visibility." href="/website?focus=design" label="Open navigation" />
    <ActionCard title="Site content flow" body="Homepage, news, events, photos, videos, sponsors, documents, links, custom sections, staff and policies all share the same content workspace." href="/website?focus=content" label="Open content" /></> : <Alert tone="warning" title="Navigation restricted">Website management permission is required to change navigation.</Alert>}
  </>;
  else if (section === "domain") content = <>
    <Card><div className="tb-cardhead"><div><h2>Website addresses</h2><p className="tb-dash-caption">Connect a club domain, verify its DNS ownership, and keep the included TeamBaze address available while setup is in progress.</p></div><Globe2 size={24} aria-hidden="true" /></div>{canWebsiteManage ? <Button onClick={() => setDomainsOpen(true)}>Manage website addresses</Button> : <Alert tone="info" title="Domain changes restricted">Website management permission is required to add or verify a domain.</Alert>}</Card>
    {domainsOpen && <WebsiteDomains clubId={props.clubId} onClose={() => setDomainsOpen(false)} />}
  </>;
  else if (section === "ssl") content = <>
    <StatusCard title="HTTPS certificate" body="HTTPS is handled as part of the website domain connection. A custom domain remains on its current DNS until the connection is enabled." status="Platform managed" />
    {canWebsiteManage ? <ActionCard title="Check domain verification" body="Confirm ownership records and review the next connection step." href="/settings?section=domain" label="Open domain name" /> : <Alert tone="info" title="Read-only certificate status">A website administrator can review domain verification and certificate connection steps.</Alert>}
  </>;
  else if (section === "email") content = <>
    <Card><div className="tb-cardhead"><div><h2>Club email addresses</h2><p className="tb-dash-caption">Use this address for club contact and as the audience-facing reply point.</p></div><Mail size={24} aria-hidden="true" /></div><dl className="tb-kv"><dt>Primary contact</dt><dd>{props.profile.contactEmail || "Not configured"}</dd><dt>Phone</dt><dd>{props.profile.contactPhone || "Not configured"}</dd></dl><Link className="tb-btn tb-btn--secondary tb-btn--md" href="/settings?section=club">Edit club information</Link></Card>
    <IntegrationsPanel clubId={props.clubId} canManage={canManage} statuses={props.integrations} />
  </>;
  else if (section === "social") content = <>
    <StatusCard title="Social accounts" body="Social links are maintained as website content so visitors see the same destinations across the club site." status="Website managed" />
    {canWebsiteView && <ActionCard title="Add social links to the website" body="Open the website builder and add or edit a social block in the page layout." href="/website?focus=design" label="Open website design" />}
  </>;
  else if (section === "roundup") content = <>
    <StatusCard title="Weekly roundup emails" body="A scheduled roundup is not enabled for this club yet. Use Conversations for immediate, audience-targeted updates." status="Not scheduled" />
    {canManage && <ActionCard title="Send a club roundup now" body="Review the conversation feed, then compose a single announcement to the right audience." href="/communications?view=compose" label="Compose roundup" />}
  </>;
  else if (section === "comments") content = <>
    <StatusCard title="Comment moderation" body="Club-wide announcements currently use the moderated communication feed. Member comments are not published as a separate public channel." status="Moderated" />
    <ActionCard title="Review conversations" body="Read the latest club announcements and delivery history." href="/communications" label="Open conversations" />
  </>;
  else content = <>
    <ActionCard title="Competition seasons" body="Review the seasons used by fixtures, results, and league reporting." href="/seasons" label="Open seasons" />
    <Card><div className="tb-cardhead"><div><h2>Settings flow complete</h2><p className="tb-dash-caption">Season records remain in the dedicated matchday workspace so changes are reflected in fixtures and results.</p></div><CheckCircle2 size={24} aria-hidden="true" /></div></Card>
  </>;

  return <div className="tb-page">
    <div className="tb-page__head"><div><div className="tb-row" style={{ gap: "var(--d-space-sm)" }}><h1>{heading}</h1></div><p>Follow the settings path from club identity and access through website, communications, domains, and matchday configuration.</p></div><div className="tb-dash-toolbar"><span className="tb-dash-select"><Building2 size={18} aria-hidden="true" />{props.clubName}</span><span className="tb-dash-select"><ShieldCheck size={18} aria-hidden="true" />{canManage ? "Administrator" : "Viewer"}</span></div></div>
    {!canManage && section !== "access" && <Alert tone="warning" title="Read-only settings">You can review this area. A club administrator is required to make changes.</Alert>}
    {content}
  </div>;
}
