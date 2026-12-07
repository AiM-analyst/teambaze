"use client";

import * as React from "react";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  Select,
  TextInput,
} from "@teambaze/ui";
import {
  financeApi,
  type BillableMember,
  type Invoice,
  type Payment,
} from "../../lib/club-ops-api";
import "./finance.css";
import {
  CircleDollarSign,
  Medal,
  PlusCircle,
  Receipt,
  Send,
  TrendingUp,
} from "lucide-react";

const METHODS = [
  { value: "manual_bank_transfer", label: "Bank transfer" },
  { value: "manual_cash", label: "Cash" },
  { value: "manual_other", label: "Other (manual)" },
];

function message(error: string, fallback: string): string {
  const known: Record<string, string> = {
    forbidden: "Your role does not allow that change.",
    unauthenticated: "Your session expired. Sign in again.",
    not_found: "That record no longer exists in this club.",
    not_a_club_member: "That person does not hold a membership in this club.",
    invalid_amount: "Enter an amount greater than zero.",
    invalid_method: "That payment method is not supported for manual entry.",
    invoice_not_found: "No such invoice in this club.",
    overpayment: "That payment is more than the invoice's outstanding balance.",
    network_error: "Could not reach the server. Check your connection and try again.",
  };
  return known[error] ?? fallback;
}

/** Money is stored in minor units; the form takes pounds and converts once. */
function toMinor(value: string): number {
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(parsed * 100);
}

