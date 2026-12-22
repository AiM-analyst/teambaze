"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@teambaze/ui";
import type {
  CricketBatter, CricketBowler, CricketInnings, CricketScorecard, CricketSide,
} from "@teambaze/database";
import { apiFetch } from "../../lib/member-api";
import "./cricket-match.css";

const sides = ["home", "away"] as const;
const emptyInnings = (side: CricketSide): CricketInnings => ({
  side, runs: null, wickets: null, overs: "", extras: null, batting: [], bowling: [], falls: [],
});
const blankBatter: CricketBatter = { name: "", dismissal: "", runs: null, balls: null, fours: null, sixes: null };
const blankBowler: CricketBowler = { name: "", overs: "", maidens: null, runs: null, wickets: null };

function NumberField({ label, value, max = 9999, onChange }: {
  label: string; value: number | null; max?: number; onChange: (number: number | null) => void;
}) {
  return <label>{label}<input type="number" min={0} max={max} step={1} value={value ?? ""}
    onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))} /></label>;
}

function automaticResult(card: CricketScorecard, names: Record<CricketSide, string>) {
  if (card.decision !== "automatic" || card.innings.length !== 2) return null;
  const totals = card.innings.map((innings) => innings.runs ?? (
    innings.batting.length && innings.batting.every((row) => row.runs !== null) && innings.extras !== null
      ? innings.batting.reduce((sum, row) => sum + (row.runs ?? 0), innings.extras ?? 0) : null
  ));
  if (totals.some((total) => total === null) || card.innings[0].side === card.innings[1].side) return null;
  const [first, second] = totals as [number, number];
  if (first === second) return "Match tied";
  const winningSide = first > second ? card.innings[0].side : card.innings[1].side;
  const margin = first > second ? first - second : second - first;
  return `${names[winningSide]} won by ${margin} ${margin === 1 ? "run" : "runs"}`;
}

const errors: Record<string, string> = {
  incomplete_scorecard: "Record both innings totals for an automatic result, or choose an official outcome.",
  provider_unconfigured: "Play-Cricket access has not been configured for this club.",
  provider_unreachable: "Play-Cricket could not be reached. Try again later.",
  provider_match_unavailable: "The match is unavailable to this Play-Cricket connection.",
  provider_scorecard_unavailable: "Play-Cricket has no scorecard for this match yet.",
  provider_club_mismatch: "The linked Play-Cricket club is on a different side of this fixture.",
  provider_date_mismatch: "The Play-Cricket match date differs from this fixture.",
  duplicate_provider_match: "That Play-Cricket match is already attached to another fixture in this club.",
};

