import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getWorkspace } from "../../../lib/club-workspace";
import { Sparkles } from "lucide-react";
import { AiCopilot } from "../../../components/ai/AiCopilot";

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
              {clubName}: club-controlled assistant
            </span>
          </div>
        </div>
      </section>

      <AiCopilot clubId={workspace?.club?.id ?? ""} canManage={workspace?.permissions.includes("club.manage") ?? false} />

      <Alert tone="warning" title="AI assistant safety boundary">
        TeamBaze only sends a permission-scoped club summary to OpenAI. It cannot publish, message members, change payments, or edit club data from this screen.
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
