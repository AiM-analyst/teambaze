"use client";

import * as React from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  TextInput,
} from "@teambaze/ui";
import { fixtureApi, teamApi, type Fixture, type TeamSummary } from "../../lib/club-ops-api";
import "./fixtures.css";
import {
  ClipboardCheck,
  Goal,
  Plus,
  Repeat,
  Table2,
  Users,
} from "lucide-react";

const STATUSES = [
  { value: "scheduled", label: "Scheduled" },
  { value: "rescheduled", label: "Rescheduled" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "postponed", label: "Postponed" },
  { value: "cancelled", label: "Cancelled" },
];

function message(error: string, fallback: string): string {
  const known: Record<string, string> = {
    forbidden: "Your role does not allow that change.",
    unauthenticated: "Your session expired. Sign in again.",
    not_found: "That fixture no longer exists in this club.",
    invalid_team: "A selected team is not part of this club.",
    invalid_date: "That date and time is not valid.",
    network_error: "Could not reach the server. Check your connection and try again.",
  };
  return known[error] ?? fallback;
}

function formatWhen(value: string | null): string {
  if (!value) return "Date not set";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not set";
  return date.toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Convert an ISO timestamp into the value a datetime-local input expects. */
function toLocalInput(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function FixturesWorkspace({
  clubId,
  permissions,
}: {
  clubId: string;
  permissions: string[];
}) {
  const canManage = permissions.includes("fixtures.manage");
  const [fixtures, setFixtures] = React.useState<Fixture[]>([]);
  const [teams, setTeams] = React.useState<TeamSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [homeTeamId, setHomeTeamId] = React.useState("");
  const [awayTeamId, setAwayTeamId] = React.useState("");
  const [scheduledAt, setScheduledAt] = React.useState("");
  const [createBusy, setCreateBusy] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  const [editing, setEditing] = React.useState<Fixture | null>(null);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([fixtureApi.list(clubId), teamApi.list(clubId)])
      .then(([fixtureResult, teamResult]) => {
        if (controller.signal.aborted) return;
        if (!fixtureResult.ok) {
          setError(message(fixtureResult.error, "Fixtures could not be loaded."));
          setFixtures([]);
        } else {
          setFixtures(fixtureResult.data.fixtures);
        }
        if (teamResult.ok) setTeams(teamResult.data.teams);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  async function createFixture(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    const result = await fixtureApi.create(clubId, {
      homeTeamId: homeTeamId || null,
      awayTeamId: awayTeamId || null,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(message(result.error, "That fixture could not be created."));
      return;
    }
    setHomeTeamId("");
    setAwayTeamId("");
    setScheduledAt("");
    setCreateOpen(false);
    refresh();
  }

  const upcoming = fixtures.filter(
    (fixture) => fixture.fixtureStatus === "scheduled" || fixture.fixtureStatus === "rescheduled",
  ).length;
  const completed = fixtures.filter((fixture) => fixture.fixtureStatus === "completed").length;

  const teamOptions = [
    { value: "", label: "Not set" },
    ...teams.map((team) => ({ value: team.id, label: team.name })),
  ];

  const nextFixture = fixtures
    .filter((f) => f.scheduledAt && new Date(f.scheduledAt).getTime() >= Date.now())
    .sort(
      (a, b) => new Date(a.scheduledAt as string).getTime() - new Date(b.scheduledAt as string).getTime(),
    )[0];

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Fixtures &amp; Matchday</h1>
            <Badge tone="mint">Live</Badge>
          </div>
          <p>Schedule matches between your squads and record results as they happen.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Season">
            <Repeat size={20} aria-hidden="true" />
            Current season
          </span>
          {canManage && (
            <Button onClick={() => setCreateOpen(true)} disabled={teams.length === 0}>
              <Plus size={20} aria-hidden="true" />
              Add Fixture
            </Button>
          )}
        </div>
      </div>

      <section className="tb-kpis" aria-label="Fixture totals">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Upcoming Fixtures</span>
              <div className="tb-stat__value">{upcoming}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Goal size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">
            {nextFixture
              ? `Next: ${nextFixture.homeTeamName ?? "TBD"} vs ${nextFixture.awayTeamName ?? "TBD"}`
              : "No fixtures scheduled yet"}
          </p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Matches Played</span>
              <div className="tb-stat__value">{completed}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <ClipboardCheck size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">of {fixtures.length} fixtures recorded</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Squads</span>
              <div className="tb-stat__value">{teams.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Users size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Teams available to schedule</p>
        </div>
      </section>

      {error && <Alert tone="warning" title="Fixtures could not be loaded">{error}</Alert>}
      {canManage && teams.length === 0 && (
        <Alert tone="info" title="Add a team first">
          Fixtures are scheduled between your own squads, so create at least one team before adding a fixture.
        </Alert>
      )}

      <Card>
        <div className="tb-cardhead">
          <div>
            <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
              <h2>Fixtures</h2>
              <Badge tone="slate">{fixtures.length} recorded</Badge>
            </div>
            <p className="tb-dash-caption">Match schedule and roster status</p>
          </div>
        </div>
        {loading ? (
          <p className="tb-auth__help">Loading fixtures…</p>
        ) : fixtures.length === 0 ? (
          <EmptyState
            title="No fixtures recorded"
            description="Add a fixture to start building this season's schedule."
          />
        ) : (
          <div className="tb-stack" style={{ gap: "var(--d-space-sm)" }}>
            {fixtures.map((fixture) => {
              const when = fixture.scheduledAt ? new Date(fixture.scheduledAt) : null;
              const valid = when && !Number.isNaN(when.getTime());
              return (
                <div className="tb-dash-row" key={fixture.id}>
                  <div className="tb-dash-row__main">
                    <div className="tb-dash-datepill" aria-hidden="true">
                      <span className="tb-dash-datepill__dow">
                        {valid ? when.toLocaleDateString("en-GB", { weekday: "short" }) : "—"}
                      </span>
                      <span className="tb-dash-datepill__day">
                        {valid ? when.getDate() : "?"}
                      </span>
                      <span className="tb-dash-datepill__mon">
                        {valid ? when.toLocaleDateString("en-GB", { month: "short" }) : ""}
                      </span>
                    </div>
                    <div className="tb-dash-row__body">
                      <div className="tb-dash-row__meta">
                        <span>{valid ? when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "Time TBC"}</span>
                        <span>•</span>
                        <span>{formatWhen(fixture.scheduledAt)}</span>
                      </div>
                      <p className="tb-dash-row__title">
                        {fixture.homeTeamName ?? "TBD"} <span>vs</span>{" "}
                        {fixture.awayTeamName ?? "TBD"}
                      </p>
                      <p className="tb-dash-row__sub">
                        <Table2 size={16} aria-hidden="true" />
                        {fixture.homeScore || fixture.awayScore
                          ? `${fixture.homeScore ?? "-"} – ${fixture.awayScore ?? "-"}`
                          : "Result not recorded"}
                        {fixture.resultSummary ? ` · ${fixture.resultSummary}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="tb-dash-row__side">
                    <Badge tone={fixture.fixtureStatus === "completed" ? "mint" : "slate"}>
                      {fixture.fixtureStatus}
                    </Badge>
                    {canManage && (
                      <Button variant="secondary" onClick={() => setEditing(fixture)}>
                        Update
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add a fixture">
        <form className="tb-club__form" onSubmit={createFixture}>
          <div className="tb-club__grid">
            <Select
              label="Home team"
              id="fixture-home"
              value={homeTeamId}
              onChange={(e) => setHomeTeamId(e.target.value)}
              options={teamOptions}
            />
            <Select
              label="Away team"
              id="fixture-away"
              value={awayTeamId}
              onChange={(e) => setAwayTeamId(e.target.value)}
              options={teamOptions}
            />
          </div>
          <TextInput
            label="Date and time"
            id="fixture-when"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
          {createError && <Alert tone="warning" title="Could not add fixture">{createError}</Alert>}
          <div className="tb-fixture-modal__actions">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBusy} disabled={!homeTeamId && !awayTeamId}>
              Add fixture
            </Button>
          </div>
        </form>
      </Modal>

      {editing && (
        <UpdateFixtureDialog
          clubId={clubId}
          fixture={editing}
          onClose={() => setEditing(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}

function UpdateFixtureDialog({
  clubId,
  fixture,
  onClose,
  onChanged,
}: {
  clubId: string;
  fixture: Fixture;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [status, setStatus] = React.useState(fixture.fixtureStatus);
  const [when, setWhen] = React.useState(toLocalInput(fixture.scheduledAt));
  const [homeScore, setHomeScore] = React.useState(fixture.homeScore ?? "");
  const [awayScore, setAwayScore] = React.useState(fixture.awayScore ?? "");
  const [summary, setSummary] = React.useState(fixture.resultSummary ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await fixtureApi.update(clubId, fixture.id, {
      fixtureStatus: status,
      scheduledAt: when ? new Date(when).toISOString() : null,
      homeScore: homeScore.trim() || null,
      awayScore: awayScore.trim() || null,
      resultSummary: summary.trim() || null,
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That fixture could not be updated."));
      return;
    }
    onChanged();
    onClose();
  }

  return (
    <Modal open onClose={onClose} title="Update fixture">
      <form className="tb-club__form" onSubmit={save}>
        <div className="tb-club__grid">
          <Select
            label="Status"
            id="update-fixture-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            options={STATUSES}
          />
          <TextInput
            label="Date and time"
            id="update-fixture-when"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </div>
        <div className="tb-club__grid">
          <TextInput
            label="Home score"
            id="update-fixture-home"
            value={homeScore}
            onChange={(e) => setHomeScore(e.target.value)}
            placeholder="e.g. 187/6"
          />
          <TextInput
            label="Away score"
            id="update-fixture-away"
            value={awayScore}
            onChange={(e) => setAwayScore(e.target.value)}
            placeholder="e.g. 152"
          />
        </div>
        <TextInput
          label="Result summary"
          id="update-fixture-summary"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="e.g. Won by 35 runs"
        />
        {error && <Alert tone="warning" title="Could not save">{error}</Alert>}
        <div className="tb-fixture-modal__actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Save fixture
          </Button>
        </div>
      </form>
    </Modal>
  );
}
