import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerPortalSummary } from "@teambaze/database";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate, initials } from "../../../../lib/club-workspace-format";

/**
 * Player My Profile — Player Flow screen 2.
 *
 * Built from the approved design (TeamBaze player profile) on existing
 * TeamBaze tokens. Every field is a real column: club membership,
 * player profile (DOB, cap/player number, position, dominant hand), user
 * contact (email, phone), and team memberships.
 *
 * HONESTY RULE: batting/bowling style, home address, photo upload and
 * QR gate-pass scanning have no backing tables or integrations yet, so the
 * page says so instead of showing placeholders that look like data.
 * Read-only for now — profile edits land with the account-settings writes.
 */
export const dynamic = "force-dynamic";

function ageFrom(dateOfBirth: string): number | null {
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(dob.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

export default async function PlayerProfilePage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view your profile.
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
          You need an active club membership to view your profile.
        </Alert>
      </div>
    );
  }

  let data;
  try {
    data = await getPlayerPortalSummary(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Profile unavailable">
          We couldn&apos;t load your profile. Reload to try again; if it keeps
          happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  const profile = data.profile;
  const membership = data.membership;
  const primaryTeam = data.teams[0] ?? null;
  const age = profile?.dateOfBirth ? ageFrom(profile.dateOfBirth) : null;

  return (
    <div className="tb-page">
      {/* ---- Hero ---- */}
      <header className="tb-page__head">
        <div className="tb-row" style={{ gap: "var(--d-space-md)" }}>
          <span
            aria-hidden="true"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 56,
              height: 56,
              borderRadius: "var(--d-radius-pill, 999px)",
              background: "var(--d-color-primary-soft, #e8ecff)",
              color: "var(--d-color-primary, #4f5de0)",
              fontWeight: 700,
              fontSize: "1.25rem",
            }}
          >
            {initials(workspace.user.name)}
          </span>
          <div>
            <h1>{workspace.user.name}</h1>
            <p>
              {primaryTeam
                ? `${primaryTeam.name}${
                    primaryTeam.jerseyNumber != null
                      ? ` · Cap #${String(primaryTeam.jerseyNumber).padStart(2, "0")}`
                      : ""
                  } — ${club.name}.`
                : `${club.name}. No team assignment yet.`}
            </p>
          </div>
        </div>
        <Badge tone={membership?.membershipStatus === "active" ? "mint" : "slate"}>
          {membership?.membershipStatus === "active"
            ? "Active member"
            : membership?.membershipStatus === "pending"
              ? "Membership pending"
              : "No membership"}
        </Badge>
      </header>

      <Alert tone="info" title="Read-only view">
        This page shows what the club system holds for you. Profile edits and
        photo upload arrive with the account settings screens; the Clubhouse
        Pass QR gate-scanning is not integrated yet either.
      </Alert>

      <div className="tb-split">
        <div className="tb-stack">
          {/* ---- Clubhouse Pass ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Clubhouse Pass</h2>
                <p className="tb-dash-caption">Your club membership details</p>
              </div>
            </div>
            {membership ? (
              <dl className="tb-kv">
                <dt>Membership number</dt>
                <dd>{membership.membershipNumber ?? "Not issued yet"}</dd>
                <dt>Status</dt>
                <dd>
                  {membership.membershipStatus === "active"
                    ? "Active"
                    : membership.membershipStatus === "pending"
                      ? "Awaiting approval"
                      : membership.membershipStatus}
                </dd>
                {membership.joinedAt && (
                  <>
                    <dt>Member since</dt>
                    <dd>
                      {formatDate(membership.joinedAt, {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </dd>
                  </>
                )}
                {membership.approvedAt && (
                  <>
                    <dt>Approved</dt>
                    <dd>
                      {formatDate(membership.approvedAt, {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </dd>
                  </>
                )}
              </dl>
            ) : (
              <EmptyState
                title="No membership record"
                description="Your club membership has not been set up yet. Ask the club administrator to add you."
              />
            )}
          </Card>

          {/* ---- Teams & roles ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Teams &amp; Roles</h2>
                <p className="tb-dash-caption">
                  {data.teams.length} {data.teams.length === 1 ? "team" : "teams"}
                </p>
              </div>
            </div>
            {data.teams.length ? (
              <dl className="tb-kv">
                {data.teams.map((team) => (
                  <div
                    key={team.teamId}
                    className="tb-row"
                    style={{ justifyContent: "space-between", gap: "var(--d-space-sm)" }}
                  >
                    <dt style={{ margin: 0 }}>{team.name}</dt>
                    <dd style={{ margin: 0 }}>
                      {team.jerseyNumber != null
                        ? `Cap #${String(team.jerseyNumber).padStart(2, "0")}`
                        : "No cap number"}{" "}
                      · player, since {formatDate(team.joinedAt, { year: "numeric", month: "short" })}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <EmptyState
                title="No team yet"
                description="A club administrator adds you to teams in Members & Teams. You will appear here automatically."
              />
            )}
          </Card>
        </div>

        <div className="tb-stack">
          {/* ---- Athletic details ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Athletic Details</h2>
                <p className="tb-dash-caption">From your player profile</p>
              </div>
            </div>
            {profile ? (
              <dl className="tb-kv">
                <dt>Date of birth</dt>
                <dd>
                  {profile.dateOfBirth
                    ? formatDate(`${profile.dateOfBirth}T00:00:00`, {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })
                    : "Not recorded"}
                </dd>
                {age != null && (
                  <>
                    <dt>Age</dt>
                    <dd>{age}</dd>
                  </>
                )}
                <dt>Playing position</dt>
                <dd>{profile.playingPosition ?? "Not recorded"}</dd>
                <dt>Player number</dt>
                <dd>{profile.playerNumber ?? "Not recorded"}</dd>
                <dt>Dominant hand</dt>
                <dd>{profile.dominantHand ?? "Not recorded"}</dd>
              </dl>
            ) : (
              <EmptyState
                title="No player profile yet"
                description="Your club has not set up a player profile for you. Athletic details appear once the club records them."
              />
            )}
          </Card>

          {/* ---- Contact info ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Contact Information</h2>
                <p className="tb-dash-caption">How the club reaches you</p>
              </div>
            </div>
            <dl className="tb-kv">
              <dt>Email</dt>
              <dd>{data.contact.email}</dd>
              <dt>Phone</dt>
              <dd>{data.contact.phoneNumber ?? "Not recorded"}</dd>
              <dt>Address</dt>
              <dd>Not collected — no address field in the club system yet</dd>
            </dl>
          </Card>

          {/* ---- Emergency contact ---- */}
          <Card>
            <div className="tb-cardhead">
              <div>
                <h2>Emergency Contact</h2>
                <p className="tb-dash-caption">Reference held on your player profile</p>
              </div>
            </div>
            {profile?.emergencyContactReference ? (
              <p style={{ margin: 0 }}>{profile.emergencyContactReference}</p>
            ) : (
              <EmptyState
                title="No emergency contact recorded"
                description="The club can add an emergency contact reference to your player profile."
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}