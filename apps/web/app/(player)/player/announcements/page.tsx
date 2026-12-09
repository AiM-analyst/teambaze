import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerNotices } from "@teambaze/database";
import { Megaphone } from "lucide-react";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Player Announcements — the player's own notifications feed.
 *
 * Real rows only: the notifications table, filtered to the caller's userId
 * and club. No read/unread write path exists yet, so the page does not
 * pretend there is one.
 */
export const dynamic = "force-dynamic";

export default async function PlayerAnnouncementsPage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view announcements.
        </Alert>
      </div>
    );
  }

  const { workspace } = portal;
  const club = workspace.club;
  if (!club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view announcements.
        </Alert>
      </div>
    );
  }

  let notices;
  try {
    notices = await getPlayerNotices(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Announcements unavailable">
          We couldn&apos;t load your announcements. Reload to try again; if
          it keeps happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Announcements</h1>
          <p>
            {notices.length
              ? `${notices.length} notice${notices.length === 1 ? "" : "s"} from ${club.name}.`
              : `Notices from ${club.name}.`}
          </p>
        </div>
        <Megaphone size={20} aria-hidden="true" />
      </header>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Latest notices</h2>
            <p className="tb-dash-caption">Newest first</p>
          </div>
          {notices.length > 0 && <Badge tone="slate">{notices.length}</Badge>}
        </div>
        {notices.length ? (
          <div className="tb-stack">
            {notices.map((notice) => (
              <div
                key={notice.id}
                style={{
                  padding: "var(--d-space-sm) 0",
                  borderBottom: "1px solid var(--d-color-border, #e5e7eb)",
                }}
              >
                <div
                  className="tb-row"
                  style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}
                >
                  <strong>{notice.subject ?? "Club announcement"}</strong>
                  <span className="tb-dash-caption">
                    {formatDate(notice.createdAt, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                {notice.body && (
                  <p className="tb-dash-caption" style={{ marginTop: "var(--d-space-xs)" }}>
                    {notice.body}
                  </p>
                )}
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No announcements yet"
            description="Club notices — matchday updates, selections and messages — appear here when your club sends them."
          />
        )}
      </Card>
    </div>
  );
}