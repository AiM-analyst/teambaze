import { ArrowUpRight, CalendarDays, MapPin } from "lucide-react";
import {
  ballsInOvers, compactInningsScore, cricketResult, inningsRuns,
  type CricketInnings, type CricketScorecard, type CricketSide,
} from "@teambaze/database";
import "./cricket-match.css";

interface Match {
  home: string;
  away: string;
  homeScore: string | null;
  awayScore: string | null;
  status: string;
  scheduledAt: Date | null;
  summary: string | null;
  timezone: string | null;
  venueName?: string | null;
}

const sides = ["home", "away"] as const;
const integer = (value: number | null) => value ?? "—";

function InningsTable({ innings, label, index }: { innings: CricketInnings; label: string; index: number }) {
  return (
    <section className="tb-score-innings" id={`innings-${index + 1}`}>
      <header className="tb-score-innings-head">
        <h3>{label}</h3>
        <p><strong>{compactInningsScore(innings) ?? "—"}</strong>{innings.overs && <span>{innings.overs} overs</span>}</p>
      </header>
      {innings.batting.length > 0 && (
        <div className="tb-score-table-wrap" tabIndex={0} aria-label={`${label} batting table`}>
          <table className="tb-score-table">
            <thead><tr><th scope="col">Batting</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th><th scope="col">SR</th></tr></thead>
            <tbody>{innings.batting.map((batter, index) => (
              <tr key={index}>
                <th scope="row">{batter.name}{batter.dismissal && <small>{batter.dismissal}</small>}</th>
                <td className="tb-score-key">{integer(batter.runs)}</td><td>{integer(batter.balls)}</td>
                <td>{integer(batter.fours)}</td><td>{integer(batter.sixes)}</td>
                <td>{batter.runs !== null && batter.balls !== null && batter.balls > 0
                  ? (100 * batter.runs / batter.balls).toFixed(1) : "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {(innings.extras !== null || inningsRuns(innings) !== null) && (
        <div className="tb-score-innings-totals">
          {innings.extras !== null && <span>Extras <strong>{innings.extras}</strong></span>}
          {inningsRuns(innings) !== null && <span>Total <strong>{compactInningsScore(innings)}</strong></span>}
        </div>
      )}
      {innings.falls.length > 0 && <p className="tb-score-falls"><strong>Fall of wickets</strong> {innings.falls.join(" / ")}</p>}
      {innings.bowling.length > 0 && (
        <div className="tb-score-table-wrap" tabIndex={0} aria-label={`${label} bowling table`}>
          <table className="tb-score-table">
            <thead><tr><th scope="col">Bowling</th><th scope="col">O</th><th scope="col">M</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Econ</th></tr></thead>
            <tbody>{innings.bowling.map((bowler, index) => {
              const balls = ballsInOvers(bowler.overs);
              return <tr key={index}>
                <th scope="row">{bowler.name}</th><td>{bowler.overs || "—"}</td>
                <td>{integer(bowler.maidens)}</td><td>{integer(bowler.runs)}</td><td className="tb-score-key">{integer(bowler.wickets)}</td>
                <td>{balls && bowler.runs !== null ? (6 * bowler.runs / balls).toFixed(2) : "—"}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function CricketMatchView({ match, scorecard, backHref, publicView = false }: {
  match: Match; scorecard: CricketScorecard | null; backHref?: string; publicView?: boolean;
}) {
  const result = scorecard ? cricketResult(scorecard) : null;
  const winner = result?.outcome === "home" || result?.outcome === "away" ? result.outcome : null;
  const names = { home: match.home, away: match.away };
  const title = winner && result ? `${names[winner]} won${result.margin ? ` ${result.margin}` : ""}`
    : result?.outcome === "tie" ? "Match tied" : result?.outcome === "draw" ? "Match drawn"
    : result?.outcome === "no_result" ? "No result"
    : (!publicView && match.status === "completed" && match.summary) ? match.summary
    : match.status === "completed" ? "Match complete" : "Match preview";
  const date = match.scheduledAt?.toLocaleString("en-GB", {
    dateStyle: "long", timeStyle: "short", timeZone: match.timezone ?? "Europe/London",
  });
  const hasTeams = sides.some((side) => Boolean(scorecard?.players[side].length));
  const hasInnings = Boolean(scorecard?.innings.length);

  function score(side: CricketSide) {
    return scorecard?.innings.filter((innings) => innings.side === side).map(compactInningsScore).filter(Boolean).join(" & ")
      || (side === "home" ? match.homeScore : match.awayScore) || "—";
  }

  return (
    <div className="tb-match-centre">
      {backHref && <a className="tb-score-back" href={backHref}>← Matches</a>}
      <header className="tb-scoreboard">
        <div className="tb-score-meta">
          <span>{scorecard?.competition || "Cricket"}</span>
          {date && <span><CalendarDays size={14} aria-hidden="true" />{date}</span>}
          {match.venueName && <span><MapPin size={14} aria-hidden="true" />{match.venueName}</span>}
        </div>
        <div className="tb-score-sides">
          {sides.map((side) => (
            <div className="tb-score-side" key={side} data-winner={winner === side || undefined}>
              <span>{names[side]}</span>
              <strong>{score(side)}</strong>
            </div>
          ))}
        </div>
        <h2>{title}</h2>
        {scorecard?.toss && <p>{scorecard.toss}</p>}
      </header>
      {scorecard && (hasInnings || hasTeams) ? (
        <div className="tb-score-content">
          {hasInnings && (
            <div>
              <div className="tb-score-section-head">
                <h2>Scorecard</h2>
                <nav aria-label="Innings">{scorecard.innings.map((_, index) => (
                  <a href={`#innings-${index + 1}`} key={index}>Innings {index + 1}<ArrowUpRight size={13} aria-hidden="true" /></a>
                ))}</nav>
              </div>
              {scorecard.innings.map((innings, index) => <InningsTable key={index} innings={innings} label={names[innings.side]} index={index} />)}
            </div>
          )}
          {hasTeams && (
            <aside className="tb-score-teams">
              <h2>Players</h2>
              {sides.map((side) => scorecard.players[side].length > 0 && (
                <div key={side}>
                  <h3>{names[side]}</h3>
                  <ol>{scorecard.players[side].map((player, index) => (
                    <li key={index}>{player.name}{player.captain && <abbr title="Captain">C</abbr>}{player.keeper && <abbr title="Wicketkeeper">WK</abbr>}</li>
                  ))}</ol>
                </div>
              ))}
            </aside>
          )}
        </div>
      ) : <p className="tb-score-empty">No scorecard has been published for this match.</p>}
    </div>
  );
}
