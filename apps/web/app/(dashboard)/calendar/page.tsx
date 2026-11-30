import { Alert, Badge, Card } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Calendar & training demo — clash banner from Figma frame (1:2965). */
export default function CalendarPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Calendar & Training" />
      <Alert tone="danger" title="Facility clash (sample)">
        Pitch 1 double-booked Thu Oct 23 between U19 Academy and Senior Men tactics.
      </Alert>
      <Card>
        <div className="tb-cardhead">
          <h2>Senior Men — Nets Training</h2>
          <Badge tone="mint">Active Event</Badge>
        </div>
        <dl className="tb-kv">
          <dt>Event type</dt><dd>Training Drills</dd>
          <dt>Target squad</dt><dd>Senior Men</dd>
          <dt>Date</dt><dd>Oct 27, 2025</dd>
          <dt>Time window</dt><dd>18:00 – 19:45</dd>
          <dt>Location</dt><dd>Zilker Field B (Available)</dd>
        </dl>
      </Card>
      <Card>
        <div className="tb-cardhead">
          <h2>Senior Women — Fitness & Tactical Drills</h2>
          <Badge tone="slate">Scheduled</Badge>
        </div>
        <p className="tb-list__sub">Sample upcoming session. Editing is not wired in the demo.</p>
      </Card>
    </div>
  );
}
