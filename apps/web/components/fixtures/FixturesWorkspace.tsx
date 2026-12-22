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
import { fixtureApi, seasonApi, teamApi, venueApi, type Fixture, type SeasonSummary, type TeamSummary, type VenueSummary } from "../../lib/club-ops-api";
import "./fixtures.css";
import {
  ClipboardCheck,
  Goal,
  Plus,
  CalendarDays,
  Table2,
  Users,
} from "lucide-react";

const UPCOMING = new Set(["scheduled", "rescheduled", "in_progress"]);

function matchTitle(fixture: Fixture): string {
  return `${fixture.homeTeamName ?? "Home team TBC"} vs ${fixture.awayTeamName ?? "Away team TBC"}`;
}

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
    scorecard_owns_result: "Update the official result from the published cricket scorecard.",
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
  startCreating = false,
  initialMatchId,
}: {
  clubId: string;
  permissions: string[];
  startCreating?: boolean;
  initialMatchId?: string;
}) {
  const canManage = permissions.includes("fixtures.manage");
  const [fixtures, setFixtures] = React.useState<Fixture[]>([]);
  const [teams, setTeams] = React.useState<TeamSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [selectedTeamId, setSelectedTeamId] = React.useState("");
  const [teamPosition, setTeamPosition] = React.useState<"home" | "away">("home");
  const [opponentName, setOpponentName] = React.useState("");
  const [seasons, setSeasons] = React.useState<SeasonSummary[]>([]);
  const [venues, setVenues] = React.useState<VenueSummary[]>([]);
  const [seasonId, setSeasonId] = React.useState("");
  const [venueId, setVenueId] = React.useState("");
  const [scheduledAt, setScheduledAt] = React.useState("");
  const [createBusy, setCreateBusy] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const [importBusy, setImportBusy] = React.useState(false);
  const [importNotice, setImportNotice] = React.useState<string | null>(null);

  const [period, setPeriod] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [teamFilter, setTeamFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("");
  const [view, setView] = React.useState("list");
  const [details, setDetails] = React.useState<Fixture | null>(null);
  const [editing, setEditing] = React.useState<Fixture | null>(null);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    if (startCreating && canManage) setCreateOpen(true);
  }, [startCreating, canManage]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([fixtureApi.list(clubId), teamApi.list(clubId), seasonApi.list(clubId), venueApi.list(clubId)])
      .then(([fixtureResult, teamResult, seasonResult, venueResult]) => {
        if (controller.signal.aborted) return;
        if (!fixtureResult.ok) {
          setError(message(fixtureResult.error, "Fixtures could not be loaded."));
          setFixtures([]);
        } else {
          setFixtures(fixtureResult.data.fixtures);
          if (initialMatchId && reloadToken === 0) {
            setDetails(fixtureResult.data.fixtures.find((fixture) => fixture.id === initialMatchId) ?? null);
          }
        }
        if (teamResult.ok) setTeams(teamResult.data.teams);
        if (seasonResult.ok) {
          setSeasons(seasonResult.data.seasons);
          setSeasonId((current) => current || (seasonResult.data.seasons.find((season) => season.status === "active")?.id ?? seasonResult.data.seasons[0]?.id ?? ""));
        }
        if (venueResult.ok) {
          setVenues(venueResult.data.venues);
          setVenueId((current) => current || venueResult.data.homeVenueId || venueResult.data.venues[0]?.id || "");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken, initialMatchId]);

  async function createFixture(e: React.FormEvent) {
    e.preventDefault();
    setCreateBusy(true);
    setCreateError(null);
    const result = await fixtureApi.create(clubId, {
      homeTeamId: teamPosition === "home" ? selectedTeamId : null,
      awayTeamId: teamPosition === "away" ? selectedTeamId : null,
      opponentName: opponentName.trim(),
      seasonId: seasonId || null,
      venueId: venueId || null,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    });
    setCreateBusy(false);
    if (!result.ok) {
      setCreateError(message(result.error, "That fixture could not be created."));
      return;
    }
    setSelectedTeamId("");
    setTeamPosition("home");
    setOpponentName("");
    setScheduledAt("");
    setImportNotice(null);
    setCreateOpen(false);
    refresh();
  }

  async function importPlayCricketSeason() {
    if (!seasonId) return;
    setImportBusy(true);
    setCreateError(null);
    setImportNotice(null);
    const result = await fixtureApi.importPlayCricketSeason(clubId, seasonId);
    if (result.ok) {
      setImportNotice(`${result.data.imported} fixture${result.data.imported === 1 ? "" : "s"} imported from PlayCricket; ${result.data.skipped} skipped.`);
      refresh();
    } else {
      setCreateError(message(result.error, "PlayCricket fixtures could not be imported."));
    }
    setImportBusy(false);
  }

  const upcoming = fixtures.filter(
    (fixture) => fixture.fixtureStatus === "scheduled" || fixture.fixtureStatus === "rescheduled",
  ).length;
  const completed = fixtures.filter((fixture) => fixture.fixtureStatus === "completed").length;

  const teamOptions = [
    ...teams.map((team) => ({ value: team.id, label: team.name })),
  ];
  const seasonOptions = [
    { value: "", label: "No season" },
    ...seasons.map((season) => ({ value: season.id, label: `${season.name}${season.status === "active" ? " · Active" : ""}` })),
  ];
  const venueOptions = [
    { value: "", label: "Venue not set" },
    ...venues.map((venue) => ({ value: venue.id, label: venue.name })),
  ];

  const nextFixture = fixtures
    .filter((f) => UPCOMING.has(f.fixtureStatus) && f.scheduledAt && Date.parse(f.scheduledAt) >= Date.now())
    .sort(
      (a, b) => new Date(a.scheduledAt as string).getTime() - new Date(b.scheduledAt as string).getTime(),
    )[0];

  const search = query.trim().toLowerCase();
  const visibleFixtures = fixtures.filter((fixture) =>
    (period === "all" || (period === "upcoming" ? UPCOMING.has(fixture.fixtureStatus) : !UPCOMING.has(fixture.fixtureStatus))) &&
    (!teamFilter || [fixture.homeTeamId, fixture.awayTeamId].includes(teamFilter)) &&
    (!statusFilter || fixture.fixtureStatus === statusFilter) &&
    (!search || [matchTitle(fixture), fixture.venueName, fixture.seasonName].join(" ").toLowerCase().includes(search)),
  );
  const groups = new Map<string, Fixture[]>();
  if (view === "agenda") {
    for (const fixture of [...visibleFixtures].sort((a, b) =>
      (a.scheduledAt ?? "\uffff").localeCompare(b.scheduledAt ?? "\uffff"),
    )) {
      const key = fixture.scheduledAt
        ? new Date(fixture.scheduledAt).toLocaleDateString("en-GB", { dateStyle: "full" })
        : "Date not set";
      const group = groups.get(key);
      if (group) group.push(fixture);
      else groups.set(key, [fixture]);
    }
  } else {
    groups.set("", visibleFixtures);
  }

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Fixtures &amp; Matchday</h1>
          </div>
          <p>Schedule matches between your squads and record results as they happen.</p>
        </div>
        <div className="tb-dash-toolbar">
          {permissions.includes("teams.view") && <a className="tb-link" href="/teams">View squads</a>}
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
              ? `Next: ${matchTitle(nextFixture)}`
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
          Create a squad before scheduling an internal match or adding an external opponent.
        </Alert>
      )}

      {nextFixture && (
        <section className="tb-matchday-next" aria-label="Next fixture">
          <div><p><CalendarDays size={16} aria-hidden /> Next match</p>
          <h2>{matchTitle(nextFixture)}</h2>
          <span>{formatWhen(nextFixture.scheduledAt)}{nextFixture.venueName ? ` · ${nextFixture.venueName}` : ""}</span></div>
          <Button variant="secondary" onClick={() => setDetails(nextFixture)}>View match</Button>
        </section>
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
        <div className="tb-matchday-tools">
          <div className="tb-matchday-tools__switches">
            <div className="tb-matchday-segment" role="group" aria-label="Fixture period">
              {[["all", "All fixtures"], ["upcoming", "Upcoming"], ["past", "Past & closed"]].map(([value, label]) =>
                <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>{label}</button>,
              )}
            </div>
            <div className="tb-matchday-segment" role="group" aria-label="Fixture layout">
              {[["list", "List"], ["agenda", "Agenda"]].map(([value, label]) =>
                <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>,
              )}
            </div>
          </div>
          <div className="tb-matchday-tools__filters">
            <TextInput id="fixture-search" label="Search fixtures" type="search" value={query}
              placeholder="Team, opponent, venue or season" onChange={(event) => setQuery(event.target.value)} />
            <Select id="fixture-team-filter" label="Squad" value={teamFilter} onChange={(event) => setTeamFilter(event.target.value)}
              options={[{ value: "", label: "All squads" }, ...teamOptions]} />
            <Select id="fixture-status-filter" label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}
              options={[{ value: "", label: "All statuses" }, ...STATUSES]} />
          </div>
        </div>
        {loading ? (
          <p className="tb-auth__help" role="status">Loading fixtures…</p>
        ) : fixtures.length === 0 ? (
          <EmptyState
            title="No fixtures recorded"
            description="Add a fixture to start building this season's schedule."
          />
        ) : visibleFixtures.length === 0 ? (
          <EmptyState title="No matching fixtures" description="Change the period, search, or filters to see other matches." />
        ) : (
          <div className="tb-matchday-results">
            {[...groups].map(([day, matches]) => (
              <div className="tb-matchday-group" key={day}>
                {day && <h3>{day}</h3>}
                {matches.map((fixture) => {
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
                            {fixture.venueName && <span>{fixture.venueName}</span>}
                            {fixture.seasonName && <span>{fixture.seasonName}</span>}
                          </div>
                          <p className="tb-dash-row__title">{matchTitle(fixture)}</p>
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
                          {STATUSES.find(({ value }) => value === fixture.fixtureStatus)?.label ?? fixture.fixtureStatus}
                        </Badge>
                        <Button variant="secondary" onClick={() => setDetails(fixture)}>Match details</Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </Card>

      {details && (
        <Modal open onClose={() => setDetails(null)} title={matchTitle(details)}>
          <dl className="tb-matchday-details">
            <div><dt>Start time</dt><dd>{formatWhen(details.scheduledAt)}</dd></div>
            <div><dt>Venue</dt><dd>{details.venueName ?? "Venue not set"}</dd></div>
            <div><dt>Season</dt><dd>{details.seasonName ?? "Season not set"}</dd></div>
            <div><dt>Status</dt><dd>{STATUSES.find(({ value }) => value === details.fixtureStatus)?.label ?? details.fixtureStatus}</dd></div>
            <div><dt>Score</dt><dd>{details.homeScore || details.awayScore ? `${details.homeScore ?? "—"} – ${details.awayScore ?? "—"}` : "Result not recorded"}</dd></div>
          </dl>
          {details.resultSummary && <p>{details.resultSummary}</p>}
          {canManage && (
            <div className="tb-fixture-modal__actions">
              {permissions.includes("club.manage") && (!details.sport || details.sport === "cricket") &&
                <a className="tb-link" href={`/fixtures/${details.id}/scorecard`}>Open cricket scorecard</a>}
              <Button onClick={() => { setEditing(details); setDetails(null); }}>Update fixture</Button>
            </div>
          )}
        </Modal>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add a fixture">
        <form className="tb-club__form" onSubmit={createFixture}>
          <div className="tb-club__grid">
            <Select
              label="Your team"
              id="fixture-team"
              value={selectedTeamId}
              onChange={(e) => setSelectedTeamId(e.target.value)}
              options={teamOptions}
            />
            <Select
              label="Home or away"
              id="fixture-position"
              value={teamPosition}
              onChange={(e) => setTeamPosition(e.target.value as "home" | "away")}
              options={[{ value: "home", label: "Home" }, { value: "away", label: "Away" }]}
            />
          </div>
          <TextInput
            label={teamPosition === "home" ? "Away team / opponent" : "Home team / opponent"}
            id="fixture-opponent"
            value={opponentName}
            maxLength={200}
            required
            placeholder="e.g. Aim Cricket Club 1st XI"
            onChange={(event) => setOpponentName(event.target.value)}
          />
          <div className="tb-club__grid">
            <Select
              label="Season"
              id="fixture-season"
              value={seasonId}
              onChange={(e) => setSeasonId(e.target.value)}
              options={seasonOptions}
            />
            <Select
              label="Venue"
              id="fixture-venue"
              value={venueId}
              onChange={(e) => setVenueId(e.target.value)}
              options={venueOptions}
            />
          </div>
          <TextInput
            label="Date and time"
            id="fixture-when"
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
          {seasonId && <div className="tb-fixture-modal__actions">
            <Button type="button" variant="secondary" loading={importBusy} onClick={importPlayCricketSeason}>
              {importBusy ? "Importing PlayCricket…" : "Import this season from PlayCricket"}
            </Button>
          </div>}
          {importNotice && <Alert tone="success" title="PlayCricket season imported">{importNotice}</Alert>}
          {createError && <Alert tone="warning" title="Could not add fixture">{createError}</Alert>}
          <div className="tb-fixture-modal__actions">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={createBusy} disabled={!selectedTeamId || !opponentName.trim()}>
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
  const externalMatch = Boolean(fixture.homeTeamId) !== Boolean(fixture.awayTeamId);
  const [opponentName, setOpponentName] = React.useState(fixture.opponentName ?? "");
  const [homeScore, setHomeScore] = React.useState(fixture.homeScore ?? "");
  const [awayScore, setAwayScore] = React.useState(fixture.awayScore ?? "");
  const [summary, setSummary] = React.useState(fixture.resultSummary ?? "");
  const [busy, setBusy] = React.useState(false);
  const [deleteBusy, setDeleteBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await fixtureApi.update(clubId, fixture.id, {
      scheduledAt: when ? new Date(when).toISOString() : null,
      ...(!fixture.scorecardPublished && {
        fixtureStatus: status,
        ...(externalMatch ? { opponentName: opponentName.trim() || null } : {}),
        homeScore: homeScore.trim() || null,
        awayScore: awayScore.trim() || null,
        resultSummary: summary.trim() || null,
      }),
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That fixture could not be updated."));
      return;
    }
    onChanged();
    onClose();
  }

  async function remove() {
    if (!window.confirm(`Delete ${matchTitle(fixture)}? This will remove the fixture and its associated matchday records.`)) return;
    setDeleteBusy(true);
    setError(null);
    const result = await fixtureApi.remove(clubId, fixture.id);
    setDeleteBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That fixture could not be deleted."));
      return;
    }
    onChanged();
    onClose();
  }

  return (
    <Modal open onClose={onClose} title="Update fixture">
      <form className="tb-club__form" onSubmit={save}>
        {fixture.scorecardPublished && <Alert tone="info" title="Official scorecard published">
          Edit the result in the cricket scorecard. The fixture time can still be updated here.
        </Alert>}
        <div className="tb-club__grid">
          <Select
            label="Status"
            id="update-fixture-status"
            disabled={fixture.scorecardPublished}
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
        {externalMatch && (
          <TextInput
            label={fixture.homeTeamId ? "External away team" : "External home team"}
            id="update-fixture-opponent"
            disabled={fixture.scorecardPublished}
            value={opponentName}
            maxLength={200}
            onChange={(event) => setOpponentName(event.target.value)}
          />
        )}
        <div className="tb-club__grid">
          <TextInput
            label="Home score"
            id="update-fixture-home"
            disabled={fixture.scorecardPublished}
            value={homeScore}
            onChange={(e) => setHomeScore(e.target.value)}
            placeholder="e.g. 187/6"
          />
          <TextInput
            label="Away score"
            id="update-fixture-away"
            disabled={fixture.scorecardPublished}
            value={awayScore}
            onChange={(e) => setAwayScore(e.target.value)}
            placeholder="e.g. 152"
          />
        </div>
        <TextInput
          label="Result summary"
          id="update-fixture-summary"
            disabled={fixture.scorecardPublished}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Auto-calculated as Win, Loss or Draw when scores are entered"
          hint="TeamBaze derives Win, Loss or Draw from the scores; use this field for an optional margin or note."
        />
        {error && <Alert tone="warning" title="Could not save">{error}</Alert>}
        <div className="tb-fixture-modal__actions">
          <Button type="button" variant="destructive" loading={deleteBusy} onClick={remove}>
            Delete fixture
          </Button>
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
