"use client";

import * as React from "react";
import { Alert, Badge, Button, Card, EmptyState, Select } from "@teambaze/ui";
import { guardianApi, type GuardianLink } from "../../lib/club-ops-api";
import { memberApi, type Member } from "../../lib/member-api";

/**
 * Parent/guardian links — Club Admin side only.
 *
 * A club administrator links an existing parent account to an existing child
 * account. Both must already be members of this club; the API refuses
 * anything else. Revoking withdraws access but keeps the history.
 */
async function listActiveMembers(clubId: string, signal: AbortSignal): Promise<Member[] | null> {
  const members: Member[] = [];
  const limit = 100;
  for (let offset = 0; !signal.aborted; offset += limit) {
    const result = await memberApi.list(clubId, { status: "active", limit, offset });
    if (!result.ok) return null;
    members.push(...result.data.members);
    if (result.data.members.length < limit || members.length >= result.data.page.total) return members;
  }
  return null;
}

export function GuardiansPanel({
  clubId,
  permissions,
}: {
  clubId: string;
  permissions: string[];
}) {
  const canManage = permissions.includes("members.approve");
  const [links, setLinks] = React.useState<GuardianLink[]>([]);
  const [members, setMembers] = React.useState<Member[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [parentUserId, setParentUserId] = React.useState("");
  const [childUserId, setChildUserId] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([guardianApi.list(clubId), listActiveMembers(clubId, controller.signal)])
      .then(([linkResult, memberResult]) => {
        if (controller.signal.aborted) return;
        if (!linkResult.ok) {
          setError("Guardian links could not be loaded.");
          return;
        }
        setLinks(linkResult.data.links);
        if (memberResult) setMembers(memberResult);
        else setError("Active members could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  const memberOptions = [
    { value: "", label: "Choose a member…" },
    ...members.map((member) => ({
      value: member.user.id,
      label: `${member.user.displayName ?? member.user.emailMasked} (${member.membershipNumber})`,
    })),
  ];

  async function link(e: React.FormEvent) {
    e.preventDefault();
    if (!parentUserId || !childUserId) return;
    setBusy(true);
    setError(null);
    const result = await guardianApi.link(clubId, { parentUserId, childUserId, verify: true });
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? "That guardian link could not be created.");
      return;
    }
    setParentUserId("");
    setChildUserId("");
    refresh();
    // The members table is a sibling client component. Notify it so the
    // parent's new membership tag appears without requiring a page reload.
    window.dispatchEvent(new Event("teambaze:members-refresh"));
  }

  async function revoke(linkId: string) {
    setBusy(true);
    setError(null);
    const result = await guardianApi.revoke(clubId, linkId);
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? "That link could not be revoked.");
      return;
    }
    refresh();
  }

  return (
    <Card>
      <div className="tb-cardhead">
        <h2>Parent &amp; guardian links</h2>
        <Badge tone="slate">{links.length} link{links.length === 1 ? "" : "s"}</Badge>
      </div>
      <p className="tb-auth__help">
        Link a parent account to a child account so the parent can see that child&apos;s club
        information. Both people must already be active members of this club.
      </p>

      {error && <Alert tone="warning" title="Guardian links">{error}</Alert>}

      {loading ? (
        <p className="tb-auth__help">Loading links…</p>
      ) : links.length === 0 ? (
        <EmptyState
          title="No guardian links yet"
          description="Link a parent to a child below. Nothing is shared until a link exists."
        />
      ) : (
        <ul className="tb-list">
          {links.map((link) => (
            <li key={link.id} className="tb-list__item">
              <div className="tb-list__main">
                <p className="tb-list__title">
                  {link.parentName} → {link.childName}
                </p>
                <p className="tb-list__sub">
                  {link.relationshipType} · {link.parentEmail}
                </p>
              </div>
              <div className="tb-guardian-row__actions">
                <Badge tone={link.verificationStatus === "verified" ? "mint" : "slate"}>
                  {link.verificationStatus}
                </Badge>
                {canManage && link.verificationStatus !== "revoked" && (
                  <Button variant="secondary" onClick={() => revoke(link.id)} disabled={busy}>
                    Revoke
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form className="tb-club__form" onSubmit={link}>
          <div className="tb-club__grid">
            <Select
              label="Parent / guardian"
              id="guardian-parent"
              value={parentUserId}
              onChange={(e) => setParentUserId(e.target.value)}
              options={memberOptions}
            />
            <Select
              label="Child"
              id="guardian-child"
              value={childUserId}
              onChange={(e) => setChildUserId(e.target.value)}
              options={memberOptions}
            />
          </div>
          <Button
            type="submit"
            loading={busy}
            disabled={!parentUserId || !childUserId || parentUserId === childUserId}
          >
            Link guardian
          </Button>
        </form>
      )}
    </Card>
  );
}
