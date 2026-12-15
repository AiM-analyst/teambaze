export type CricketSide = "home" | "away";
export type CricketOutcome = CricketSide | "tie" | "draw" | "no_result";
export type CricketDecision = CricketOutcome | "automatic";

export interface CricketPlayer { name: string; captain?: boolean; keeper?: boolean }
export interface CricketBatter extends CricketPlayer {
  dismissal: string;
  runs: number | null;
  balls: number | null;
  fours: number | null;
  sixes: number | null;
}
export interface CricketBowler extends CricketPlayer {
  overs: string;
  maidens: number | null;
  runs: number | null;
  wickets: number | null;
}
export interface CricketInnings {
  side: CricketSide;
  runs: number | null;
  wickets: number | null;
  overs: string;
  extras: number | null;
  batting: CricketBatter[];
  bowling: CricketBowler[];
  falls: string[];
}
export interface CricketScorecard {
  decision: CricketDecision;
  note: string;
  toss: string;
  competition: string;
  players: Record<CricketSide, CricketPlayer[]>;
  innings: CricketInnings[];
}
export interface CricketResult {
  outcome: CricketOutcome;
  margin: string;
}

export function emptyCricketScorecard(): CricketScorecard {
  return { decision: "automatic", note: "", toss: "", competition: "", players: { home: [], away: [] }, innings: [] };
}

export function ballsInOvers(value: string): number | null {
  const match = /^(\d{1,3})(?:\.([0-5]))?$/.exec(value.trim());
  return match ? Number(match[1]) * 6 + Number(match[2] ?? 0) : null;
}

type Fields = Record<string, unknown>;
function fields(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
}

function text(value: unknown, max = 160) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function number(value: unknown, max = 9999) {
  if (value === "" || value == null) return null;
  const count = typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return typeof count === "number" && Number.isInteger(count) && count >= 0 && count <= max ? count : null;
}

function over(value: unknown) {
  const input = text(value, 6);
  return ballsInOvers(input) === null ? "" : input;
}

function entries<T>(value: unknown, max: number, map: (record: Fields) => T | null) {
  return (Array.isArray(value) ? value.slice(0, max) : []).flatMap((item) => {
    const entry = map(fields(item));
    return entry === null ? [] : [entry];
  });
}

function player(value: Fields): CricketPlayer | null {
  const name = text(value.name);
  return name ? { name, captain: value.captain === true, keeper: value.keeper === true } : null;
}

export function normaliseCricketScorecard(value: unknown): CricketScorecard {
  const raw = fields(value);
  const decision = raw.decision;
  const players = fields(raw.players);
  return {
    decision: decision === "home" || decision === "away" || decision === "tie" || decision === "draw" || decision === "no_result"
      ? decision : "automatic",
    note: text(raw.note, 300),
    toss: text(raw.toss, 250),
    competition: text(raw.competition, 160),
    players: { home: entries(players.home, 22, player), away: entries(players.away, 22, player) },
    innings: entries(raw.innings, 4, (entry) => {
      if (entry.side !== "home" && entry.side !== "away") return null;
      return {
        side: entry.side,
        runs: number(entry.runs),
        wickets: number(entry.wickets, 10),
        overs: over(entry.overs),
        extras: number(entry.extras),
        batting: entries(entry.batting, 22, (row) => {
          const batter = player(row);
          return batter && { ...batter, dismissal: text(row.dismissal, 200), runs: number(row.runs), balls: number(row.balls), fours: number(row.fours), sixes: number(row.sixes) };
        }),
        bowling: entries(entry.bowling, 22, (row) => {
          const bowler = player(row);
          return bowler && { ...bowler, overs: over(row.overs), maidens: number(row.maidens, 999), runs: number(row.runs), wickets: number(row.wickets, 10) };
        }),
        falls: Array.isArray(entry.falls) ? entry.falls.slice(0, 15).map((part) => text(part, 160)).filter(Boolean) : [],
      };
    }),
  };
}

export function inningsRuns(innings: CricketInnings): number | null {
  if (innings.runs !== null) return innings.runs;
  const scored = innings.batting.filter((row) => !/^(did not bat|dnb)$/i.test(row.dismissal));
  return scored.length && scored.every((row) => row.runs !== null) && innings.extras !== null
    ? scored.reduce((sum, row) => sum + (row.runs ?? 0), innings.extras)
    : null;
}

export function compactInningsScore(innings: CricketInnings): string | null {
  const runs = inningsRuns(innings);
  return runs === null ? null : innings.wickets === null ? String(runs) : `${runs}/${innings.wickets}`;
}

/** Automatic outcomes apply to completed, ordinary one-innings matches. */
export function cricketResult(card: CricketScorecard): CricketResult | null {
  const [first, second] = card.innings;
  const firstRuns = first ? inningsRuns(first) : null;
  const secondRuns = second ? inningsRuns(second) : null;
  const standard = card.innings.length === 2 && first && second && first.side !== second.side &&
    firstRuns !== null && secondRuns !== null;
  if (card.decision !== "automatic") {
    if ((card.decision === "home" || card.decision === "away") && !standard && !card.note) return null;
    return { outcome: card.decision, margin: card.note };
  }
  if (!standard || firstRuns === null || secondRuns === null) return null;
  if (firstRuns === secondRuns) return { outcome: "tie", margin: "" };
  if (firstRuns > secondRuns) {
    const runs = firstRuns - secondRuns;
    return { outcome: first.side, margin: `by ${runs} ${runs === 1 ? "run" : "runs"}` };
  }
  const wickets = second.wickets === null ? 0 : 10 - second.wickets;
  return { outcome: second.side, margin: wickets > 0 ? `by ${wickets} ${wickets === 1 ? "wicket" : "wickets"}` : "" };
}
