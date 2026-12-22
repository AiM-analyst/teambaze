"use client";

import * as React from "react";
import { Alert, Badge, Button, Modal, Textarea } from "@teambaze/ui";
import { importApi, type ImportResponse } from "../../lib/club-ops-api";
import { MEMBER_CSV_TEMPLATE } from "../../lib/member-import";

/**
 * CSV member import.
 *
 * The file is read in the browser and posted as text — no upload endpoint,
 * no temporary file on the server. The result panel reports every row
 * individually, because "12 imported" is useless if 3 of them silently
 * failed.
 */
export function ImportMembersDialog({
  clubId,
  onClose,
  onImported,
}: {
  clubId: string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [csv, setCsv] = React.useState("");
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [inviteUnknown, setInviteUnknown] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ImportResponse | null>(null);

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setError(null);
    setResult(null);
    try {
      setCsv(await file.text());
    } catch {
      setError("That file could not be read. Save it as CSV and try again.");
    }
  }

  function downloadTemplate() {
    const blob = new Blob([MEMBER_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "teambaze-members-template.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    const response = await importApi.run(clubId, csv, inviteUnknown);
    setBusy(false);
    if (!response.ok) {
      setError(response.message ?? "The import could not be run.");
      return;
    }
    setResult(response.data);
    onImported();
  }

  return (
    <Modal open onClose={onClose} title="Import members from CSV">
      <form className="tb-club__form" onSubmit={run}>
        <p className="tb-auth__help">
          Columns: <code>firstName,lastName,email,membershipType,team</code>. Only{" "}
          <code>email</code> is required. Existing accounts get a pending membership; unknown
          emails get an invitation link you can copy.
        </p>
        <div className="tb-import-format">
          <strong>Required columns</strong><code>email</code><code>membershipType</code><code>team</code>
          <span>Use player, coach, team_manager, parent or general. Names are optional.</span>
        </div>

        <div className="tb-member-import__row">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFile}
            aria-label="Choose a CSV file"
          />
          <Button type="button" variant="secondary" onClick={downloadTemplate}>
            Download template
          </Button>
        </div>

        {fileName && <p className="tb-auth__help">Loaded {fileName}</p>}

        <Textarea
          label="Or paste CSV"
          id="import-csv"
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          rows={6}
          hint="Paste your own rows here. The grey example is only a format guide."
          placeholder={MEMBER_CSV_TEMPLATE}
        />

        <label className="tb-member-import__check">
          <input
            type="checkbox"
            checked={inviteUnknown}
            onChange={(e) => setInviteUnknown(e.target.checked)}
          />
          <span>Create invitation links for emails with no account</span>
        </label>

        {error && <Alert tone="warning" title="Import failed">{error}</Alert>}

        {result && (
          <Alert
            tone={result.summary.created + result.summary.invited > 0 ? "success" : "warning"}
            title="Import finished"
          >
            <p>
              {result.summary.created} membership{result.summary.created === 1 ? "" : "s"} created ·{" "}
              {result.summary.invited} invitation{result.summary.invited === 1 ? "" : "s"} created ·{" "}
              {result.summary.skipped} skipped · {result.summary.invalidRows} invalid row
              {result.summary.invalidRows === 1 ? "" : "s"}
            </p>
            <ul className="tb-member-import__results">
              {result.outcomes.map((outcome) => (
                <li key={`${outcome.line}-${outcome.email}`}>
                  <Badge
                    tone={
                      outcome.status === "membership_created"
                        ? "mint"
                        : outcome.status === "invited"
                          ? "periwinkle"
                          : "slate"
                    }
                  >
                    {outcome.status.replace(/_/g, " ")}
                  </Badge>{" "}
                  <span>{outcome.email}</span>
                  {outcome.message ? <small> — {outcome.message}</small> : null}
                  {outcome.inviteToken ? (
                    <small>
                      {" "}
                      — link: {window.location.origin}/welcome/join?invite={outcome.inviteToken}
                    </small>
                  ) : null}
                </li>
              ))}
              {result.rowErrors.map((rowError) => (
                <li key={`err-${rowError.line}`}>
                  <Badge tone="slate">invalid</Badge> <span>Line {rowError.line}</span>
                  <small> — {rowError.message}</small>
                </li>
              ))}
            </ul>
          </Alert>
        )}

        <div className="tb-member-import__actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" loading={busy} disabled={csv.trim().length === 0}>
            Run import
          </Button>
        </div>
      </form>
    </Modal>
  );
}
