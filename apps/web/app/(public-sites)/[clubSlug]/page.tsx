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
import { EnquiryForm } from "./EnquiryForm";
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

const FONT_STACKS: Record<string, string> = {
  system: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  sans: "'Helvetica Neue', Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "'SFMono-Regular', Consolas, monospace",
};

export default async function PublicClubSite({ params }: PageProps) {
  const db = getDb();
  const site = await getPublicSite(db, params.clubSlug);
  if (!site) notFound();
  const publishedSite = site;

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
      case "hero":
        return (
          <section
            key={index}
            className="tb-public__hero"
            style={
              block.url
                ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45), rgba(0,0,0,.45)), url("${block.url}")` }
                : undefined
            }
          >
            <h2>{block.text}</h2>
            {block.ctaLabel && block.ctaUrl && (
              <a className="tb-public__button" href={block.ctaUrl}>
                {block.ctaLabel}
              </a>
            )}
          </section>
        );
      case "heading":
        return block.level === 3 ? (
          <h3 key={index}>{block.text}</h3>
        ) : (
          <h2 key={index}>{block.text}</h2>
        );
      case "paragraph":
        return <p key={index}>{block.text}</p>;
      case "image":
        return block.url ? (
          <figure key={index} className="tb-public__figure">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={block.url} alt={block.alt ?? ""} />
            {block.caption && <figcaption>{block.caption}</figcaption>}
          </figure>
        ) : null;
      case "gallery":
        return (
          <div key={index} className="tb-public__gallery">
            {(block.items ?? []).map((item, i) =>
              item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={i} src={item.url} alt={item.alt ?? ""} />
              ) : null,
            )}
          </div>
        );
      case "cta":
        return (
          <div key={index} className="tb-public__cta">
            <p>{block.text}</p>
            {block.ctaLabel && block.ctaUrl && (
              <a className="tb-public__button" href={block.ctaUrl}>
                {block.ctaLabel}
              </a>
            )}
          </div>
        );
      case "stats":
        return (
          <div key={index} className="tb-public__stats">
            {(block.items ?? []).map((item, i) => (
              <div key={i}>
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        );
      case "sponsors":
        return (
          <div key={index} className="tb-public__sponsors">
            {(block.items ?? []).map((item, i) =>
              item.url ? (
                <a key={i} href={item.url} target="_blank" rel="noreferrer">
                  {item.alt ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.url} alt={item.alt} />
                  ) : (
                    item.label
                  )}
                </a>
              ) : (
                <span key={i}>{item.label}</span>
              ),
            )}
          </div>
        );
      case "social":
        return (
          <div key={index} className="tb-public__social">
            {(block.items ?? []).map((item, i) =>
              item.url ? (
                <a key={i} href={item.url} target="_blank" rel="noreferrer">
                  {item.label ?? item.url}
                </a>
              ) : null,
            )}
          </div>
        );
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
      case "enquiry":
        return <EnquiryForm key={index} clubSlug={publishedSite.clubSlug} heading={block.text} />;
      case "video":
        return block.url ? (
          <p key={index} className="tb-public__video">
            <a href={block.url} target="_blank" rel="noreferrer">
              Watch the video
            </a>
          </p>
        ) : null;
      case "divider":
        return <hr key={index} className="tb-public__divider" />;
      default:
        return null;
    }
  }

  const theme = site.theme;
  const accent = theme.primaryColour ?? site.primaryColour ?? "#0b3d2e";
  const secondary = theme.secondaryColour ?? site.secondaryColour ?? "#f2c14e";
  const width =
    theme.layoutWidth === "narrow" ? "640px" : theme.layoutWidth === "wide" ? "1100px" : "860px";
  const navPages = site.pages.filter((page) => page.showInNav);

  return (
    <main
      className="tb-public"
      style={{
        ["--tb-public-accent" as string]: accent,
        ["--tb-public-secondary" as string]: secondary,
        ["--tb-public-width" as string]: width,
        ["--tb-public-font" as string]: FONT_STACKS[theme.fontFamily ?? "system"] ?? FONT_STACKS.system,
      }}
    >
      <header className="tb-public__header">
        <div className="tb-public__brand">
          {site.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={site.logoUrl} alt={`${site.clubName} logo`} className="tb-public__logo" />
          ) : null}
          <h1>{site.clubName}</h1>
        </div>
        {navPages.length > 1 && (
          <nav className="tb-public__nav" aria-label="Site pages">
            {navPages.map((page) => (
              <a key={page.slug} href={`#${page.slug}`}>
                {page.title}
              </a>
            ))}
          </nav>
        )}
      </header>

      {site.pages.map((page) => (
        <section key={page.slug} id={page.slug} className="tb-public__section">
          {!page.isHome && <h2 className="tb-public__page-title">{page.title}</h2>}
          {page.blocks.length === 0 ? (
            <p>This page has no content yet.</p>
          ) : (
            page.blocks.map((block, index) => renderBlock(block, index))
          )}
        </section>
      ))}

      <footer className="tb-public__footer">
        <p>
          {site.clubName}
          {theme.showPoweredBy === false ? "" : " · Powered by TeamBaze"}
        </p>
      </footer>
    </main>
  );
}