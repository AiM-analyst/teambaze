import { Badge, Card, Table } from "@teambaze/ui";
import { ClubFlow } from "../ClubShell";

type Check = { area: string; status: string; note: string };

const CHECKS: Array<Check> = [
  { area: "Club identity", status: "Ready", note: "Apex Athletic Club · APEX · Austin, Texas" },
  { area: "Disciplines", status: "Ready", note: "Football, Basketball, Athletics · 11 squads" },
  { area: "Staff & access", status: "2 pending", note: "3 invited · safeguarding officer assigned" },
  { area: "Payments", status: "Later", note: "Connect payouts after launch (demo copy)" },
];

/* Step 4 — Operations Review. Static summary + readiness table, demo launch. */
export default function ReviewPage() {
  return (
    <ClubFlow
      step="review"
      stepLabel="Step 5 of 5 · Review & launch"
      done={3}
      title="Review & launch"
      lede="Confirm the setup summary, then open the demo workspace. Nothing launches — the button routes to the Club Admin demo."
      backHref="/welcome/club/staff"
      backLabel="Back to staff & access"
      nextHref="/overview"
      nextLabel="Launch demo workspace"
    >
      <Card>
        <div className="tb-cardhead">
          <h2>Setup summary</h2>
          <Badge tone="mint">Illustrative</Badge>
        </div>
        <dl className="tb-kv">
          <div>
            <dt>Organisation type</dt>
            <dd>Multi-Sport Club</dd>
          </div>
          <div>
            <dt>Club</dt>
            <dd>Apex Athletic Club (APEX)</dd>
          </div>
          <div>
            <dt>Home</dt>
            <dd>Austin, Texas</dd>
          </div>
          <div>
            <dt>Director</dt>
            <dd>ahmed.director@apexacademy.org</dd>
          </div>
        </dl>
      </Card>
      <Card>
        <div className="tb-cardhead">
          <h2>Operations readiness</h2>
          <Badge tone="periwinkle">Demo checklist</Badge>
        </div>
        <Table<Check>
          caption="Operations readiness checklist"
          rows={CHECKS}
          getRowId={(r) => r.area}
          columns={[
            { key: "area", header: "Area", render: (r) => r.area },
            { key: "status", header: "Status", render: (r) => r.status },
            { key: "note", header: "Detail", render: (r) => r.note },
          ]}
        />
      </Card>
      <Card className="tb-onb__why">
        <span className="tb-gate__icon" aria-hidden="true">
          →
        </span>
        <div>
          <h2>What happens on launch (demo copy)</h2>
          <p>
            Launch opens the Club Admin demo workspace with sample figures —
            no club is created, no data persists, and no backend is connected.
          </p>
        </div>
      </Card>
    </ClubFlow>
  );
}
