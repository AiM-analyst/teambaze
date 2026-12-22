import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import { getClubIntegrationSecret, getDb } from "@teambaze/database";
import { normaliseCricketScorecard, type CricketScorecard } from "@teambaze/database";

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue => value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
const rows = (value: unknown) => Array.isArray(value) ? value.map(object) : [];
const string = (value: unknown) => typeof value === "number" || typeof value === "string" ? String(value).trim() : "";

export function playCricketConnection(clubId: string) {
  const token = process.env.PLAYCRICKET_API_KEY?.trim();
  const siteId = process.env.PLAYCRICKET_CLUB_ID?.trim();
  const authorisedClub = process.env.PLAYCRICKET_TEAMBAZE_CLUB_ID?.trim();
  return token && siteId && authorisedClub === clubId ? { token, siteId } : null;
}

/** Resolve a club's saved PlayCricket credential, with the deployment env fallback for legacy setups. */
export async function resolvePlayCricketConnection(clubId: string) {
  const environment = playCricketConnection(clubId);
  if (environment) return environment;
  const keyring = secretKeyringFromEnv();
  if (!keyring) return null;
  const saved = await getClubIntegrationSecret(getDb(), clubId, "playcricket");
  const siteId = saved?.config?.clubId?.trim();
  if (!saved || !siteId) return null;
  try {
    const token = openSecret(`playcricket:secret:${clubId}`, saved.secretSealed, keyring).trim();
    return token ? { token, siteId } : null;
  } catch {
    return null;
  }
}

export function convertPlayCricketMatch(payload: unknown, id: string, siteId: string, fixture: {
  homeTeamId: string | null; awayTeamId: string | null; scheduledAt: Date | null; timezone: string | null;
}): { ok: true; scorecard: CricketScorecard; sides: string } | { ok: false; code: string } {
  const match = rows(object(payload).match_details).find((entry) => string(entry.id) === id);
  if (!match || string(match.published).toLowerCase() !== "yes") return { ok: false, code: "provider_match_unavailable" };
  const home = string(match.home_team_id);
  const away = string(match.away_team_id);
  if (!home || !away) return { ok: false, code: "provider_match_unavailable" };
  if (!(fixture.homeTeamId && string(match.home_club_id) === siteId) &&
      !(fixture.awayTeamId && string(match.away_club_id) === siteId)) return { ok: false, code: "provider_club_mismatch" };
  const scheduled = fixture.scheduledAt?.toLocaleDateString("en-GB", { timeZone: fixture.timezone ?? "Europe/London" });
  if (scheduled && string(match.match_date) !== scheduled) return { ok: false, code: "provider_date_mismatch" };

  function roster(key: "home_team" | "away_team") {
    return rows(match!.players).flatMap((side) => rows(side[key])).map((player) => ({
      name: player.player_name, captain: player.captain, keeper: player.wicket_keeper,
    }));
  }
  const description = string(match.result_description);
  const winner = string(match.result_applied_to);
  const result = string(match.result).toUpperCase();
  const decision = result === "W" && winner === home ? "home"
    : result === "W" && winner === away ? "away"
    : /\btie(?:d)?\b/i.test(description) ? "tie"
    : /\bdraw(?:n)?\b/i.test(description) ? "draw"
    : /abandoned|cancelled|no result/i.test(description) ? "no_result" : "automatic";
  const scorecard = normaliseCricketScorecard({
    decision,
    note: decision === "home" || decision === "away"
      ? description.match(/\bby\s+\d+.*$/i)?.[0] ?? ""
      : decision === "automatic" ? "" : description,
    toss: match.toss,
    competition: match.competition_name || match.competition_type,
    players: { home: roster("home_team"), away: roster("away_team") },
    innings: rows(match.innings).map((innings) => ({
      side: string(innings.team_batting_id) === home ? "home" : string(innings.team_batting_id) === away ? "away" : null,
      runs: innings.runs, wickets: innings.wickets, overs: string(innings.overs), extras: innings.total_extras,
      batting: rows(innings.bat).map((batter) => ({
        name: batter.batsman_name, runs: batter.runs, balls: batter.balls, fours: batter.fours, sixes: batter.sixes,
        dismissal: [string(batter.how_out) === "no" ? "Not out" : string(batter.how_out),
          string(batter.fielder_name), string(batter.bowler_name) ? `b ${string(batter.bowler_name)}` : ""].filter(Boolean).join(" "),
      })),
      bowling: rows(innings.bowl).map((bowler) => ({
        name: bowler.bowler_name, overs: string(bowler.overs), maidens: bowler.maidens,
        runs: bowler.runs, wickets: bowler.wickets,
      })),
      falls: rows(innings.fow).map((fall) => [`${string(fall.runs)}/${string(fall.wickets)}`, string(fall.batsman_out_name)].filter(Boolean).join(" · ")),
    })),
  });
  if (!scorecard.innings.length) return { ok: false, code: "provider_scorecard_unavailable" };
  const sides = `${string(match.home_club_name)} ${string(match.home_team_name)} vs ${string(match.away_club_name)} ${string(match.away_team_name)}`;
  return { ok: true, scorecard, sides };
}

export async function fetchPlayCricketMatch(connection: { token: string }, id: string): Promise<unknown> {
  const url = new URL("https://www.play-cricket.com/api/v2/match_detail.json");
  url.searchParams.set("match_id", id);
  url.searchParams.set("api_token", connection.token);
  const response = await fetch(url, {
    headers: { Accept: "application/json" }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("Play-Cricket request did not succeed");
  return response.json();
}

/** Fetch the season fixture list used to seed TeamBaze fixtures. */
export async function fetchPlayCricketMatches(connection: { token: string; siteId: string }, season: string): Promise<unknown> {
  const url = new URL("https://www.play-cricket.com/api/v2/matches.json");
  url.searchParams.set("site_id", connection.siteId);
  url.searchParams.set("season", season);
  url.searchParams.set("api_token", connection.token);
  const response = await fetch(url, {
    headers: { Accept: "application/json" }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error("Play-Cricket fixture request did not succeed");
  return response.json();
}
