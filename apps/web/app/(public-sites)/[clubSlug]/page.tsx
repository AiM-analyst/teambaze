import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import {
  clubs,
  fixtures,
  getDb,
  getPublicSite,
  teams,
  type ContentBlock,
} from "@teambaze/database";
import "./public-site.css";

/**
 * Public club site.
 *
 * Renders ONLY published snapshots — getPublicSite returns null unless the
 * site and the page are both published, so an unpublished draft is
 * indistinguishable from a missing page. No session, no club cookie, no
 * tenant selection: the slug in the URL is the only input.
 */
export const dynamic = "force-dynamic";

interface PageProps {
  params: { clubSlug: string };
}

function formatWhen(value: Date | null): string {
  if (!value) return "Date to be confirmed";
  return value.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function PublicClubSite({ params }: PageProps) {
  const db = getDb();
  const site = await getPublicSite(db, params.clubSlug);
  if (!site) notFound();

  const [club] = await db
    .select({
      id: clubs.id,
      contactEmail: clubs.contactEmail,
      contactPhone: clubs.contactPhone,
      address: clubs.address,
      city: clubs.city,
      country: clubs.country,
    })
    .from(clubs)
    .where(eq(clubs.slug, site.clubSlug))
    .limit(1);

  const [teamRows, fixtureRows] = club
    ? await Promise.all([
        db
          .select({ id: teams.id, name: teams.name, ageGroup: teams.ageGroup })
          .from(teams)
          .where(and(eq(teams.clubId, club.id), eq(teams.status, "active")))
          .orderBy(asc(teams.name)),
        db
          .select({
            id: fixtures.id,
            homeTeamId: fixtures.homeTeamId,
            awayTeamId: fixtures.awayTeamId,
            scheduledAt: fixtures.scheduledAt,
            fixtureStatus: fixtures.fixtureStatus,
          })
          .from(fixtures)
          .where(and(eq(fixtures.clubId, club.id), eq(fixtures.fixtureStatus, "scheduled")))
          .orderBy(asc(fixtures.scheduledAt))
          .limit(10),
      ])
    : [[], []];

  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));

  function renderBlock(block: ContentBlock, index: number) {
    switch (block.kind) {
      case "heading":
        return <h2 key={index}>{block.text}</h2>;
      case "paragraph":
        return <p key={index}>{block.text}</p>;
      case "contact":
        return (
          <ul key={index} className="tb-public__contact">
            {club?.contactEmail && (
              <li>
                Email: <a href={`mailto:${club.contactEmail}`}>{club.contactEmail}</a>
              </li>
            )}
            {club?.contactPhone && <li>Phone: {club.contactPhone}</li>}
            {(club?.address || club?.city) && (
              <li>{[club?.address, club?.city, club?.country].filter(Boolean).join(", ")}</li>
            )}
            {!club?.contactEmail && !club?.contactPhone && !club?.address && (
              <li>Contact details have not been added yet.</li>
            )}
          </ul>
        );
      case "teams":
        return teamRows.length === 0 ? (
          <p key={index}>No teams have been published yet.</p>
        ) : (
          <ul key={index} className="tb-public__teams">
            {teamRows.map((team) => (
              <li key={team.id}>
                <strong>{team.name}</strong>
                {team.ageGroup ? <span> · {team.ageGroup}</span> : null}
              </li>
            ))}
          </ul>
        );
      case "fixtures":
        return fixtureRows.length === 0 ? (
          <p key={index}>No upcoming fixtures.</p>
        ) : (
          <ul key={index} className="tb-public__fixtures">
            {fixtureRows.map((fixture) => (
              <li key={fixture.id}>
                <strong>
                  {teamNames.get(fixture.homeTeamId ?? "") ?? "TBD"} vs{" "}
                  {teamNames.get(fixture.awayTeamId ?? "") ?? "TBD"}
                </strong>
                <span> · {formatWhen(fixture.scheduledAt)}</span>
              </li>
            ))}
          </ul>
        );
      default:
        return null;
    }
  }

  return (
    <main
      className="tb-public"
      style={site.primaryColour ? { ["--tb-public-accent" as string]: site.primaryColour } : undefined}
    >
      <header className="tb-public__header">
        {site.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={site.logoUrl} alt={`${site.clubName} logo`} className="tb-public__logo" />
        ) : null}
        <h1>{site.clubName}</h1>
      </header>

      {site.pages.map((page) => (
        <section key={page.slug} className="tb-public__section">
          <h2 className="tb-public__page-title">{page.title}</h2>
          {page.blocks.length === 0 ? (
            <p>This page has no content yet.</p>
          ) : (
            page.blocks.map((block, index) => renderBlock(block, index))
          )}
        </section>
      ))}

      <footer className="tb-public__footer">
        <p>
          {site.clubName} · Powered by TeamBaze
        </p>
      </footer>
    </main>
  );
}
