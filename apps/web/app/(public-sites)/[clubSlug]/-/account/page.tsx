import { getDb, getPublicSite } from "@teambaze/database";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CircleUserRound, LayoutDashboard, ShieldCheck, UsersRound, WalletCards, Globe2 } from "lucide-react";
import { getClubAccess, getCurrentUser } from "../../../../../lib/auth";
import { ClubWorkspaceLink } from "./ClubWorkspaceLink";
import { isFanOnlyMembership } from "../../../../../lib/fan-access";
import "../../public-site.css";

export const dynamic = "force-dynamic";

export default async function ClubAccount({ params }: { params: { clubSlug: string } }) {
  const site = await getPublicSite(getDb(), params.clubSlug);
  if (!site) notFound();

  const home = `/${site.clubSlug}`;
  const session = await getCurrentUser();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(`${home}/-/account`)}`);
  const access = await getClubAccess(site.clubId);
  const fanOnly = access ? isFanOnlyMembership(access.access.membershipType, access.access.roles) : false;

  return (
    <main className="tb-public tb-public--account">
      <div className="tb-public__account-topline"><a href={home}><ArrowLeft size={16} /> Back to {site.clubName}</a><span>Member area</span></div>
      <section className="tb-public__account-hero">
        <span className="tb-public__eyebrow">{site.clubName}</span>
        <h1>Your club account</h1>
        <p>One place for your club workspace, teams, fixtures and member services.</p>
      </section>
      <section className="tb-public__account-panel">
        <div className="tb-public__account-panel-head"><div><span className="tb-public__eyebrow">Welcome back</span><h2>Choose where to go next</h2></div><ShieldCheck size={24} /></div>
        {access ? (
          <div className="tb-public__account-grid">
            {(access.access.permissions.has("club.manage") || access.access.roles.includes("finance_officer")) && (
              <ClubWorkspaceLink icon={<LayoutDashboard />} clubId={site.clubId} destination="/overview">Manage club<small>Dashboard, members and operations</small></ClubWorkspaceLink>
            )}
            {access.access.permissions.has("website.view") && (
              <ClubWorkspaceLink icon={<Globe2 />} clubId={site.clubId} destination="/website">Website builder<small>Edit pages, media and domains</small></ClubWorkspaceLink>
            )}
            {access.access.roles.some((role) => role === "coach" || role === "team_manager") && (
              <ClubWorkspaceLink icon={<UsersRound />} clubId={site.clubId} destination="/coach">Team operations<small>Squads, fixtures and attendance</small></ClubWorkspaceLink>
            )}
            {!fanOnly && <ClubWorkspaceLink icon={<CircleUserRound />} clubId={site.clubId} destination="/player">Player portal<small>Your schedule, payments and updates</small></ClubWorkspaceLink>}
            {fanOnly && <div className="tb-public__account-empty"><p>Fans follow fixtures, teams and club updates from this public club site. No TeamBaze workspace is needed.</p><a className="tb-public__button" href={home}>View public club site <ArrowUpRight size={17} /></a></div>}
            {access.access.roles.includes("finance_officer") && <ClubWorkspaceLink icon={<WalletCards />} clubId={site.clubId} destination="/overview">Finance<small>Payments and club finance</small></ClubWorkspaceLink>}
          </div>
        ) : (
          <div className="tb-public__account-empty"><p>Contact the club for an invitation or use a club registration code to join this workspace.</p><a className="tb-public__button" href="/welcome/join">Join using a code or invitation <ArrowUpRight size={17} /></a></div>
        )}
      </section>
      <footer className="tb-public__account-foot"><a href={home}>Return to the public club site</a><span>TeamBaze club account</span></footer>
    </main>
  );
}
