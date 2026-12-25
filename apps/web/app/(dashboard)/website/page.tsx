import { WEBSITE_TEMPLATES } from "@teambaze/database";
import { Alert } from "@teambaze/ui";
import { WebsiteWorkspace } from "../../../components/website/WebsiteWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Website Management — reachable by any role holding `website.view`, which
 * includes club administrators. There is no second login and no separate
 * webmaster account: the same session and the same club scope apply.
 */
export const dynamic = "force-dynamic";

const SITE_CONTENT_SECTIONS = [
  "homepage", "news", "events", "photos", "videos", "sponsors", "documents", "links",
  "customSections", "staffOfficials", "policies",
] as const;

export default async function WebsitePage({ searchParams }: { searchParams?: { focus?: string; section?: string } }) {
  const workspace = await getWorkspace();
  const focus = searchParams?.focus === "design" || searchParams?.focus === "content"
    ? searchParams.focus
    : undefined;
  const contentSection = SITE_CONTENT_SECTIONS.includes(searchParams?.section as (typeof SITE_CONTENT_SECTIONS)[number])
    ? searchParams?.section as (typeof SITE_CONTENT_SECTIONS)[number]
    : "homepage";

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to manage a website.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("website.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Website management is not available to your role">
          Ask a club administrator if you need access to the club website.
        </Alert>
      </div>
    );
  }

  return (
    <WebsiteWorkspace
      clubId={workspace.club.id}
      clubSlug={workspace.club.slug}
      clubName={workspace.club.name}
      focus={focus}
      contentSection={contentSection}
      templates={WEBSITE_TEMPLATES.map(({ key, name, description, pages }) => ({
        key, name, description, pages: pages.map((page) => page.title),
      }))}
      permissions={workspace.permissions}
    />
  );
}
