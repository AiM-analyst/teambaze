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
  stripeApi,
  type BillableMember,
  type Invoice,
  type Payment,
  type StripeConnection,
} from "../../lib/club-ops-api";
import "./finance.css";
import {
  CircleDollarSign,
  CreditCard,
  Link2,
  PlusCircle,
  Receipt,
  RefreshCw,
  Send,
  TrendingUp,
  Unlink,
} from "lucide-react";

const REASONS = ["Match fee", "Membership dues", "Training fee", "Sponsorship", "Donation", "Kit", "Other"];
const reasonOptions = [{ value: "", label: "Choose why this payment is due" }, ...REASONS.map((label) => ({ value: label, label }))];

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
  focus,
}: {
  clubId: string;
  permissions: string[];
  currency: string;
  focus?: "match-fees" | "shop";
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

  // Stripe connection
  const [stripe, setStripe] = React.useState<StripeConnection | null>(null);
  const [stripeOpen, setStripeOpen] = React.useState(false);
  const [stripeSecret, setStripeSecret] = React.useState("");
  const [stripePublishable, setStripePublishable] = React.useState("");
  const [stripeWebhook, setStripeWebhook] = React.useState("");
  const [stripeBusy, setStripeBusy] = React.useState(false);
  const [stripeError, setStripeError] = React.useState<string | null>(null);
  const [stripeNotice, setStripeNotice] = React.useState<string | null>(null);
  const [syncDays, setSyncDays] = React.useState("30");

  const refresh = React.useCallback(() => setReloadToken((n) => n + 1), []);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([financeApi.invoices(clubId), financeApi.payments(clubId), stripeApi.get(clubId)])
      .then(([invoiceResult, paymentResult, stripeResult]) => {
        if (controller.signal.aborted) return;
        if (!invoiceResult.ok) {
          setError(message(invoiceResult.error, "Finance records could not be loaded."));
          return;
        }
        setInvoices(invoiceResult.data.invoices);
        setMembers(invoiceResult.data.members);
        if (paymentResult.ok) setPayments(paymentResult.data.payments);
        if (stripeResult.ok) setStripe(stripeResult.data.connection);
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

  async function connectStripe(e: React.FormEvent) {
    e.preventDefault();
    if (stripeBusy) return;
    setStripeBusy(true);
    setStripeError(null);
    setStripeNotice(null);
    const result = await stripeApi.connect(clubId, {
      secretKey: stripeSecret.trim(),
      publishableKey: stripePublishable.trim() || undefined,
      webhookSecret: stripeWebhook.trim() || undefined,
    });
    setStripeBusy(false);
    if (!result.ok) {
      setStripeError(message(result.error, result.message ?? "Stripe could not be connected."));
      return;
    }
    setStripe(result.data.connection);
    setStripeSecret("");
    setStripePublishable("");
    setStripeWebhook("");
    setStripeOpen(false);
    setStripeNotice(`Connected to ${result.data.connection.providerAccountName ?? result.data.connection.providerAccountId}.`);
  }

  async function disconnectStripe() {
    setStripeBusy(true);
    setStripeError(null);
    setStripeNotice(null);
    const result = await stripeApi.disconnect(clubId);
    setStripeBusy(false);
    if (!result.ok) {
      setStripeError(message(result.error, "Stripe could not be disconnected."));
      return;
    }
    setStripe(null);
    setStripeNotice("Stripe disconnected. Existing payments stay in the ledger.");
  }

  async function syncStripe() {
    setStripeBusy(true);
    setStripeError(null);
    setStripeNotice(null);
    const result = await stripeApi.sync(clubId, Number.parseInt(syncDays, 10) || 30);
    setStripeBusy(false);
    if (!result.ok) {
      setStripeError(message(result.error, result.message ?? "Payments could not be synced."));
      return;
    }
    const { imported, skipped, scanned, linkedToInvoice } = result.data;
    setStripeNotice(
      `Scanned ${scanned} Stripe charge${scanned === 1 ? "" : "s"} — imported ${imported}, already recorded ${skipped}` +
        (linkedToInvoice > 0 ? `, matched ${linkedToInvoice} to invoices.` : "."),
    );
    refresh();
  }

  const billedTotal = collected + outstanding;
  const collectedPct = billedTotal > 0 ? Math.round((collected / billedTotal) * 100) : 0;
  const outstandingPct = billedTotal > 0 ? 100 - collectedPct : 0;
  const overdue = invoices.filter((invoice) => invoice.status === "overdue").length;

  return (
    <div className="tb-page">
      <div className="tb-page__head">
        <div>
          <div className="tb-row" style={{ gap: "var(--d-space-sm)" }}>
            <h1>{focus === "match-fees" ? "Match fees" : focus === "shop" ? "Shop / payment tools" : "Payments & Club Finance"}</h1>
          </div>
          <p>
            {focus === "match-fees"
              ? "Raise and track match-fee requests using the club finance ledger."
              : focus === "shop"
                ? "Use Stripe and manual payment tools for club transactions. Shop inventory is not connected yet."
                : <>Manage club income, track athlete contributions, and audit treasury operations for {clubId ? "this club" : "the club"}.</>}
          </p>
        </div>
        <div className="tb-dash-toolbar">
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
            <h2>Stripe payments</h2>
            <p className="tb-dash-caption">
              Fetch payments taken through Stripe into this ledger
            </p>
          </div>
          <Badge tone={stripe ? (stripe.status === "connected" ? "mint" : "warning") : "slate"}>
            {stripe ? (stripe.status === "connected" ? "Connected" : stripe.status) : "Not connected"}
          </Badge>
        </div>

        {stripeNotice && <Alert tone="success" title="Stripe">{stripeNotice}</Alert>}
        {stripeError && <Alert tone="danger" title="Stripe">{stripeError}</Alert>}

        {stripe ? (
          <>
            <div className="tb-stack" style={{ gap: "var(--d-space-sm)" }}>
              <p className="tb-auth__help">
                Account: <strong>{stripe.providerAccountName ?? stripe.providerAccountId ?? "—"}</strong>
                {stripe.providerAccountId ? ` · ${stripe.providerAccountId}` : ""}
                {" · "}
                <span>{stripe.livemode ? "live mode" : "test mode"}</span>
              </p>
              <p className="tb-auth__help">
                Last sync:{" "}
                {stripe.lastSyncedAt ? new Date(stripe.lastSyncedAt).toLocaleString("en-GB") : "never"}
                {!stripe.hasWebhookSecret &&
                  " · Add a webhook signing secret so new payments arrive automatically."}
              </p>
              {stripe.lastSyncError && (
                <Alert tone="warning" title="Last sync failed">{stripe.lastSyncError}</Alert>
              )}
            </div>
            {canManage && (
              <div className="tb-row" style={{ gap: "var(--d-space-sm)", flexWrap: "wrap" }}>
                <Select
                  label="Look back"
                  id="stripe-sync-days"
                  value={syncDays}
                  options={[
                    { value: "7", label: "7 days" },
                    { value: "30", label: "30 days" },
                    { value: "90", label: "90 days" },
                    { value: "365", label: "1 year" },
                  ]}
                  onChange={(e) => setSyncDays(e.target.value)}
                />
                <Button onClick={syncStripe} loading={stripeBusy}>
                  <RefreshCw size={16} aria-hidden="true" />
                  Sync payments
                </Button>
                <Button variant="secondary" onClick={() => setStripeOpen(true)}>
                  <Link2 size={16} aria-hidden="true" />
                  Update key
                </Button>
                <Button variant="secondary" onClick={disconnectStripe}>
                  <Unlink size={16} aria-hidden="true" />
                  Disconnect
                </Button>
              </div>
            )}
            {stripe.publishableKey && (
              <p className="tb-auth__help">
                Publishable key: <code>{stripe.publishableKey}</code>
              </p>
            )}
          </>
        ) : (
          <>
            <EmptyState
              title="No Stripe account connected"
              description="Connect your club's Stripe account and every payment taken through Stripe — memberships, sponsorship, donations — appears here without opening the Stripe dashboard. Manual bank-transfer and cash entry keeps working either way."
              action={
                canManage ? (
                  <Button onClick={() => setStripeOpen(true)}>
                    <CreditCard size={16} aria-hidden="true" />
                    Connect Stripe
                  </Button>
                ) : undefined
              }
            />
          </>
        )}
      </Card>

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
                      <span>{invoice.invoiceNumber}{invoice.reason ? ` · ${invoice.reason}` : ""}</span>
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
                      {payment.reason ? ` · ${payment.reason}` : ""}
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

      <Modal open={stripeOpen} onClose={() => setStripeOpen(false)} title="Connect Stripe">
        <form onSubmit={connectStripe}>
          <p className="tb-auth__help">
            Paste your club&apos;s Stripe secret key. It is verified with Stripe, then encrypted
            before it is stored — it is never shown again and never leaves the server.
          </p>
          {stripeError && <Alert tone="danger" title="Stripe">{stripeError}</Alert>}
          <TextInput
            label="Secret key"
            id="stripe-secret"
            placeholder="sk_live_… or sk_test_…"
            value={stripeSecret}
            onChange={(e) => setStripeSecret(e.target.value)}
            required
            autoComplete="off"
          />
          <TextInput
            label="Publishable key (optional)"
            id="stripe-publishable"
            placeholder="pk_live_… or pk_test_…"
            value={stripePublishable}
            onChange={(e) => setStripePublishable(e.target.value)}
            autoComplete="off"
          />
          <TextInput
            label="Webhook signing secret (optional)"
            id="stripe-webhook"
            placeholder="whsec_…"
            value={stripeWebhook}
            onChange={(e) => setStripeWebhook(e.target.value)}
            autoComplete="off"
            hint="Add this to receive new payments automatically instead of syncing."
          />
          <div className="tb-member-form__actions">
            <Button type="button" variant="secondary" onClick={() => setStripeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={stripeBusy} disabled={stripeSecret.trim().length < 10}>
              Connect
            </Button>
          </div>
        </form>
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
  const [reason, setReason] = React.useState("");
  const [billedUserId, setBilledUserId] = React.useState("");
  const [dueAt, setDueAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await financeApi.createInvoice(clubId, {
      reason,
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
      <Select id="invoice-reason" label="Payment reason" value={reason} onChange={(event) => setReason(event.target.value)} options={reasonOptions} />
      {error && <Alert tone="warning" title="Could not raise invoice">{error}</Alert>}
      <div className="tb-finance-modal__actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={toMinor(amount) <= 0 || !reason}>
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
  const [reason, setReason] = React.useState("");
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
      reason: reason || null,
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
      {openInvoices.find((invoice) => invoice.id === invoiceId)?.reason ? (
        <p>Payment reason: {openInvoices.find((invoice) => invoice.id === invoiceId)?.reason}</p>
      ) : (
        <Select id="payment-reason" label="Payment reason" value={reason} onChange={(event) => setReason(event.target.value)} options={reasonOptions} />
      )}
      {error && <Alert tone="warning" title="Could not record payment">{error}</Alert>}
      <div className="tb-finance-modal__actions">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy} disabled={toMinor(amount) <= 0 || !(reason || openInvoices.find((invoice) => invoice.id === invoiceId)?.reason)}>
          Record payment
        </Button>
      </div>
    </form>
  );
}
