import { Alert, Badge, Card, EmptyState } from "@teambaze/ui";
import { getDb, getPlayerPayments } from "@teambaze/database";
import { Receipt } from "lucide-react";
import { getPlayerPortal } from "../../../../lib/player-portal";
import { formatDate } from "../../../../lib/club-workspace-format";

/**
 * Player Payments — Dues & Payments screen.
 *
 * Real rows only: invoices billed to the caller and payments they made,
 * filtered by clubId + the caller's own user id.
 *
 * HONESTY RULE: paying from this portal has no checkout write path yet —
 * the page says so instead of rendering a button that does nothing.
 */
export const dynamic = "force-dynamic";

function formatMinor(amountMinor: number, currency: string): string {
  const symbol = currency === "GBP" ? "£" : currency === "USD" ? "$" : currency;
  return `${symbol}${(amountMinor / 100).toFixed(2)}`;
}

const STATUS_TONE: Record<string, "mint" | "warning" | "danger" | "slate"> = {
  paid: "mint",
  issued: "slate",
  partially_paid: "warning",
  overdue: "danger",
  refunded: "slate",
  cancelled: "slate",
  draft: "slate",
};

function statusLabel(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function PlayerPaymentsPage() {
  const portal = await getPlayerPortal();
  if (!portal) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Player Portal not available">
          You need an active club membership to view payments.
        </Alert>
      </div>
    );
  }

  const { workspace } = portal;
  const club = workspace.club;
  if (!club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view payments.
        </Alert>
      </div>
    );
  }

  let payments;
  try {
    payments = await getPlayerPayments(getDb(), club.id, workspace.user.id);
  } catch {
    return (
      <div className="tb-page">
        <Alert tone="danger" title="Payments unavailable">
          We couldn&apos;t load your payments. Reload to try again; if it
          keeps happening, contact your club administrator.
        </Alert>
      </div>
    );
  }

  const currency = payments.currency ?? "GBP";
  const outstanding = payments.outstandingMinor;

  return (
    <div className="tb-page">
      <header className="tb-page__head">
        <div>
          <h1>Payments</h1>
          <p>{club.name}</p>
        </div>
        <Receipt size={20} aria-hidden="true" />
      </header>

      {/* ---- Outstanding ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Outstanding balance</h2>
            <p className="tb-dash-caption">Across issued, partially paid and overdue invoices</p>
          </div>
        </div>
        <p style={{ fontSize: "2rem", fontWeight: 700, margin: 0 }}>
          {formatMinor(outstanding, currency)}
        </p>
        {outstanding > 0 && (
          <p className="tb-dash-caption">
            {payments.invoices.filter((i) =>
              ["issued", "partially_paid", "overdue"].includes(i.status),
            ).length}{" "}
            invoice(s) still owed.
          </p>
        )}
      </Card>

      <Alert tone="info" title="Online checkout not available yet">
        Paying an invoice from this portal has no checkout write path yet —
        amounts settle through the club&apos;s existing payment flow, and
        what the system records appears here.
      </Alert>

      {/* ---- Invoices ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Invoices</h2>
            <p className="tb-dash-caption">Billed to you</p>
          </div>
        </div>
        {payments.invoices.length ? (
          <div className="tb-stack">
            {payments.invoices.map((invoice) => {
              const owed = Math.max(invoice.amountDue - invoice.amountPaid, 0);
              return (
                <div
                  key={invoice.invoiceId}
                  className="tb-row"
                  style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}
                >
                  <div>
                    <strong>{invoice.invoiceNumber}</strong>
                    <p className="tb-dash-caption">
                      {invoice.reason ?? invoice.categoryName ?? "Reason not recorded"}
                      {invoice.dueAt
                        ? ` · due ${formatDate(invoice.dueAt, { day: "numeric", month: "short", year: "numeric" })}`
                        : ""}
                      {owed > 0
                        ? ` · ${formatMinor(owed, invoice.currency)} owed`
                        : ""}
                    </p>
                  </div>
                  <Badge tone={STATUS_TONE[invoice.status] ?? "slate"}>
                    {statusLabel(invoice.status)}
                  </Badge>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="No invoices yet"
            description="Invoices raised by the club appear here with their status and amounts."
          />
        )}
      </Card>

      {/* ---- Payment history ---- */}
      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Payment history</h2>
            <p className="tb-dash-caption">Payments you have made</p>
          </div>
        </div>
        {payments.payments.length ? (
          <div className="tb-stack">
            {payments.payments.map((payment) => (
              <div
                key={payment.paymentId}
                className="tb-row"
                style={{ justifyContent: "space-between", gap: "var(--d-space-sm)", flexWrap: "wrap" }}
              >
                <div>
                  <strong>{formatMinor(payment.amountMinor, currency)}</strong>
                  <p className="tb-dash-caption">
                    {payment.reason ? `${payment.reason} · ` : ""}{payment.method}
                    {payment.receivedAt
                      ? ` · received ${formatDate(payment.receivedAt, { day: "numeric", month: "short", year: "numeric" })}`
                      : ""}
                  </p>
                </div>
                <Badge tone={payment.status === "succeeded" ? "mint" : "slate"}>
                  {statusLabel(payment.status)}
                </Badge>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="No payments recorded yet"
            description="Payments you make are recorded here once the club system receives them."
          />
        )}
      </Card>
    </div>
  );
}