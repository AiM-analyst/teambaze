import { and, eq } from "drizzle-orm";
import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import {
  clubs,
  changeCricketScorecard,
  createClubFixture,
  cricketScorecards,
  emptyCricketScorecard,
  getClubIntegrationSecret,
  getDb,
  getCricketMatch,
  seasons,
  teams,
  venues,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { convertPlayCricketMatch, fetchPlayCricketMatch, fetchPlayCricketMatches } from "../../../../../../../lib/play-cricket-scorecard";

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue => value && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : {};
const string = (value: unknown) => typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
const normalise = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "").replace(/xi$/, "");

function parseMatchDate(dateValue: string, timeValue: string): Date | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dateValue);
  if (!match) return null;
  const [hour = "0", minute = "0"] = timeValue.split(":");
  const date = new Date(Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), Number(hour), Number(minute)));
  return Number.isFinite(date.getTime()) ? date : null;
}

function seasonCode(name: string): string {
  return name.match(/\d{4}/)?.[0] ?? name.trim();
}

/** Import a PlayCricket season's fixture list into TeamBaze. */
export async function POST(request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["club.manage", "fixtures.manage"], async ({ clubId, user }) => {
    const body = await request.json().catch(() => null) as RecordValue | null;
    const seasonId = typeof body?.seasonId === "string" ? body.seasonId.trim() : "";
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(seasonId)) {
      return Response.json({ error: "invalid_request", message: "Choose a valid season to import." }, { status: 400 });
    }

    const db = getDb();
    const [season] = await db.select({ id: seasons.id, name: seasons.name }).from(seasons)
      .where(and(eq(seasons.id, seasonId), eq(seasons.clubId, clubId))).limit(1);
    if (!season) return Response.json({ error: "not_found", message: "That season is not part of this club." }, { status: 404 });

    const connection = await getClubIntegrationSecret(db, clubId, "playcricket");
    const keyring = secretKeyringFromEnv();
    const siteId = connection?.config?.clubId?.trim();
    if (!connection || !keyring || !siteId) {
      return Response.json({ error: "provider_unconfigured", message: "Connect PlayCricket before importing fixtures." }, { status: 409 });
    }

    let token: string;
    try {
      token = openSecret(`playcricket:secret:${clubId}`, connection.secretSealed, keyring);
    } catch {
      return Response.json({ error: "provider_unconfigured", message: "The saved PlayCricket credential could not be opened." }, { status: 503 });
    }

    let payload: unknown;
    try {
      payload = await fetchPlayCricketMatches({ token, siteId }, seasonCode(season.name));
    } catch {
      return Response.json({ error: "provider_unreachable", message: "PlayCricket could not be reached." }, { status: 502 });
    }

    const matchValues = object(payload).matches;
    const matches = Array.isArray(matchValues) ? matchValues.map(object) : [];
    const [club] = await db.select({ homeVenueId: clubs.homeVenueId }).from(clubs).where(eq(clubs.id, clubId)).limit(1);
    const [clubTeams, clubVenues] = await Promise.all([
      db.select({ id: teams.id, name: teams.name }).from(teams).where(eq(teams.clubId, clubId)),
      db.select({ id: venues.id, name: venues.name }).from(venues).where(and(eq(venues.clubId, clubId), eq(venues.status, "active"))),
    ]);

    let imported = 0;
    let skipped = 0;
    for (const match of matches) {
      const externalId = string(match.id);
      const homeClubId = string(match.home_club_id);
      const awayClubId = string(match.away_club_id);
      const isHome = homeClubId === siteId;
      const isAway = awayClubId === siteId;
      if (!/^\d{1,15}$/.test(externalId) || (isHome === isAway)) {
        skipped += 1;
        continue;
      }

      const [alreadyLinked] = await db.select({ fixtureId: cricketScorecards.fixtureId }).from(cricketScorecards)
        .where(and(eq(cricketScorecards.clubId, clubId), eq(cricketScorecards.playCricketMatchId, externalId))).limit(1);
      if (alreadyLinked) {
        skipped += 1;
        continue;
      }

      const providerTeamName = string(match[isHome ? "home_team_name" : "away_team_name"]);
      const matchingTeams = clubTeams.filter((team) => normalise(team.name) === normalise(providerTeamName));
      const localTeam = matchingTeams[0] ?? (clubTeams.length === 1 ? clubTeams[0] : null);
      if (!localTeam) {
        skipped += 1;
        continue;
      }

      const scheduledAt = parseMatchDate(string(match.match_date), string(match.match_time));
      if (!scheduledAt) {
        skipped += 1;
        continue;
      }
      const opponentClub = string(match[isHome ? "away_club_name" : "home_club_name"]);
      const opponentTeam = string(match[isHome ? "away_team_name" : "home_team_name"]);
      const opponentName = [opponentClub, opponentTeam].filter(Boolean).join(" · ").slice(0, 200) || "PlayCricket opponent";
      const groundName = string(match.ground_name);
      const venueId = isHome
        ? club?.homeVenueId ?? clubVenues.find((venue) => normalise(venue.name) === normalise(groundName))?.id ?? null
        : clubVenues.find((venue) => normalise(venue.name) === normalise(groundName))?.id ?? null;
      const created = await createClubFixture(db, {
        clubId,
        actorUserId: user.id,
        input: {
          homeTeamId: isHome ? localTeam.id : null,
          awayTeamId: isAway ? localTeam.id : null,
          opponentName,
          venueId,
          seasonId,
          scheduledAt: scheduledAt.toISOString(),
          fixtureStatus: "scheduled",
        },
      });
      if (!created.ok) {
        skipped += 1;
        continue;
      }
      await db.insert(cricketScorecards).values({
        fixtureId: created.fixtureId,
        clubId,
        draft: emptyCricketScorecard(),
        playCricketMatchId: externalId,
      }).onConflictDoNothing();
      if (string(match.published).toLowerCase() === "yes" && scheduledAt.getTime() <= Date.now()) {
        try {
          const raw = await fetchPlayCricketMatch({ token }, externalId);
          const fixture = await getCricketMatch(db, clubId, created.fixtureId);
          if (fixture) {
            const scorecard = convertPlayCricketMatch(raw, externalId, siteId, fixture);
            if (scorecard.ok) {
              const draft = await changeCricketScorecard(db, {
                clubId, fixtureId: created.fixtureId, actorId: user.id,
                change: { action: "import", externalId, scorecard: scorecard.scorecard },
              });
              if (draft.ok) await changeCricketScorecard(db, {
                clubId, fixtureId: created.fixtureId, actorId: user.id, change: { action: "publish" },
              });
            }
          }
        } catch {
          // Keep the fixture linked even when the detail endpoint is temporarily unavailable.
        }
      }
      imported += 1;
    }

    return Response.json({ ok: true, total: matches.length, imported, skipped, season: season.name });
  });
}
