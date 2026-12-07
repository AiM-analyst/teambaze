"use client";

import { Alert, Button } from "@teambaze/ui";

/* Server-render failure boundary: honest error, no cached demo figures. */
export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="tb-page">
      <Alert tone="danger" title="Club Admin is unavailable">
        Something went wrong while loading your club. Your session is unchanged.
      </Alert>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
