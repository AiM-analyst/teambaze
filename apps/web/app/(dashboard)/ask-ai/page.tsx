import { Card } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";
import { AiBanner } from "../../../components/demo/AiBanner";

/* Ask TeamBaze AI demo — explains the future assistant, no live AI. */
const LOGS = [
  { q: "Syncing Apex AC ledger & player logs", a: "Sample: total outstanding £2,850 across 18 roster records; £1,450 overdue, £1,400 upcoming." },
  { q: "Who is unavailable this weekend?", a: "Sample answer slot: availability summary will list squads and reasons here." },
  { q: "Draft a rain-delay notice", a: "Sample answer slot: facility-clash aware draft will appear here for review." },
];

export default function AskAiPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Ask TeamBaze AI" />
      <AiBanner />
      <Card>
        <div className="tb-cardhead"><h2>Sample conversation</h2></div>
        <ul className="tb-list">
          {LOGS.map((l) => (
            <li key={l.q}>
              <p className="tb-list__title">You: {l.q}</p>
              <p className="tb-list__sub">TeamBaze: {l.a}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
