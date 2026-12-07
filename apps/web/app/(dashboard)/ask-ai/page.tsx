import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getWorkspace } from "../../../lib/club-workspace";
import { ArrowUp, Sparkles, Terminal } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function AskAiPage() {
  const workspace = await getWorkspace();
  const clubName = workspace?.club?.name ?? "your club";

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Ask TeamBaze AI</h1>
            <Badge tone="slate">Copilot Beta</Badge>
          </div>
          <p>Natural language club operations copilot &amp; instant automation.</p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Club context">
            <Sparkles size={20} aria-hidden="true" />
            {clubName}
          </span>
        </div>
      </div>

      <section className="tb-dash-copilot" aria-label="Ask TeamBaze">
        <div className="tb-dash-copilot__glow" aria-hidden="true" />
        <div className="tb-dash-copilot__inner">
          <div className="tb-dash-copilot__head">
            <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
              <span className="tb-dash-copilot__badge" aria-hidden="true">
                <Sparkles size={20} />
              </span>
              <div>
                <div className="tb-row" style={{ gap: "var(--d-space-xs)" }}>
                  <p className="tb-dash-copilot__title">Ask TeamBaze</p>
                  <span className="tb-dash-copilot__tag">Copilot Beta</span>
                </div>
                <p className="tb-dash-copilot__sub">
                  Natural language club operations copilot &amp; instant automation
                </p>
              </div>
            </div>
            <span className="tb-dash-copilot__status">
              <span className="tb-dash-copilot__dot" aria-hidden="true" />
              {clubName}: assistant not enabled
            </span>
          </div>

          <div className="tb-dash-copilot__inputrow">
            <Terminal size={20} aria-hidden="true" style={{ marginLeft: "0.5rem" }} />
            <input
              className="tb-dash-copilot__input"
              type="text"
              placeholder="The assistant is not enabled in this release."
              aria-label="Ask TeamBaze"
              disabled
            />
            <button className="tb-dash-copilot__send" type="button" aria-label="Send" disabled>
              <ArrowUp size={20} />
            </button>
          </div>
        </div>
      </section>

      <Alert tone="warning" title="AI assistant is not enabled">
        This release does not include a live AI assistant. No sample answers are shown.
      </Alert>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Conversations</h2>
            <p className="tb-dash-caption">Stored against your active club</p>
          </div>
          <Badge tone="slate">0 saved</Badge>
        </div>
        <EmptyState
          title="No AI conversations"
          description="When the assistant is enabled, conversations will be stored against your active club."
        />
      </Card>
    </div>
  );
}