export function CricketScorecardEditor({ clubId, fixtureId, initial, published, names, canImport, selections, importedMatchId }: {
  clubId: string; fixtureId: string; initial: CricketScorecard; published: boolean;
  names: Record<CricketSide, string>; canImport: boolean;
  selections: Record<CricketSide, string[]>; importedMatchId: string | null;
}) {
  const router = useRouter();
  const [card, setCard] = useState(initial);
  const rosterText = (side: CricketSide) => initial.players[side].length
    ? initial.players[side].map((player) => player.name).join("\n")
    : selections[side].join("\n");
  const [rosters, setRosters] = useState({ home: rosterText("home"), away: rosterText("away") });
  const [dirty, setDirty] = useState(false);
  const [live, setLive] = useState(published);
  const [busy, setBusy] = useState(false);
  const [matchId, setMatchId] = useState(importedMatchId ?? "");
  const [confirmImport, setConfirmImport] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const resultLabel = automaticResult(card, names);

  function update(patch: Partial<CricketScorecard>) {
    setCard((current) => ({ ...current, ...patch }));
    setDirty(true);
  }

  function inningsChange(index: number, patch: Partial<CricketInnings>) {
    update({ innings: card.innings.map((entry, position) => position === index ? { ...entry, ...patch } : entry) });
  }

  async function request(action: "save" | "publish" | "import") {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const players = Object.fromEntries(sides.map((side) => [
      side, rosters[side].split("\n").map((name) => name.trim()).filter(Boolean)
        .map((name) => card.players[side].find((entry) => entry.name === name) ?? { name }),
    ]));
    const response = await apiFetch<{ record: { draft: CricketScorecard; published: CricketScorecard | null }; sides?: string }>(
      `/api/clubs/${clubId}/fixtures/${fixtureId}/scorecard`,
      { method: "PATCH", body: JSON.stringify({ action, matchId, scorecard: { ...card, players } }) },
    );
    setBusy(false);
    if (!response.ok) { setError(errors[response.error] ?? "Could not update the scorecard."); return; }
    const saved = response.data.record.draft;
    setCard(saved);
    setRosters({ home: saved.players.home.map((entry) => entry.name).join("\n"),
      away: saved.players.away.map((entry) => entry.name).join("\n") });
    setDirty(false);
    setLive(Boolean(response.data.record.published));
    setConfirmImport(false);
    if (action === "publish") router.refresh();
    setNotice(action === "publish" ? "Scorecard and result published." : action === "import"
      ? `Imported draft · ${response.data.sides}` : "Scorecard draft saved.");
  }

  return (
    <div className="tb-match-centre tb-score-editor">
      {notice && <Alert tone="success" title="Scorecard">{notice}</Alert>}
      {error && <Alert tone="danger" title="Scorecard">{error}</Alert>}
      <form onSubmit={(event) => { event.preventDefault(); void request("save"); }}>
        <fieldset disabled={busy}>
          <legend>Match details</legend>
          <div className="tb-score-editor-grid">
            <label>Competition<input value={card.competition} maxLength={160} onChange={(event) => update({ competition: event.target.value })} /></label>
            <label>Toss<input value={card.toss} maxLength={250} onChange={(event) => update({ toss: event.target.value })} /></label>
            <label>Outcome<select value={card.decision} onChange={(event) => update({ decision: event.target.value as CricketScorecard["decision"] })}>
              <option value="automatic">Calculate from a completed one-innings match</option>
              <option value="home">{names.home} won</option><option value="away">{names.away} won</option>
              <option value="tie">Tied</option><option value="draw">Drawn</option><option value="no_result">No result</option>
            </select></label>
            {card.decision !== "automatic" && <label>{card.decision === "home" || card.decision === "away" ? "Official margin (include ‘by’)" : "Official result note"}
              <input value={card.note} maxLength={300} onChange={(event) => update({ note: event.target.value })} /></label>}
          </div>
          {card.decision === "automatic" && (
            <p className="tb-score-result-preview" role="status">
              {resultLabel ? <>Automatic result: <strong>{resultLabel}</strong></> : "Automatic result will appear after both innings have valid totals."}
            </p>
          )}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Players who took part</legend>
          <div className="tb-score-editor-grid">{sides.map((side) => (
            <div key={side} className="tb-score-editor-roster">
              <label>{names[side]} · one name per line<textarea rows={5} value={rosters[side]} onChange={(event) => {
                setRosters({ ...rosters, [side]: event.target.value }); setDirty(true);
              }} /></label>
              {selections[side].length > 0 && (
                <Button type="button" variant="secondary" onClick={() => {
                  const names = new Set([...rosters[side].split("\n").map((name) => name.trim()).filter(Boolean), ...selections[side]]);
                  setRosters({ ...rosters, [side]: Array.from(names).join("\n") });
                  setDirty(true);
                }}>Copy selected lineup</Button>
              )}
            </div>
          ))}</div>
        </fieldset>
        {card.innings.map((innings, index) => (
          <fieldset disabled={busy} key={index}>
            <legend>Innings {index + 1} · {names[innings.side]}</legend>
            <div className="tb-score-editor-grid">
              <label>Batting side<select value={innings.side} onChange={(event) => inningsChange(index, { side: event.target.value as CricketSide })}>
                {sides.map((side) => <option key={side} value={side}>{names[side]}</option>)}
              </select></label>
              <NumberField label="Total runs (blank to calculate)" value={innings.runs} onChange={(runs) => inningsChange(index, { runs })} />
              <NumberField label="Wickets" max={10} value={innings.wickets} onChange={(wickets) => inningsChange(index, { wickets })} />
              <label>Overs<input inputMode="decimal" pattern="[0-9]{1,3}(\\.[0-5])?" value={innings.overs} placeholder="39.5" onChange={(event) => inningsChange(index, { overs: event.target.value })} /></label>
              <NumberField label="Extras" value={innings.extras} onChange={(extras) => inningsChange(index, { extras })} />
            </div>
            <label>Fall of wickets · one per line<textarea rows={2} value={innings.falls.join("\n")}
              onChange={(event) => inningsChange(index, { falls: event.target.value.split("\n") })} /></label>
            <h3>Batting</h3>
            {innings.batting.map((row, rowIndex) => {
              const edit = (patch: Partial<CricketBatter>) => inningsChange(index, { batting: innings.batting.map((entry, i) => i === rowIndex ? { ...entry, ...patch } : entry) });
              return <div key={rowIndex} className="tb-score-editor-line">
                <label>Batter<input required value={row.name} onChange={(event) => edit({ name: event.target.value })} /></label>
                <label>Dismissal<input value={row.dismissal} onChange={(event) => edit({ dismissal: event.target.value })} /></label>
                <NumberField label="Runs" value={row.runs} onChange={(runs) => edit({ runs })} />
                <NumberField label="Balls" value={row.balls} onChange={(balls) => edit({ balls })} />
                <NumberField label="4s" value={row.fours} onChange={(fours) => edit({ fours })} />
                <NumberField label="6s" value={row.sixes} onChange={(sixes) => edit({ sixes })} />
                <Button type="button" variant="secondary" onClick={() => inningsChange(index, { batting: innings.batting.filter((_, i) => i !== rowIndex) })}>Remove batter</Button>
              </div>;
            })}
            <Button type="button" variant="secondary" disabled={innings.batting.length >= 22} onClick={() => inningsChange(index, { batting: [...innings.batting, blankBatter] })}>Add batter</Button>
            <h3>Bowling</h3>
            {innings.bowling.map((row, rowIndex) => {
              const edit = (patch: Partial<CricketBowler>) => inningsChange(index, { bowling: innings.bowling.map((entry, i) => i === rowIndex ? { ...entry, ...patch } : entry) });
              return <div key={rowIndex} className="tb-score-editor-line">
                <label>Bowler<input required value={row.name} onChange={(event) => edit({ name: event.target.value })} /></label>
                <label>Overs<input inputMode="decimal" pattern="[0-9]{1,3}(\\.[0-5])?" value={row.overs} onChange={(event) => edit({ overs: event.target.value })} /></label>
                <NumberField label="Maidens" value={row.maidens} onChange={(maidens) => edit({ maidens })} />
                <NumberField label="Runs" value={row.runs} onChange={(runs) => edit({ runs })} />
                <NumberField label="Wickets" value={row.wickets} max={10} onChange={(wickets) => edit({ wickets })} />
                <Button type="button" variant="secondary" onClick={() => inningsChange(index, { bowling: innings.bowling.filter((_, i) => i !== rowIndex) })}>Remove bowler</Button>
              </div>;
            })}
            <div className="tb-score-editor-actions">
              <Button type="button" variant="secondary" disabled={innings.bowling.length >= 22} onClick={() => inningsChange(index, { bowling: [...innings.bowling, blankBowler] })}>Add bowler</Button>
              <Button type="button" variant="secondary" onClick={() => update({ innings: card.innings.filter((_, i) => index !== i) })}>Remove innings</Button>
            </div>
          </fieldset>
        ))}
        <p className="tb-dash-caption">Publishing releases the result and recorded player names to the club website if results are enabled.</p>
        <div className="tb-score-editor-actions">
          <Button type="button" variant="secondary" disabled={busy || card.innings.length >= 4} onClick={() => update({ innings: [...card.innings, emptyInnings(card.innings.at(-1)?.side === "home" ? "away" : "home")] })}>Add innings</Button>
          <Button type="submit" variant="secondary" disabled={busy || !dirty}>Save draft</Button>
          <Button type="button" disabled={busy || dirty || (!card.innings.length && card.decision === "automatic")} onClick={() => void request("publish")}>{live ? "Publish updates" : "Publish result"}</Button>
        </div>
      </form>
      {!canImport && <p className="tb-dash-caption">Connect club-authorised Play-Cricket access to import an official scorecard.</p>}
      {canImport && (
        <fieldset disabled={busy || dirty}>
          <legend>Import from Play-Cricket</legend>
          <label>Play-Cricket match ID<input inputMode="numeric" maxLength={15} value={matchId} onChange={(event) => { setMatchId(event.target.value.trim()); setConfirmImport(false); }} /></label>
          <label className="tb-score-import-check"><input type="checkbox" checked={confirmImport} onChange={(event) => setConfirmImport(event.target.checked)} /> Replace this match’s draft and review it before publishing</label>
          <Button type="button" variant="secondary" disabled={!confirmImport || !/^\d{1,15}$/.test(matchId)} onClick={() => void request("import")}>Import scorecard</Button>
        </fieldset>
      )}
    </div>
  );
}
