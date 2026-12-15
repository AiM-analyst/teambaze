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

export default async function WebsitePage() {
  const workspace = await getWorkspace();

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
      templates={WEBSITE_TEMPLATES.map(({ key, name, description, pages }) => ({
        key, name, description, pages: pages.map((page) => page.title),
      }))}
      permissions={workspace.permissions}
    />
  );
}
