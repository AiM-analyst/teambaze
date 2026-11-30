import { Alert } from "@teambaze/ui";
// Styles loaded globally via app/layout.tsx (Next.js allows global CSS only there).

/* Shown on every demo page: marks figures as illustrative, not live. */
export function DemoBanner({ area }: { area: string }) {
  return (
    <div className="tb-demo-banner">
      <Alert tone="warning" title="Demonstration workspace">
        <p>
          {area}: sample figures for the stakeholder demo only. Nothing here reads
          or writes live club data — no backend is connected yet.
        </p>
      </Alert>
    </div>
  );
}
