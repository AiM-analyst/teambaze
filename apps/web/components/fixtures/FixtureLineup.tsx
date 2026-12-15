"use client";

import { useState } from "react";
import { Alert, Badge, Button, Card } from "@teambaze/ui";
import { apiFetch } from "../../lib/member-api";

interface Lineup {
  draftPlayerIds: string[];
  publishedPlayerIds: string[] | null;
}

type Action = "save" | "publish" | "unpublish";

export function FixtureLineup({ clubId, fixtureId, teamId, players, initial, open }: {
  clubId: string;
  fixtureId: string;
  teamId: string;
  players: Array<{ userId: string; name: string; response: string }>;
  initial: Lineup | null;
  open: boolean;
}) {
  const [saved, setSaved] = useState<Lineup>(initial ?? { draftPlayerIds: [], publishedPlayerIds: null });
  const [draft, setDraft] = useState(saved.draftPlayerIds);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const dirty = draft.join(",") !== saved.draftPlayerIds.join(",");
  const published = saved.publishedPlayerIds !== null;
  const pendingChanges = published && saved.publishedPlayerIds?.join(",") !== saved.draftPlayerIds.join(",");
  const names = new Map(players.map((player) => [player.userId, player.name]));

  function move(index: number, offset: -1 | 1) {
    const next = [...draft];
    const target = index + offset;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target]!, next[index]!];
    setDraft(next);
  }

  async function submit(action: Action) {
    if (busy) return;
    setBusy(action);
    setError(null);
    setNotice("");
    const response = await apiFetch<{ lineup: Lineup }>(`/api/clubs/${clubId}/fixtures/${fixtureId}/lineup`, {
      method: "PATCH",
      body: JSON.stringify({ action, teamId, ...(action === "save" ? { playerIds: draft } : {}) }),
    });
    setBusy(null);
    if (!response.ok) {
      setError(response.error === "invalid_lineup"
        ? "Choose up to 11 current squad players. Remove anyone who has left the squad."
        : response.error === "selection_closed"
          ? "Lineup edits close at the scheduled start."
          : "Could not update the lineup. Try again.");
      return;
    }
    setDraft(response.data.lineup.draftPlayerIds);
    setSaved(response.data.lineup);
    setNotice(action === "save" ? "Draft saved." : action === "publish" ? "Lineup shared with the squad." : "Lineup withdrawn.");
  }

  return (
    <Card>
      <div className="tb-cardhead">
        <h2>Starting lineup</h2>
        <Badge tone={published ? "mint" : "slate"}>{published ? "Shared with squad" : "Private draft"}</Badge>
      </div>
      {pendingChanges && <p className="tb-dash-caption">A newer draft is ready to publish.</p>}
      {error && <Alert tone="warning" title="Lineup">{error}</Alert>}
      {notice && <p role="status">{notice}</p>}
      {!open && <p>Lineup edits close at the scheduled start.</p>}

      {draft.length > 0 && (
        <ol>
          {draft.map((id, index) => (
            <li key={id}>
              <div className="tb-row">
                <span>{names.get(id) ?? "Former squad member"}</span>
                {open && (
                  <>
                    <Button type="button" variant="secondary" disabled={busy !== null || index === 0} aria-label={`Move position ${index + 1} up`} onClick={() => move(index, -1)}>Up</Button>
                    <Button type="button" variant="secondary" disabled={busy !== null || index === draft.length - 1} aria-label={`Move position ${index + 1} down`} onClick={() => move(index, 1)}>Down</Button>
                    <Button type="button" variant="secondary" disabled={busy !== null} aria-label={`Remove position ${index + 1}`} onClick={() => setDraft(draft.filter((playerId) => playerId !== id))}>Remove</Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {open && (
        <fieldset disabled={busy !== null} className="tb-club__form">
          <legend>Choose up to 11 squad players</legend>
          {players.filter((player) => !draft.includes(player.userId)).map((player) => (
            <Button
              key={player.userId}
              type="button"
              variant="secondary"
              disabled={draft.length >= 11}
              onClick={() => setDraft([...draft, player.userId])}
            >
              Add {player.name}
            </Button>
          ))}
        </fieldset>
      )}
      <div className="tb-member-form__actions">
        {open && (
          <>
            <Button type="button" variant="secondary" loading={busy === "save"} disabled={busy !== null || !dirty} onClick={() => void submit("save")}>Save draft</Button>
            <Button type="button" loading={busy === "publish"} disabled={busy !== null || dirty || draft.length === 0} onClick={() => void submit("publish")}>Publish to squad</Button>
          </>
        )}
        {published && (
          <Button type="button" variant="secondary" loading={busy === "unpublish"} disabled={busy !== null || dirty} onClick={() => void submit("unpublish")}>Withdraw lineup</Button>
        )}
      </div>
    </Card>
  );
}
