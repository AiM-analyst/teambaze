import { and, eq, isNotNull } from "drizzle-orm";
import { openSecret, secretKeyringFromEnv } from "@teambaze/auth";
import {
  changeCricketScorecard,
  cricketScorecards,
  getClubIntegrationSecret,
  getCricketMatch,
  getDb,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../../lib/club-route";
import { convertPlayCricketMatch, fetchPlayCricketMatch } from "../../../../../../../lib/play-cricket-scorecard";

/** Refresh every fixture that has a linked PlayCricket match id. */
export async function POST(_request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["club.manage", "fixtures.manage"], async ({ clubId, user }) => {
    const db = getDb();
    const connection = await getClubIntegrationSecret(db, clubId, "playcricket");
    const keyring = secretKeyringFromEnv();
    const siteId = connection?.config?.clubId?.trim();
    if (!connection || !keyring || !siteId) {
      return Response.json({ error: "provider_unconfigured", message: "Connect PlayCricket before syncing results." }, { status: 409 });
    }

    let token: string;
    try {
      token = openSecret(`playcricket:secret:${clubId}`, connection.secretSealed, keyring);
    } catch {
      return Response.json({ error: "provider_unconfigured", message: "The saved PlayCricket credential could not be opened." }, { status: 503 });
    }

    const linked = await db.select({
      fixtureId: cricketScorecards.fixtureId,
      externalId: cricketScorecards.playCricketMatchId,
    }).from(cricketScorecards).where(and(
      eq(cricketScorecards.clubId, clubId),
      isNotNull(cricketScorecards.playCricketMatchId),
    ));

    let updated = 0;
    let skipped = 0;
    for (const row of linked) {
      if (!row.externalId) {
        skipped += 1;
        continue;
      }
      try {
        const fixture = await getCricketMatch(db, clubId, row.fixtureId);
        if (!fixture) {
          skipped += 1;
          continue;
        }
        const raw = await fetchPlayCricketMatch({ token }, row.externalId);
        const imported = convertPlayCricketMatch(raw, row.externalId, siteId, fixture);
        if (!imported.ok) {
          skipped += 1;
          continue;
        }
        const draft = await changeCricketScorecard(db, {
          clubId,
          fixtureId: row.fixtureId,
          actorId: user.id,
          change: { action: "import", externalId: row.externalId, scorecard: imported.scorecard },
        });
        if (!draft.ok) {
          skipped += 1;
          continue;
        }
        const published = await changeCricketScorecard(db, {
          clubId,
          fixtureId: row.fixtureId,
          actorId: user.id,
          change: { action: "publish" },
        });
        if (published.ok) updated += 1;
        else skipped += 1;
      } catch {
        skipped += 1;
      }
    }

    return Response.json({ ok: true, total: linked.length, updated, skipped });
  });
}
