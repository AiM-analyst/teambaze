import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { clubs, getCoachDashboard, getDb } from "@teambaze/database";
import { ArrowUpRight, CalendarDays, ClipboardCheck, Megaphone, UsersRound } from "lucide-react";
import { getCoachWorkspace } from "../../../../lib/coach-workspace";
import "./manager.css";
export const dynamic = "force-dynamic";
export default async function ManagerPage() {
  const context = await getCoachWorkspace();
  if (!context?.workspace.club) redirect("/welcome");
  if (!context.workspace.roles.includes("team_manager")) redirect("/coach");
  const { workspace } = context;
  const data = await getCoachDashboard(getDb(), workspace.club!.id, workspace.user.id);
  const [club] = await getDb().select({ timezone: clubs.timezone }).from(clubs).where(eq(clubs.id, workspace.club!.id));
  const date = (value: Date | null) => value ? value.toLocaleString("en-GB", { timeZone: club?.timezone ?? "Europe/London", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Date to be confirmed";
  const next = data.nextFixture;
  return <div className="tb-page tb-manager">
    <header className="tb-manager__head"><div><span className="tb-manager__eyebrow">{workspace.club!.name} / Team operations</span><h1>Ready for the next match.</h1><p>Your squads, matchday preparation and club notices in one place.</p></div><a className="tb-manager__primary" href="/coach/communications"><Megaphone size={18}/> Team notices <ArrowUpRight size={16}/></a></header>
    <div className="tb-manager__metrics">{[[UsersRound,"Assigned teams",data.squadCount],[ClipboardCheck,"Squad players",data.athleteCount],[CalendarDays,"Upcoming fixtures",data.upcomingFixtures.length]].map(([Icon,label,value]) => { const MetricIcon = Icon as typeof UsersRound; return <div key={String(label)}><MetricIcon size={20}/><span>{String(label)}</span><strong>{String(value)}</strong></div>; })}</div>
    <div className="tb-manager__layout"><section className="tb-manager__panel"><span className="tb-manager__eyebrow">Next matchday</span>{next ? <><h2>{next.homeTeamName ?? "Home team"}<span>vs</span>{next.awayTeamName ?? "Opponent to be confirmed"}</h2><p>{date(next.scheduledAt)} · {next.venueName ?? "Venue to be confirmed"}</p><a className="tb-manager__primary" href={`/coach/fixtures/${next.id}`}>Open matchday <ArrowUpRight size={18}/></a></> : <><h2>The next match starts here.</h2><p>{data.squadCount ? "No upcoming fixtures are scheduled for your assigned teams." : "Ask your club administrator to assign you to a team. Your players and fixtures will then appear here."}</p></>}
      <div className="tb-manager__tasks"><h3>Matchweek preparation</h3><a href="/coach/squads"><UsersRound size={20}/><div><strong>Review your roster</strong><span>Check the players assigned to your teams.</span></div><ArrowUpRight size={18}/></a><a href="/coach/fixtures"><CalendarDays size={20}/><div><strong>Check fixture details</strong><span>Review dates, venues, availability and lineups.</span></div><ArrowUpRight size={18}/></a><a href="/coach/attendance"><ClipboardCheck size={20}/><div><strong>Record attendance</strong><span>Open a training session and complete the register.</span></div><ArrowUpRight size={18}/></a><a href="/coach/communications"><Megaphone size={20}/><div><strong>Read team notices</strong><span>Keep up with published club communications.</span></div><ArrowUpRight size={18}/></a></div>
    </section><aside><section className="tb-manager__panel"><div className="tb-manager__sectionhead"><h2>Your teams</h2><a href="/coach/squads">View all</a></div>{data.squads.length ? data.squads.map(team => <a key={team.teamId} className="tb-manager__team" href={`/coach/squads/${team.teamId}`}><span>{team.name}<small>{team.ageGroup ?? "Club squad"} · {team.playerCount} players</small></span><ArrowUpRight size={18}/></a>) : <p>No teams assigned yet.</p>}</section><section className="tb-manager__panel"><h2>Coming up</h2>{data.upcomingFixtures.length ? data.upcomingFixtures.map(fixture => <a key={fixture.id} className="tb-manager__team" href={`/coach/fixtures/${fixture.id}`}><span>{fixture.homeTeamName ?? "Home team"} vs {fixture.awayTeamName ?? "Opponent to be confirmed"}<small>{date(fixture.scheduledAt)}</small></span><ArrowUpRight size={18}/></a>) : <p>Your next fixtures will appear here once scheduled.</p>}</section></aside></div>
  </div>;
}