function formatMoney(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(minor / 100);
}

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function FinanceWorkspace({
  clubId,
  permissions,
  currency,
}: {
  clubId: string;
  permissions: string[];
  currency: string;
}) {
  const canManage = permissions.includes("finance.manage");
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [payments, setPayments] = React.useState<Payment[]>([]);
  const [members, setMembers] = React.useState<BillableMember[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [reloadToken, setReloadToken] = React.useState(0);

  const [invoiceOpen, setInvoiceOpen] = React.useState(false);
  const [paymentOpen, setPaymentOpen] = React.useState(false);

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([financeApi.invoices(clubId), financeApi.payments(clubId)])
      .then(([invoiceResult, paymentResult]) => {
        if (controller.signal.aborted) return;
        if (!invoiceResult.ok) {
          setError(message(invoiceResult.error, "Finance records could not be loaded."));
          return;
        }
        setInvoices(invoiceResult.data.invoices);
        setMembers(invoiceResult.data.members);
        if (paymentResult.ok) setPayments(paymentResult.data.payments);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  const collected = payments
    .filter((payment) => payment.status === "confirmed" || payment.status === "manually_verified")
    .reduce((sum, payment) => sum + payment.amount, 0);
  const outstanding = invoices
    .filter((invoice) => ["issued", "overdue", "partially_paid"].includes(invoice.status))
    .reduce((sum, invoice) => sum + Math.max(0, invoice.amountDue - invoice.amountPaid), 0);

  const billedTotal = collected + outstanding;
  const collectedPct = billedTotal > 0 ? Math.round((collected / billedTotal) * 100) : 0;
  const outstandingPct = billedTotal > 0 ? 100 - collectedPct : 0;
  const overdue = invoices.filter((invoice) => invoice.status === "overdue").length;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>Payments &amp; Club Finance</h1>
            <Badge tone="mint">Audit Trail</Badge>
          </div>
          <p>
            Manage club income, track athlete contributions, and audit treasury operations for{" "}
            {clubId ? "this club" : "the club"}.
          </p>
        </div>
        <div className="tb-dash-toolbar">
          <span className="tb-dash-select" aria-label="Season">
            <Medal size={20} aria-hidden="true" />
            Current season
          </span>
          {canManage && (
            <>
              <Button variant="secondary" onClick={() => setPaymentOpen(true)}>
                <PlusCircle size={18} aria-hidden="true" />
                Record Transaction
              </Button>
              <Button onClick={() => setInvoiceOpen(true)}>
                <Send size={20} aria-hidden="true" />
                Payment Request
              </Button>
            </>
          )}
        </div>
      </div>

      {error && <Alert tone="warning" title="Finance">{error}</Alert>}

      <section className="tb-kpis" aria-label="Finance totals">
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Total Income</span>
              <div className="tb-stat__value">{formatMoney(collected, currency)}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <TrendingUp size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">Verified manual payments received</p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Outstanding</span>
              <div className="tb-stat__value">{formatMoney(outstanding, currency)}</div>
            </div>
            <span
              className="tb-dash-kpiicon"
              aria-hidden="true"
              style={{
                background: outstanding > 0 ? "var(--d-error-container)" : "var(--d-surface-low)",
                color: outstanding > 0 ? "var(--d-error)" : "inherit",
              }}
            >
              <CircleDollarSign size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">
            {overdue > 0 ? `${overdue} overdue invoice${overdue === 1 ? "" : "s"}` : "Nothing overdue"}
          </p>
        </div>
        <div className="tb-stat">
          <div className="tb-row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span className="tb-stat__label">Invoices</span>
              <div className="tb-stat__value">{invoices.length}</div>
            </div>
            <span className="tb-dash-kpiicon" aria-hidden="true">
              <Receipt size={20} />
            </span>
          </div>
          <p className="tb-stat__sub">{payments.length} payments recorded</p>
        </div>
      </section>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Collections</h2>
            <p className="tb-dash-caption">Billed vs collected across this club</p>
          </div>
          <Badge tone="slate">{formatMoney(billedTotal, currency)} billed</Badge>
        </div>
        <div className="tb-stack" style={{ gap: "var(--d-space-sm)" }}>
          <div className="tb-dash-meter" role="img" aria-label={`${collectedPct}% collected`}>
            <div className="tb-dash-meter__fill" style={{ width: `${collectedPct}%` }} />
            <div className="tb-dash-meter__rest" style={{ width: `${outstandingPct}%` }} />
          </div>
          <div className="tb-row" style={{ justifyContent: "space-between" }}>
            <span className="tb-stat__sub" style={{ color: "var(--d-secondary)", fontWeight: 700 }}>
              Collected: {formatMoney(collected, currency)} ({collectedPct}%)
            </span>
            <span className="tb-stat__sub" style={{ color: "var(--d-error)", fontWeight: 700 }}>
              Outstanding: {formatMoney(outstanding, currency)} ({outstandingPct}%)
            </span>
          </div>
        </div>
      </Card>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Invoices</h2>
            <p className="tb-dash-caption">Every invoice raised in this club</p>
          </div>
          <Badge tone="slate">{invoices.length} total</Badge>
        </div>
        {loading ? (
          <p className="tb-auth__help">Loading invoices…</p>
        ) : invoices.length === 0 ? (
          <EmptyState
            title="No invoices yet"
            description="Raise an invoice for a member to start tracking what the club is owed."
          />
        ) : (
          <ul className="tb-list">
            {invoices.map((invoice) => (
              <li key={invoice.id} className="tb-dash-row">
                <div className="tb-dash-row__main">
                  <div className="tb-dash-row__body">
                    <div className="tb-dash-row__meta">
                      <span>{invoice.invoiceNumber}</span>
                      <span>•</span>
                      <span>{invoice.billedName ?? "Unassigned"}</span>
                    </div>
                    <p className="tb-dash-row__title">
                      {formatMoney(invoice.amountDue, invoice.currency)}
                    </p>
                    <p className="tb-dash-row__sub">
                      Paid {formatMoney(invoice.amountPaid, invoice.currency)}
                      {invoice.dueAt ? ` · due ${formatDate(invoice.dueAt)}` : ""}
                    </p>
                  </div>
                </div>
                <div className="tb-dash-row__side">
                  <Badge
                    tone={
                      invoice.status === "paid"
                        ? "mint"
                        : invoice.status === "overdue"
                          ? "danger"
                          : "slate"
                    }
                  >
                    {invoice.status.replace(/_/g, " ")}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <div className="tb-cardhead">
          <div>
            <h2>Recent Payments</h2>
            <p className="tb-dash-caption">Manual payments recorded against invoices</p>
          </div>
          <Badge tone="slate">{payments.length} shown</Badge>
        </div>
        {payments.length === 0 ? (
          <EmptyState
            title="No payments recorded"
            description="Record a bank transfer or cash payment to keep the club's books straight."
          />
        ) : (
          <ul className="tb-list">
            {payments.map((payment) => (
              <li key={payment.id} className="tb-dash-row">
                <div className="tb-dash-row__main">
                  <div className="tb-dash-row__body">
                    <div className="tb-dash-row__meta">
                      <span>{payment.method.replace(/_/g, " ")}</span>
                      <span>•</span>
                      <span>{formatDate(payment.receivedAt ?? payment.createdAt)}</span>
                    </div>
                    <p className="tb-dash-row__title">
                      {formatMoney(payment.amount, payment.currency)}
                    </p>
                    <p className="tb-dash-row__sub">
                      {payment.payerName ?? "Unassigned"}
                      {payment.providerReference ? ` · ${payment.providerReference}` : ""}
                    </p>
                  </div>
                </div>
                <div className="tb-dash-row__side">
                  <Badge tone={payment.status === "manually_verified" ? "mint" : "slate"}>
                    {payment.status.replace(/_/g, " ")}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={invoiceOpen} onClose={() => setInvoiceOpen(false)} title="Raise an invoice">
        <InvoiceForm
          clubId={clubId}
          members={members}
          currency={currency}
          onDone={() => {
            setInvoiceOpen(false);
            refresh();
          }}
          onCancel={() => setInvoiceOpen(false)}
        />
      </Modal>

      <Modal open={paymentOpen} onClose={() => setPaymentOpen(false)} title="Record a payment">
        <PaymentForm
          clubId={clubId}
          invoices={invoices}
          currency={currency}
          onDone={() => {
            setPaymentOpen(false);
            refresh();
          }}
          onCancel={() => setPaymentOpen(false)}
        />
      </Modal>
    </div>
  );
}

function InvoiceForm({
  clubId,
  members,
  currency,
  onDone,
  onCancel,
}: {
  clubId: string;
  members: BillableMember[];
  currency: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = React.useState("");
  const [billedUserId, setBilledUserId] = React.useState("");
  const [dueAt, setDueAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await financeApi.createInvoice(clubId, {
      amountDue: toMinor(amount),
      billedUserId: billedUserId || null,
      dueAt: dueAt ? new Date(dueAt).toISOString() : null,
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That invoice could not be created."));
      return;
    }
    onDone();
  }

  return (
    <form className="tb-club__form" onSubmit={submit}>
      <div className="tb-club__grid">
        <TextInput
          label={`Amount (${currency})`}
          id="invoice-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g. 45.00"
          required
        />
        <TextInput
          label="Due date"
          id="invoice-due"
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
        />
      </div>
      <Select
        label="Bill to"
        id="invoice-member"
        value={billedUserId}
        onChange={(e) => setBilledUserId(e.target.value)}
        options={[
          { value: "", label: "Unassigned" },
          ...members.map((member) => ({
            value: member.userId,
            label: `${member.name} (${member.email})`,
          })),
        ]}
      />
      {error && <Alert tone="warning" title="Could not raise invoice">{error}</Alert>}
      <div className="tb-finance-modal__actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={toMinor(amount) <= 0}>
          Raise invoice
        </Button>
      </div>
    </form>
  );
}

function PaymentForm({
  clubId,
  invoices,
  currency,
  onDone,
  onCancel,
}: {
  clubId: string;
  invoices: Invoice[];
  currency: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState("manual_bank_transfer");
  const [invoiceId, setInvoiceId] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const openInvoices = invoices.filter((invoice) =>
    ["issued", "overdue", "partially_paid"].includes(invoice.status),
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await financeApi.recordPayment(clubId, {
      amount: toMinor(amount),
      method,
      invoiceId: invoiceId || null,
      providerReference: reference.trim() || null,
    });
    setBusy(false);
    if (!result.ok) {
      setError(message(result.error, "That payment could not be recorded."));
      return;
    }
    onDone();
  }

  return (
    <form className="tb-club__form" onSubmit={submit}>
      <div className="tb-club__grid">
        <TextInput
          label={`Amount received (${currency})`}
          id="payment-amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="e.g. 45.00"
          required
        />
        <Select
          label="Method"
          id="payment-method"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          options={METHODS}
        />
      </div>
      <Select
        label="Apply to invoice"
        id="payment-invoice"
        value={invoiceId}
        onChange={(e) => setInvoiceId(e.target.value)}
        options={[
          { value: "", label: "No invoice (general payment)" },
          ...openInvoices.map((invoice) => ({
            value: invoice.id,
            label: `${invoice.invoiceNumber} · ${formatMoney(
              invoice.amountDue - invoice.amountPaid,
              invoice.currency,
            )} outstanding`,
          })),
        ]}
      />
      <TextInput
        label="Reference"
        id="payment-reference"
        value={reference}
        onChange={(e) => setReference(e.target.value)}
        placeholder="e.g. bank ref or receipt number"
      />
      {error && <Alert tone="warning" title="Could not record payment">{error}</Alert>}
      <div className="tb-finance-modal__actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={toMinor(amount) <= 0}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
