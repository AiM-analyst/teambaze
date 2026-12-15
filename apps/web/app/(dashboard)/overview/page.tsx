import { Alert, Badge } from "@teambaze/ui";
import { getDb, getClubDashboardData, listClubFixtures } from "@teambaze/database";
import { ArrowDownRight, ArrowRight, CalendarDays, ClipboardList, Globe, Settings2, Users, UsersRound } from "lucide-react";
import { activityLabel, formatCount, formatRelativeDay, getWorkspace } from "../../../lib/club-workspace";
import "./overview.css";

export const dynamic = "force-dynamic";

export default async function OverviewPage() {
  const workspace = await getWorkspace();
  if (!workspace?.club) return <Alert tone="warning" title="No active club">Join or create a club to open its dashboard.</Alert>;

  const { club, permissions } = workspace;
  const can = (permission: string) => permissions.includes(permission);
  const now = new Date();
  const db = getDb();
  const [result, upcoming] = await Promise.all([
    getClubDashboardData(db, club.id, now).catch(() => null),
    can("fixtures.view") ? listClubFixtures(db, club.id, { from: now, limit: 3 }).catch(() => null) : [],
  ]);
  if (!result) return <Alert tone="danger" title="Dashboard unavailable">Reload the page to try again.</Alert>;

  const { summary, registrations, activity } = result;
  const accent = /^#[0-9a-f]{6}$/i.test(club.primaryColour ?? "") ? club.primaryColour : undefined;
  const stats = [
    { allowed: can("members.view"), title: "Members", count: summary.totalMembers, detail: `${formatCount(summary.activeMembers)} active`, href: "/members", icon: Users },
    { allowed: can("teams.view"), title: "Teams", count: summary.totalTeams, detail: "Club squads", href: "/teams", icon: UsersRound },
    { allowed: can("fixtures.view"), title: "Upcoming fixtures", count: summary.upcomingFixtures, detail: "Scheduled matches", href: "/fixtures", icon: CalendarDays },
    { allowed: can("members.view"), title: "Pending applications", count: summary.pendingApplications, detail: "Awaiting review", href: "/members", icon: ClipboardList },
  ].filter((item) => item.allowed);
  const starterActions = [
    { show: can("club.manage") && !club.logoUrl, text: "Add your club crest", detail: "Set your club colours and branding.", href: "/settings?section=branding", icon: Settings2 },
    { show: can("teams.manage") && summary.totalTeams === 0, text: "Add your first team", detail: "Create the squad you’ll select on matchday.", href: "/teams", icon: UsersRound },
    { show: can("fixtures.manage") && summary.totalTeams > 0 && summary.upcomingFixtures === 0, text: "Schedule a fixture", detail: "Add an opponent and match date.", href: "/fixtures?action=create", icon: CalendarDays },
    { show: can("website.manage"), text: "Manage club website", detail: "Edit your design, pages and media.", href: "/website", icon: Globe },
  ].filter((action) => action.show);

  return (
    <div className="tb-page tb-club-home">
      <section className="tb-club-home__hero" style={accent ? { borderInlineStartColor: accent } : undefined}>
        <div className="tb-club-home__identity">
          <span className="tb-club-home__crest">
            {club.logoUrl ? <img src={club.logoUrl} alt="" width={68} height={68} /> : club.name.trim().charAt(0).toUpperCase()}
          </span>
          <div><p>Club overview</p><h1>{club.name}</h1></div>
        </div>
        <div className="tb-club-home__actions">
          {can("website.view") && <a href="/website">Website builder <ArrowDownRight size={17} aria-hidden="true" /></a>}
          {can("fixtures.manage") && summary.totalTeams > 0 && <a className="tb-club-home__primary" href="/fixtures?action=create">Add fixture <ArrowRight size={17} aria-hidden="true" /></a>}
          {can("teams.manage") && summary.totalTeams === 0 && <a className="tb-club-home__primary" href="/teams">Set up teams <ArrowRight size={17} aria-hidden="true" /></a>}
        </div>
      </section>
      {stats.length > 0 && <section className="tb-club-home__stats" aria-label="Club metrics">
        {stats.map(({ title, count, detail, href, icon: Icon }) => (
          <a href={href} key={title} className="tb-club-home__stat">
            <span><Icon size={19} aria-hidden="true" />{title}<ArrowRight size={15} aria-hidden="true" /></span>
            <strong>{formatCount(count)}</strong>
            <small>{detail}</small>
          </a>
        ))}
      </section>}
      <div className="tb-club-home__grid">
        {can("fixtures.view") && <section className="tb-club-home__panel">
          <div className="tb-club-home__panel-head"><h2>Coming up</h2><a href="/fixtures">All fixtures</a></div>
          {!upcoming ? <p>Fixtures could not be loaded. <a href="/fixtures">Open the fixtures page</a></p> : upcoming.length > 0 ? <ul>
            {upcoming.map((fixture) => <li key={fixture.id}>
              <a className="tb-club-home__row" href={`/fixtures?match=${fixture.id}`}>
                <CalendarDays size={18} aria-hidden="true" />
                <span><strong>{fixture.homeTeamName ?? "Home team"} vs {fixture.awayTeamName ?? "Away team"}</strong>
                <small>{fixture.scheduledAt && new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" }).format(fixture.scheduledAt)}{fixture.venueName && ` · ${fixture.venueName}`}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </a>
            </li>)}
          </ul> : <p>No upcoming fixtures. Scheduled matches will appear here.</p>}
        </section>}
        {starterActions.length > 0 && <section className="tb-club-home__panel">
          <div className="tb-club-home__panel-head"><h2>Club tasks</h2></div>
          <ul>{starterActions.map(({ text, detail, href, icon: Icon }) => <li key={text}>
            <a className="tb-club-home__row" href={href}><Icon size={18} aria-hidden="true" />
              <span><strong>{text}</strong><small>{detail}</small></span><ArrowRight size={16} aria-hidden="true" />
            </a>
          </li>)}</ul>
        </section>}
        {can("members.view") && <section className="tb-club-home__panel">
          <div className="tb-club-home__panel-head"><h2>Recent memberships</h2><a href="/members">View members</a></div>
          {registrations.length ? <ul>{registrations.map((member) => <li className="tb-club-home__record" key={member.membershipId}>
            <span><strong>{member.name}</strong><small>Joined {formatRelativeDay(member.createdAt)}</small></span>
            <Badge tone={member.status === "active" ? "mint" : "slate"}>{member.status}</Badge>
          </li>)}</ul> : <p>New memberships will appear here.</p>}
        </section>}
        {can("club.manage") && <section className="tb-club-home__panel">
          <div className="tb-club-home__panel-head"><h2>Recent activity</h2></div>
          {activity.length ? <ul>{activity.map((entry) => <li className="tb-club-home__record" key={entry.id}>
            <span><strong>{activityLabel(entry.action)}</strong><small>{entry.actorName}</small></span>
            <small>{formatRelativeDay(entry.createdAt)}</small>
          </li>)}</ul> : <p>Changes made in this workspace will appear here.</p>}
        </section>}
      </div>
    </div>
  );
}
