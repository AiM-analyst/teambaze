import { BrandLogo } from "../../../components/brand/BrandLogo";
import { ArrowUpRight } from "lucide-react";
import { CricketMatchView } from "../../../components/fixtures/CricketMatchView";
import { notFound, redirect } from "next/navigation";
import { and, asc, desc, eq, gte, inArray, or } from "drizzle-orm";
import {
  clubs,
  cricketScorecards,
  fixtures,
  getDb,
  getCricketMatch,
  getCricketScorecard,
  getPublicWebsiteArticle,
  listPublicWebsiteArticles,
  getPublicSite,
  teams,
  type ContentBlock,
} from "@teambaze/database";
import { LegacyPageLinks } from "./LegacyPageLinks";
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
function formatWhen(value: Date | null, timeZone: string | undefined): string {
  if (!value) return "Date to be confirmed";
  return value.toLocaleString("en-GB", {
    timeZone,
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

export async function ClubSite({ clubSlug, pageSlug, articleSlug, teamSlug, fixtureId }: {
  clubSlug: string;
  pageSlug?: string;
  articleSlug?: string;
  teamSlug?: string;
  fixtureId?: string;
}) {
  const db = getDb();
  const site = await getPublicSite(db, clubSlug);
  if (!site) notFound();
  const publishedSite = site;
  const homeHref = `/${site.clubSlug}`;
  const activeSlug = articleSlug ? "news" : teamSlug ? "teams" : fixtureId ? "matches" : (pageSlug ?? site.homeSlug);
  const article = articleSlug ? await getPublicWebsiteArticle(db, site.websiteId, articleSlug) : null;
  if (articleSlug && !article?.content) notFound();
  const page = articleSlug || teamSlug || fixtureId ? null : site.pages.find(({ slug }) => slug === activeSlug);
  if (!page && !article && !teamSlug && !fixtureId) notFound();
  if (pageSlug === site.homeSlug) redirect(homeHref);

  const isHomepage = !pageSlug && !articleSlug && !teamSlug && !fixtureId;
  const homepageModules = {
    featuredContent: site.theme.homepageModules?.featuredContent !== false,
    mainContent: site.theme.homepageModules?.mainContent !== false,
    matches: site.theme.homepageModules?.matches !== false,
    leagueTable: site.theme.homepageModules?.leagueTable === true,
    events: site.theme.homepageModules?.events !== false,
    photos: site.theme.homepageModules?.photos !== false,
    videos: site.theme.homepageModules?.videos !== false,
  };
  const homepageBlockEnabled = (block: ContentBlock) => {
    if (!isHomepage) return true;
    if (block.kind === "hero" || block.kind === "feature") return homepageModules.featuredContent;
    if (block.kind === "fixtures" || block.kind === "results") return homepageModules.matches;
    if (block.kind === "leagueTable") return homepageModules.leagueTable;
    if (block.kind === "events") return homepageModules.events;
    if (block.kind === "gallery" || block.kind === "image") return homepageModules.photos;
    if (block.kind === "video") return homepageModules.videos;
    return homepageModules.mainContent;
  };

  const pageHref = (slug: string) => slug === site.homeSlug ? homeHref : `${homeHref}/${slug}`;
  const needs = (kind: ContentBlock["kind"]) => page?.blocks.some((block) => block.kind === kind);
  const teamHref = (slug: string) => `${homeHref}/teams/${slug}`;
  const articleHref = (slug: string) => `${homeHref}/news/${slug}`;
  const pageLink = (href: string) => {
    const target = href.startsWith("#") && site.pages.find(({ slug }) => slug === href.slice(1));
    return target ? pageHref(target.slug) : href;
  };

  const [club] = await db
    .select({
      id: clubs.id,
      contactEmail: clubs.contactEmail,
      contactPhone: clubs.contactPhone,
      address: clubs.address,
      city: clubs.city,
      country: clubs.country,
      timezone: clubs.timezone,
    })
    .from(clubs)
    .where(eq(clubs.id, site.clubId))
    .limit(1);

  const teamRows = club && (teamSlug || needs("teams") || needs("fixtures") || needs("results"))
    ? await db.select({ id: teams.id, name: teams.name, slug: teams.slug, ageGroup: teams.ageGroup })
      .from(teams)
      .where(and(eq(teams.clubId, club.id), eq(teams.status, "active")))
      .orderBy(asc(teams.name))
    : [];

  const publicTeamsEnabled = site.pages.some((candidate) => candidate.blocks.some((block) => block.kind === "teams"));
  const selectedTeam = teamSlug ? teamRows.find((team) => team.slug === teamSlug) : null;
  if (teamSlug && (!selectedTeam || !publicTeamsEnabled)) notFound();
  const teamFilter = selectedTeam ? or(eq(fixtures.homeTeamId, selectedTeam.id), eq(fixtures.awayTeamId, selectedTeam.id)) : undefined;
  const publicFixturesEnabled = site.pages.some((candidate) => candidate.blocks.some((block) => block.kind === "fixtures"));
  const publicResultsEnabled = site.pages.some((candidate) => candidate.blocks.some((block) => block.kind === "results"));

  let match = null;
  let matchScorecard = null;
  if (fixtureId) {
    if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(fixtureId)) notFound();
    match = await getCricketMatch(db, site.clubId, fixtureId);
    const isResult = match?.status === "completed";
    const isUpcoming = match?.status === "scheduled" || match?.status === "rescheduled";
    if (!match || (isResult ? !publicResultsEnabled : !isUpcoming || !publicFixturesEnabled)) notFound();
    if (isResult) matchScorecard = (await getCricketScorecard(db, site.clubId, fixtureId))?.published ?? null;
  }

  const fixtureFields = {
    id: fixtures.id,
    homeTeamId: fixtures.homeTeamId,
    awayTeamId: fixtures.awayTeamId,
    opponentName: fixtures.opponentName,
    scheduledAt: fixtures.scheduledAt,
  };
  const upcomingQuery = club && (needs("fixtures") || (selectedTeam && publicFixturesEnabled))
    ? db.select(fixtureFields).from(fixtures)
      .where(and(
        eq(fixtures.clubId, club.id),
        inArray(fixtures.fixtureStatus, ["scheduled", "rescheduled"]),
        teamFilter,
        gte(fixtures.scheduledAt, new Date()),
      ))
      .orderBy(asc(fixtures.scheduledAt)).limit(10)
    : [];
  const resultsQuery = club && (needs("results") || (selectedTeam && publicResultsEnabled))
    ? db.select({ ...fixtureFields, homeScore: fixtures.homeScore, awayScore: fixtures.awayScore,
      recordedAt: cricketScorecards.publishedAt, resultSummary: fixtures.resultSummary })
      .from(fixtures)
      .leftJoin(cricketScorecards, and(eq(cricketScorecards.fixtureId, fixtures.id), eq(cricketScorecards.clubId, club.id)))
      .where(and(eq(fixtures.clubId, club.id), eq(fixtures.fixtureStatus, "completed"), teamFilter))
      .orderBy(desc(fixtures.scheduledAt)).limit(10)
    : [];

  const [fixtureRows, results, headlines] = await Promise.all([
    upcomingQuery, resultsQuery,
    needs("news") ? listPublicWebsiteArticles(db, site.websiteId) : [],
  ]);
  const teamNames = new Map(teamRows.map((team) => [team.id, team.name]));

  function fixtureList(rows: Array<(typeof fixtureRows)[number] & { homeScore?: string | null; awayScore?: string | null; recordedAt?: Date | null; resultSummary?: string | null }>, completed: boolean) {
    if (!rows.length) return <p>{completed ? "No results yet." : "No upcoming fixtures."}</p>;
    return (
      <ul className="tb-public__match-list">
        {rows.map((fixture) => {
          const home = (fixture.homeTeamId ? teamNames.get(fixture.homeTeamId) : fixture.opponentName) ?? "Home team";
          const away = (fixture.awayTeamId ? teamNames.get(fixture.awayTeamId) : fixture.opponentName) ?? "Away team";
          return (
            <li key={fixture.id}>
              <a className="tb-public__match-row" href={`${homeHref}/matches/${fixture.id}`} aria-label={`View ${home} vs ${away}`}>
                <span className="tb-public__match-meta">
                  <strong>{completed ? "Final" : "Upcoming"}</strong>
                  <span>{formatWhen(fixture.scheduledAt, club?.timezone)}</span>
                </span>
                <span className="tb-public__match-teams">
                  <span>{home}{completed && <b>{fixture.homeScore ?? "—"}</b>}</span>
                  <span>{away}{completed && <b>{fixture.awayScore ?? "—"}</b>}</span>
                  {fixture.recordedAt && fixture.resultSummary && <small>{fixture.resultSummary}</small>}
                </span>
                <span className="tb-public__match-link"><span>{completed ? "View result" : "View fixture"}</span><ArrowUpRight size={18} aria-hidden="true" /></span>
              </a>
            </li>
          );
        })}
      </ul>
    );
  }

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
            <span className="tb-public__eyebrow">{publishedSite.clubName}</span>
            <h2>{block.text}</h2>
            {block.caption && <p className="tb-public__hero-description">{block.caption}</p>}
            {block.ctaLabel && block.ctaUrl && (
              <a className="tb-public__button" href={pageLink(block.ctaUrl)}>
                {block.ctaLabel}
              </a>
            )}
          </section>
        );
      case "feature":
        return <section key={index} className={`tb-public__feature${block.align === "right" ? " tb-public__feature--reverse" : ""}`}>
          {block.url && <img src={block.url} alt={block.alt ?? ""} loading="lazy" />}
          <div><span className="tb-public__eyebrow">{block.caption ?? "Around the club"}</span><h2>{block.text}</h2>
          {(block.items ?? []).map((item, i) => <p key={i}>{item.value}</p>)}
          {block.ctaLabel && block.ctaUrl && <a className="tb-public__text-link" href={pageLink(block.ctaUrl)}>{block.ctaLabel} <ArrowUpRight size={19}/></a>}</div>
        </section>;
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
              <a className="tb-public__button" href={pageLink(block.ctaUrl)}>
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
                {publishedSite.logoUrl && <img src={publishedSite.logoUrl} alt="" width={56} height={56} />}<a href={teamHref(team.slug)}>{team.name}<ArrowUpRight size={20}/></a>
                {team.ageGroup ? <span> · {team.ageGroup}</span> : null}
              </li>
            ))}
          </ul>
        );
      case "fixtures":
        return <div key={index}>{fixtureList(fixtureRows, false)}</div>;
      case "results":
        return <div key={index}>{fixtureList(results, true)}</div>;
      case "leagueTable":
        return <p key={index} className="tb-public__module-empty">League table data will appear here once a competition is connected.</p>;
      case "events":
        return <p key={index} className="tb-public__module-empty">Club events will appear here once the club calendar is connected.</p>;
      case "news":
        return headlines.length === 0 ? <p key={index}>No club news yet.</p> : (
          <ul key={index} className="tb-public__news">
            {headlines.map(({ slug, content }) => content && (
              <li key={slug}>
                <span className="tb-public__eyebrow">Club news</span><a href={articleHref(slug)}>{content.title}<ArrowUpRight size={22}/></a>
                {content.summary && <p>{content.summary}</p>}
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
  const accent = theme.primaryColour ?? site.primaryColour ?? "var(--tb-public-green)";
  const secondary = theme.secondaryColour ?? site.secondaryColour ?? "var(--tb-teal)";
  const headerTitle = theme.headerTitle?.trim() || site.clubName;
  const headerStyle = theme.headerStyle ?? "classic";
  const headerAlignment = theme.headerAlignment ?? "left";
  const headerLogoShape = theme.headerLogoShape ?? "rounded";
  const headerBackground = theme.headerBackgroundColour ?? accent;
  const headerText = theme.headerTextColour ?? "#ffffff";
  const headerLinks = theme.headerLinks ?? [];
  const headerSponsors = (theme.headerSponsors ?? []).filter((sponsor) => sponsor.active !== false);
  const footerAffiliations = theme.footerAffiliations ?? [];
  const width =
    theme.layoutWidth === "narrow" ? "640px" : theme.layoutWidth === "wide" ? "1100px" : "1080px";
  const navPages = site.pages.filter((page) => page.showInNav);

  return (
    <main
      className={`${match ? "tb-public tb-public--match" : "tb-public"}${isHomepage ? ` tb-public--homepage-${theme.homepageTemplate ?? "editorial"}` : ""}`}
      style={{
        ["--tb-public-accent" as string]: accent,
        ["--tb-public-secondary" as string]: secondary,
        ["--tb-public-width" as string]: width,
        ["--tb-public-font" as string]: FONT_STACKS[theme.fontFamily ?? "system"] ?? FONT_STACKS.system,
        ["--tb-public-header-bg" as string]: headerBackground,
        ["--tb-public-header-text" as string]: headerText,
      }}
    >
      {theme.headerShowUtility !== false && (
        <div className="tb-public__utility">
          <span>{theme.headerTagline?.trim() || "Cricket. Community. Club life."}</span>
          <div className="tb-public__utility-links">
            {headerLinks.map((link) => <a key={`${link.label}-${link.url}`} href={link.url} target={link.newWindow ? "_blank" : undefined} rel={link.newWindow ? "noreferrer" : undefined}>{link.label} <ArrowUpRight size={14}/></a>)}
            <a href={`${homeHref}/-/account`}>Member login <ArrowUpRight size={14}/></a>
          </div>
        </div>
      )}
      <header
        className={`tb-public__header tb-public__header--${headerStyle} tb-public__header--${headerAlignment}`}
        style={{
          ["--tb-public-header-bg" as string]: headerBackground,
          ["--tb-public-header-text" as string]: headerText,
        }}
      >
        <a className="tb-public__brand" href={homeHref}>
          {site.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={site.logoUrl} alt={`${headerTitle} logo`} className={`tb-public__logo tb-public__logo--${headerLogoShape}`} />
          ) : <span className={`tb-public__club-initial tb-public__logo--${headerLogoShape}`} aria-hidden="true">{headerTitle.trim().charAt(0).toUpperCase()}</span>}
          <h1>{headerTitle}</h1>
        </a>
        {theme.headerShowJoin !== false && (
          <a className="tb-public__join" href={site.pages.some(p => p.slug === "join") ? `${homeHref}/join` : `${homeHref}/-/account`}>Join the club <ArrowUpRight size={17}/></a>
        )}
        {theme.headerShowNavigation !== false && (
          <nav className="tb-public__nav" aria-label="Site pages">
            {navPages.map((page) => (
              <a key={page.slug} href={pageHref(page.slug)} aria-current={page.slug === activeSlug ? "page" : undefined}>
                {page.title}
              </a>
            ))}
          </nav>
        )}
        {headerSponsors.length > 0 && (
          <div className="tb-public__sponsors" aria-label="Featured sponsors">
            {headerSponsors.map((sponsor) => {
              const content = sponsor.imageUrl
                ? <img src={sponsor.imageUrl} alt={sponsor.name} />
                : <span>{sponsor.name}</span>;
              return sponsor.url
                ? <a key={sponsor.name} href={sponsor.url} target="_blank" rel="noreferrer">{content}</a>
                : <span key={sponsor.name}>{content}</span>;
            })}
          </div>
        )}
      </header>

      {!pageSlug && !articleSlug && !teamSlug && !fixtureId && (
        <LegacyPageLinks links={site.pages
          .filter((candidate) => candidate.slug !== site.homeSlug)
          .map(({ slug }) => ({ slug, href: pageHref(slug) }))}
        />
      )}
      {match && (
        <section className="tb-public__match-page" aria-label="Match centre">
          <CricketMatchView match={match} scorecard={matchScorecard} publicView
            backHref={site.pages.some((candidate) => candidate.slug === "matches") ? pageHref("matches") : homeHref} />
        </section>
      )}
      {page && (
        <section id={page.slug} className="tb-public__section">
          {page.slug !== site.homeSlug && <h2 className="tb-public__page-title">{page.title}</h2>}
          {page.blocks.filter(homepageBlockEnabled).length === 0
            ? <p>This page has no content yet.</p>
            : page.blocks.filter(homepageBlockEnabled).map((block, index) => renderBlock(block, index))}
        </section>
      )}
      {selectedTeam && (
        <section className="tb-public__section">
          <h2>{selectedTeam.name}</h2>
          {selectedTeam.ageGroup && <p>{selectedTeam.ageGroup}</p>}
          {publicFixturesEnabled && (
            <>
              <h3>Upcoming fixtures</h3>
              {renderBlock({ kind: "fixtures" }, 0)}
            </>
          )}
          {publicResultsEnabled && (
            <>
              <h3>Recent results</h3>
              {renderBlock({ kind: "results" }, 1)}
            </>
          )}
        </section>
      )}
      {article?.content && (
        <article className="tb-public__section tb-public__article">
          <h2>{article.content.title}</h2>
          {article.content.summary && <p><strong>{article.content.summary}</strong></p>}
          <p className="tb-public__article-body">{article.content.body}</p>
        </article>
      )}

      {theme.leagueBanner && isHomepage && (
        <section className="tb-public__league-banner" aria-label="League affiliation">
          {theme.leagueBanner.url ? (
            <a href={theme.leagueBanner.url} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={theme.leagueBanner.imageUrl} alt={theme.leagueBanner.name} />
            </a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={theme.leagueBanner.imageUrl} alt={theme.leagueBanner.name} />
          )}
          <span>{theme.leagueBanner.name}</span>
        </section>
      )}

      <footer className="tb-public__footer">
        <div className="tb-public__footer-brand">{site.logoUrl && <img src={site.logoUrl} alt="" width={64} height={64}/>}<strong>{site.clubName}</strong></div>
        {footerAffiliations.length > 0 && (
          <div className="tb-public__affiliations" aria-label="Club affiliations">
            {footerAffiliations.map((affiliation) => {
              const content = affiliation.imageUrl
                ? <img src={affiliation.imageUrl} alt={affiliation.name} />
                : <span>{affiliation.name}</span>;
              return affiliation.url
                ? <a key={affiliation.name} href={affiliation.url} target="_blank" rel="noreferrer">{content}</a>
                : <span key={affiliation.name}>{content}</span>;
            })}
          </div>
        )}
        <nav aria-label="Footer pages">{navPages.map(page => <a key={page.slug} href={pageHref(page.slug)}>{page.title}</a>)}<a href={`${homeHref}/-/account`}>Member login</a></nav>
        {theme.showPoweredBy !== false && (
          <a href="/" className="tb-public__powered">
            <BrandLogo className="tb-public__powered-logo" />
            <span>Powered by TeamBaze</span>
          </a>
        )}
      </footer>
    </main>
  );
}
