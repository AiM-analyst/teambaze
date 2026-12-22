import { notFound } from "next/navigation";
import { emptyCricketScorecard, getCricketMatch, getCricketScorecard, getDb, getScorecardLineupDefaults } from "@teambaze/database";
import { CricketMatchView } from "../../../../../components/fixtures/CricketMatchView";
import { CricketScorecardEditor } from "../../../../../components/fixtures/CricketScorecardEditor";
import { getWorkspace } from "../../../../../lib/club-workspace";
import { resolvePlayCricketConnection } from "../../../../../lib/play-cricket-scorecard";

export const dynamic = "force-dynamic";

export default async function ScorecardPage({ params }: { params: { fixtureId: string } }) {
  const workspace = await getWorkspace();
  const club = workspace?.club;
  if (!club || !workspace.permissions.includes("fixtures.manage") || !workspace.permissions.includes("club.manage") ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(params.fixtureId)) notFound();
  const db = getDb();
  const playCricket = await resolvePlayCricketConnection(club.id);
  const [match, record] = await Promise.all([
    getCricketMatch(db, club.id, params.fixtureId), getCricketScorecard(db, club.id, params.fixtureId),
  ]);
  if (!match || (match.sport && match.sport !== "cricket")) notFound();
  const [home, away] = await Promise.all([
    getScorecardLineupDefaults(db, club.id, match.id, match.homeTeamId),
    getScorecardLineupDefaults(db, club.id, match.id, match.awayTeamId),
  ]);
  return (
    <div className="tb-page">
      <div className="tb-page__head"><h1>Cricket scorecard</h1></div>
      <CricketMatchView match={match} scorecard={record?.published ?? null} backHref="/fixtures" />
      <CricketScorecardEditor clubId={club.id} fixtureId={match.id} initial={record?.draft ?? emptyCricketScorecard()}
        published={Boolean(record?.published)} selections={{ home, away }} importedMatchId={record?.playCricketMatchId ?? null} names={{ home: match.home, away: match.away }}
        canImport={Boolean(playCricket)} />
    </div>
  );
}
