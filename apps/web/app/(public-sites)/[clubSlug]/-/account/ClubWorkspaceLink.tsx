"use client";

import { useState, type ReactNode } from "react";

export function ClubWorkspaceLink({ clubId, destination, children, icon }: {
  clubId: string;
  destination: "/overview" | "/website" | "/coach" | "/player";
  icon?: ReactNode;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function openWorkspace() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await fetch("/api/clubs/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clubId }),
      });
      if (!response.ok) throw new Error("Club switch failed");
      window.location.assign(destination);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="tb-public__account-card" type="button" onClick={() => void openWorkspace()} disabled={busy}>
        <span className="tb-public__account-card-icon">{icon}</span><span className="tb-public__account-card-copy">{children}</span><span className="tb-public__account-card-arrow">{busy ? "…" : "↗"}</span>
      </button>
      {error && <p role="alert">Could not open this club’s workspace. Try again.</p>}
    </div>
  );
}
