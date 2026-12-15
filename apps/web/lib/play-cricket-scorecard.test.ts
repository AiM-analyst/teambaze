import { expect, it } from "vitest";
import { convertPlayCricketMatch } from "./play-cricket-scorecard";

const sample = {
  match_details: [{
    id: 123456, published: "Yes", match_date: "12/09/2026", home_team_id: "20", away_team_id: "21",
    home_club_id: "1", away_club_id: "2", home_club_name: "Home Cricket Club",
    away_club_name: "Away Cricket Club", result: "W", result_applied_to: "21",
    result_description: "Away Cricket Club won by 9 wickets",
    players: [{ away_team: [{ player_name: "Example Batter", captain: true }] }],
    innings: [{ team_batting_id: "21", runs: "111", wickets: "1", overs: "16.3", total_extras: "11",
      bat: [{ batsman_name: "Example Batter", runs: "100", balls: "94", how_out: "no" }] }],
  }],
};
const local = { homeTeamId: "home", awayTeamId: null, scheduledAt: new Date("2026-09-12T11:00:00Z"), timezone: "Europe/London" };

it("converts the official match-detail shape and preserves the declared result", () => {
  expect(convertPlayCricketMatch(sample, "123456", "1", local)).toMatchObject({
    ok: true,
    scorecard: {
      decision: "away", note: "by 9 wickets", players: { away: [{ name: "Example Batter", captain: true }] },
      innings: [{ side: "away", runs: 111, overs: "16.3", batting: [{ runs: 100, balls: 94, dismissal: "Not out" }] }],
    },
  });
});
it("rejects a different club side and a different match date", () => {
  expect(convertPlayCricketMatch(sample, "123456", "2", local)).toEqual({ ok: false, code: "provider_club_mismatch" });
  expect(convertPlayCricketMatch(sample, "123456", "1", { ...local, scheduledAt: new Date("2026-09-13T11:00:00Z") }))
    .toEqual({ ok: false, code: "provider_date_mismatch" });
});
