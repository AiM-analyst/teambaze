"use client";

import * as React from "react";
import Link from "next/link";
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
  CircleDollarSign,
  CreditCard,
  FileText,
  Plus,
  RefreshCw,
  Send,
  ShoppingBag,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import {
  financeApi,
  stripeApi,
  type BillableMember,
  type Invoice,
  type Payment,
  type StripeConnection,
} from "../../lib/club-ops-api";
import {
  financeSettingsApi,
  type FinanceAssignment,
  type FinanceProduct,
  type FinanceProductCategory,
  type FinanceSettings,
} from "../../lib/finance-settings-api";
import { FinanceWorkspace } from "./FinanceWorkspace";
import "./finance.css";

export type FinanceView =
  | "dashboard"
  | "products"
  | "assignments"
  | "transactions"
  | "problems"
  | "payouts"
  | "providers"
  | "vat-invoices";

type FinanceFocus = "shop" | "match-fees" | "payment-tools";

function money(minor: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format((minor || 0) / 100);
}

function date(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : parsed.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function poundsToMinor(value: string): number {
  const parsed = Number.parseFloat(value.replace(/[^0-9.]/g, ""));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
}

function id(): string {
  return globalThis.crypto?.randomUUID?.() ?? `finance-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function focusLabel(focus: FinanceFocus): string {
  return focus === "match-fees" ? "Match Fees" : focus === "payment-tools" ? "Payment Tools" : "Shop and payments";
}

function isMatchFee(reason: string | null | undefined): boolean {
  return (reason ?? "").toLowerCase().includes("match fee") || (reason ?? "").toLowerCase().includes("training");
}

function navHref(focus: FinanceFocus, view: FinanceView): string {
  const query = new URLSearchParams();
  if (focus !== "shop") query.set("focus", focus);
  if (view !== "dashboard") query.set("view", view);
  const queryString = query.toString();
  return `/payments${queryString ? `?${queryString}` : ""}`;
}

function FlowNav({ focus, view }: { focus: FinanceFocus; view: FinanceView }) {
  const groups: Array<{ focus: FinanceFocus; label: string; links: Array<{ view: FinanceView; label: string; icon: React.ReactNode }> }> = [
    {
      focus: "shop",
      label: "Shop and payments",
      links: [
        { view: "dashboard", label: "Dashboard", icon: <WalletCards size={18} /> },
        { view: "products", label: "Products", icon: <ShoppingBag size={18} /> },
        { view: "assignments", label: "Assignments", icon: <Send size={18} /> },
        { view: "transactions", label: "Transactions", icon: <FileText size={18} /> },
        { view: "problems", label: "Problem Payments", icon: <TriangleAlert size={18} /> },
      ],
    },
    {
      focus: "match-fees",
      label: "Match Fees",
      links: [
        { view: "dashboard", label: "Dashboard", icon: <WalletCards size={18} /> },
        { view: "products", label: "Products", icon: <ShoppingBag size={18} /> },
        { view: "assignments", label: "Assignments", icon: <Send size={18} /> },
        { view: "transactions", label: "Transactions", icon: <FileText size={18} /> },
      ],
    },
    {
      focus: "payment-tools",
      label: "Payment Tools",
      links: [
        { view: "payouts", label: "Payouts", icon: <CircleDollarSign size={18} /> },
        { view: "providers", label: "Payments providers", icon: <CreditCard size={18} /> },
        { view: "vat-invoices", label: "VAT Invoices", icon: <FileText size={18} /> },
      ],
    },
  ];
  return (
    <nav className="tb-finance-flow__nav" aria-label="Finance sections">
      {groups.map((group) => (
        <section className="tb-finance-flow__navgroup" key={group.focus}>
          <h2>{group.label}</h2>
          <ul>
            {group.links.map((link) => {
              const active = focus === group.focus && view === link.view;
              return (
                <li key={`${group.focus}-${link.view}`}>
                  <Link className={active ? "is-active" : undefined} href={navHref(group.focus, link.view)} aria-current={active ? "page" : undefined}>
                    {link.icon}
                    <span>{link.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

export function FinanceFlowWorkspace({
  clubId,
  permissions,
  currency,
  focus,
  view = "dashboard",
}: {
  clubId: string;
  permissions: string[];
  currency: string;
  focus?: FinanceFocus;
  view?: FinanceView;
}) {
  const effectiveFocus = focus ?? "shop";
  return (
    <div className="tb-finance-flow">
      <FlowNav focus={effectiveFocus} view={view} />
      {view === "dashboard" ? (
        <FinanceWorkspace clubId={clubId} permissions={permissions} currency={currency} focus={focus === "payment-tools" ? undefined : focus} />
      ) : (
        <FinanceFlowSection clubId={clubId} permissions={permissions} currency={currency} focus={effectiveFocus} view={view} />
      )}
    </div>
  );
}

function FinanceFlowSection({
  clubId,
  permissions,
  currency,
  focus,
  view,
}: {
  clubId: string;
  permissions: string[];
  currency: string;
  focus: FinanceFocus;
  view: Exclude<FinanceView, "dashboard">;
}) {
  const canManage = permissions.includes("finance.manage");
  const [settings, setSettings] = React.useState<FinanceSettings | null>(null);
  const [invoices, setInvoices] = React.useState<Invoice[]>([]);
  const [payments, setPayments] = React.useState<Payment[]>([]);
  const [members, setMembers] = React.useState<BillableMember[]>([]);
  const [stripe, setStripe] = React.useState<StripeConnection | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [reloadToken, setReloadToken] = React.useState(0);

  const refresh = React.useCallback(() => setReloadToken((value) => value + 1), []);
  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      financeSettingsApi.get(clubId),
      financeApi.invoices(clubId),
      financeApi.payments(clubId),
      stripeApi.get(clubId),
    ]).then(([settingsResult, invoiceResult, paymentResult, stripeResult]) => {
      if (controller.signal.aborted) return;
      if (!settingsResult.ok) setError("Finance settings could not be loaded.");
      else setSettings(settingsResult.data.settings);
      if (!invoiceResult.ok) setError("Finance records could not be loaded.");
      else {
        setInvoices(invoiceResult.data.invoices);
        setMembers(invoiceResult.data.members);
      }
      if (paymentResult.ok) setPayments(paymentResult.data.payments);
      if (stripeResult.ok) setStripe(stripeResult.data.connection);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [clubId, reloadToken]);

  async function save(next: FinanceSettings) {
    setSaving(true);
    const result = await financeSettingsApi.save(clubId, next);
    setSaving(false);
    if (!result.ok) {
      setError("Finance settings could not be saved.");
      return false;
    }
    setSettings(result.data.settings);
    return true;
  }

  const title = view === "products"
    ? `${focusLabel(focus)} products`
    : view === "assignments"
      ? `${focusLabel(focus)} assignments`
      : view === "transactions"
        ? `${focusLabel(focus)} transactions`
        : view === "problems"
          ? "Problem payments"
          : view === "payouts"
            ? "Payouts"
            : view === "providers"
              ? "Payment providers"
              : "VAT invoices";
  const description = view === "products"
    ? "Create the products and fees your club collects, with a clear price and category."
    : view === "assignments"
      ? "Assign a product to a member and raise the matching invoice in one step."
      : view === "transactions"
        ? "Review every invoice and payment that belongs to this finance flow."
        : view === "problems"
          ? "Resolve overdue invoices and payments that need a finance administrator’s attention."
          : view === "payouts"
            ? "See what has been collected and how funds are scheduled to settle."
            : view === "providers"
              ? "Connect the club’s payment provider and keep provider imports in sync."
              : "Set VAT details once and keep invoice reporting consistent.";

  if (loading) {
    return <div className="tb-page"><p className="tb-auth__help">Loading finance workspace…</p></div>;
  }
  if (!settings) {
    return <div className="tb-page"><Alert tone="warning" title="Finance">{error ?? "Finance settings could not be loaded."}</Alert></div>;
  }

  return (
    <div className="tb-page tb-finance-flow__content">
      <div className="tb-page__head">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="tb-dash-toolbar">
          {view === "transactions" && <Button variant="secondary" onClick={refresh}><RefreshCw size={16} />Refresh</Button>}
          {view === "assignments" && <Button onClick={refresh}><Plus size={16} />New assignment</Button>}
          {view === "providers" && <Badge tone={stripe?.status === "connected" ? "mint" : "slate"}>{stripe?.status === "connected" ? "Connected" : "Not connected"}</Badge>}
        </div>
      </div>
      {error && <Alert tone="warning" title="Finance">{error}</Alert>}
      {view === "products" && <ProductsView settings={settings} focus={focus} currency={currency} canManage={canManage} saving={saving} onSave={save} />}
      {view === "assignments" && <AssignmentsView clubId={clubId} settings={settings} focus={focus} currency={currency} members={members} invoices={invoices} canManage={canManage} onSave={save} onRefresh={refresh} />}
      {view === "transactions" && <TransactionsView focus={focus} currency={currency} invoices={invoices} payments={payments} />}
      {view === "problems" && <ProblemsView invoices={invoices} payments={payments} currency={currency} />}
      {view === "payouts" && <PayoutsView settings={settings} stripe={stripe} payments={payments} currency={currency} canManage={canManage} saving={saving} onSave={save} />}
      {view === "providers" && <ProvidersView clubId={clubId} stripe={stripe} canManage={canManage} onRefresh={refresh} />}
      {view === "vat-invoices" && <VatInvoicesView settings={settings} invoices={invoices} currency={currency} canManage={canManage} saving={saving} onSave={save} />}
    </div>
  );
}

function ProductsView({
  settings,
  focus,
  currency,
  canManage,
  saving,
  onSave,
}: {
  settings: FinanceSettings;
  focus: FinanceFocus;
  currency: string;
  canManage: boolean;
  saving: boolean;
  onSave: (next: FinanceSettings) => Promise<boolean>;
}) {
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<FinanceProduct | null>(null);
  const products = settings.products.filter((product) => focus !== "match-fees" || product.category === "match_fee");
  async function toggle(product: FinanceProduct) {
    await onSave({ ...settings, products: settings.products.map((item) => item.id === product.id ? { ...item, active: !item.active } : item) });
  }
  return (
    <>
      <Card>
        <div className="tb-cardhead"><div><h2>Products and fees</h2><p className="tb-dash-caption">{products.length} configured for {focusLabel(focus).toLowerCase()}</p></div>{canManage && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus size={16} />Add product</Button>}</div>
        {products.length === 0 ? <EmptyState title="No products yet" description="Add a product to start assigning charges to members." /> : <div className="tb-finance-product-grid">{products.map((product) => <article className="tb-finance-product" key={product.id}>
          <div className="tb-finance-product__top"><div className="tb-finance-product__icon"><ShoppingBag size={18} /></div><Badge tone={product.active ? "mint" : "slate"}>{product.active ? "Active" : "Paused"}</Badge></div>
          <h3>{product.name}</h3><p>{product.description || "No description"}</p><strong>{money(product.amount, product.currency || currency)}</strong>
          <div className="tb-finance-product__meta"><span>{product.category.replace(/_/g, " ")}</span>{canManage && <button type="button" onClick={() => toggle(product)}>{product.active ? "Pause product" : "Activate product"}</button>}</div>
        </article>)}</div>}
      </Card>
      {canManage && <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit product" : "Add product"}><ProductForm product={editing} currency={currency} saving={saving} onCancel={() => setOpen(false)} onSave={async (product) => { const ok = await onSave({ ...settings, products: editing ? settings.products.map((item) => item.id === editing.id ? product : item) : [...settings.products, product] }); if (ok) setOpen(false); }} /></Modal>}
    </>
  );
}

function ProductForm({ product, currency, saving, onCancel, onSave }: { product: FinanceProduct | null; currency: string; saving: boolean; onCancel: () => void; onSave: (product: FinanceProduct) => Promise<void> }) {
  const [name, setName] = React.useState(product?.name ?? "");
  const [description, setDescription] = React.useState(product?.description ?? "");
  const [amount, setAmount] = React.useState(product ? (product.amount / 100).toFixed(2) : "");
  const [category, setCategory] = React.useState<FinanceProductCategory>(product?.category ?? "shop");
  return <form className="tb-club__form" onSubmit={(event) => { event.preventDefault(); void onSave({ id: product?.id ?? id(), name: name.trim(), description: description.trim(), amount: poundsToMinor(amount), currency, category, active: product?.active ?? true }); }}>
    <TextInput id="finance-product-name" label="Product name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Match fee" required />
    <TextInput id="finance-product-description" label="Description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this charge for?" />
    <div className="tb-club__grid"><TextInput id="finance-product-amount" label={`Price (${currency})`} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="10.00" required /><Select id="finance-product-category" label="Category" value={category} onChange={(event) => setCategory(event.target.value as FinanceProductCategory)} options={[{ value: "shop", label: "Shop and payments" }, { value: "match_fee", label: "Match fee" }, { value: "membership", label: "Membership" }, { value: "other", label: "Other" }]} /></div>
    <div className="tb-finance-modal__actions"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" loading={saving} disabled={!name.trim() || poundsToMinor(amount) <= 0}>{product ? "Save product" : "Add product"}</Button></div>
  </form>;
}

function AssignmentsView({ clubId, settings, focus, currency, members, invoices, canManage, onSave, onRefresh }: { clubId: string; settings: FinanceSettings; focus: FinanceFocus; currency: string; members: BillableMember[]; invoices: Invoice[]; canManage: boolean; onSave: (next: FinanceSettings) => Promise<boolean>; onRefresh: () => void }) {
  const products = settings.products.filter((product) => product.active && (focus !== "match-fees" || product.category === "match_fee"));
  const memberMap = new Map(members.map((member) => [member.userId, member]));
  const invoiceMap = new Map(invoices.map((invoice) => [invoice.id, invoice]));
  const [productId, setProductId] = React.useState(products[0]?.id ?? "");
  const [memberId, setMemberId] = React.useState("");
  const [dueAt, setDueAt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const product = products.find((item) => item.id === productId);
  return <>
    <Card><div className="tb-cardhead"><div><h2>Assign a product</h2><p className="tb-dash-caption">Create an invoice for a specific member and keep the assignment visible here.</p></div><Badge tone="slate">{products.length} active products</Badge></div>{canManage ? <form className="tb-finance-assignment-form" onSubmit={async (event) => {
      event.preventDefault(); if (!product || !memberId) return; setBusy(true); setNotice(null);
      const result = await financeApi.createInvoice(clubId, { reason: product.name, amountDue: product.amount, billedUserId: memberId, dueAt: dueAt ? new Date(dueAt).toISOString() : null });
      if (!result.ok) { setNotice(result.message ?? "The invoice could not be created."); setBusy(false); return; }
      const nextAssignment: FinanceAssignment = { id: id(), productId: product.id, memberId, invoiceId: result.data.invoiceId, createdAt: new Date().toISOString() };
      const saved = await onSave({ ...settings, assignments: [nextAssignment, ...settings.assignments] });
      setBusy(false); if (saved) { setNotice(`Assigned ${product.name} to ${memberMap.get(memberId)?.name ?? "member"}.`); setMemberId(""); onRefresh(); }
    }}><Select id="finance-assignment-product" label="Product" value={productId} onChange={(event) => setProductId(event.target.value)} options={products.map((item) => ({ value: item.id, label: `${item.name} · ${money(item.amount, item.currency || currency)}` }))} /><Select id="finance-assignment-member" label="Member" value={memberId} onChange={(event) => setMemberId(event.target.value)} options={[{ value: "", label: "Choose a member" }, ...members.map((member) => ({ value: member.userId, label: `${member.name} · ${member.email}` }))]} /><TextInput id="finance-assignment-due" label="Due date (optional)" type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /><div className="tb-finance-modal__actions"><Button type="submit" loading={busy} disabled={!product || !memberId}><Send size={16} />Assign and raise invoice</Button></div></form> : <EmptyState title="Finance management access required" description="Ask a club administrator to assign products and raise invoices." />}{notice && <Alert tone="success" title="Assignment">{notice}</Alert>}</Card>
    <Card>
      <div className="tb-cardhead"><div><h2>Recent assignments</h2><p className="tb-dash-caption">Assignments remain linked to their invoice status.</p></div><Badge tone="slate">{settings.assignments.length}</Badge></div>
      {settings.assignments.length === 0 ? <EmptyState title="No assignments yet" description="Assign a product above to start tracking member charges." /> : <ul className="tb-list">{settings.assignments.map((assignment) => {
        const assignedProduct = settings.products.find((item) => item.id === assignment.productId);
        const invoice = assignment.invoiceId ? invoiceMap.get(assignment.invoiceId) : null;
        const amountLabel = invoice ? `${money(invoice.amountDue, invoice.currency)} · ${invoice.status.replace(/_/g, " ")}` : "Invoice pending";
        return <li className="tb-dash-row" key={assignment.id}><div className="tb-dash-row__body"><div className="tb-dash-row__meta"><span>{assignedProduct?.name ?? "Product removed"}</span><span>•</span><span>{memberMap.get(assignment.memberId)?.name ?? "Member"}</span></div><p className="tb-dash-row__title">{amountLabel}</p><p className="tb-dash-row__sub">Created {date(assignment.createdAt)}{invoice?.dueAt ? ` · due ${date(invoice.dueAt)}` : ""}</p></div><div className="tb-dash-row__side"><Badge tone={invoice?.status === "paid" ? "mint" : "slate"}>{invoice?.status?.replace(/_/g, " ") ?? "assigned"}</Badge></div></li>;
      })}</ul>}
    </Card>
  </>;
}

function TransactionsView({ focus, currency, invoices, payments }: { focus: FinanceFocus; currency: string; invoices: Invoice[]; payments: Payment[] }) {
  const invoiceRows = invoices.filter((invoice) => focus !== "match-fees" || isMatchFee(invoice.reason)).map((invoice) => ({ id: `invoice-${invoice.id}`, date: invoice.createdAt, label: invoice.reason ?? "Invoice", person: invoice.billedName ?? "Unassigned", amount: invoice.amountDue, currency: invoice.currency || currency, status: invoice.status.replace(/_/g, " "), type: "Invoice" }));
  const paymentRows = payments.filter((payment) => focus !== "match-fees" || isMatchFee(payment.reason)).map((payment) => ({ id: `payment-${payment.id}`, date: payment.createdAt, label: payment.reason ?? "Payment", person: payment.payerName ?? "Unassigned", amount: payment.amount, currency: payment.currency || currency, status: payment.status.replace(/_/g, " "), type: "Payment" }));
  const rows = [...invoiceRows, ...paymentRows].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  return <Card><div className="tb-cardhead"><div><h2>Finance ledger</h2><p className="tb-dash-caption">Invoices and payments, newest first.</p></div><Badge tone="slate">{rows.length} records</Badge></div>{rows.length === 0 ? <EmptyState title="No transactions yet" description="Invoices and payments raised in this flow will appear here." /> : <div className="tb-finance-table"><div className="tb-finance-table__head"><span>Type</span><span>Description</span><span>Member</span><span>Amount</span><span>Status</span><span>Date</span></div>{rows.map((row) => <div className="tb-finance-table__row" key={row.id}><span><Badge tone={row.type === "Payment" ? "mint" : "slate"}>{row.type}</Badge></span><strong>{row.label}</strong><span>{row.person}</span><strong>{money(row.amount, row.currency)}</strong><span>{row.status}</span><span>{date(row.date)}</span></div>)}</div>}</Card>;
}

function ProblemsView({ invoices, payments, currency }: { invoices: Invoice[]; payments: Payment[]; currency: string }) {
  const problemInvoices = invoices.filter((invoice) => ["overdue", "partially_paid"].includes(invoice.status));
  const problemPayments = payments.filter((payment) => ["pending", "failed", "refunded"].includes(payment.status));
  const count = problemInvoices.length + problemPayments.length;
  return <Card><div className="tb-cardhead"><div><h2>Problem payments</h2><p className="tb-dash-caption">Items that need a follow-up before your accounts are complete.</p></div><Badge tone={count ? "warning" : "mint"}>{count} to review</Badge></div>{count === 0 ? <EmptyState title="No problem payments" description="Overdue invoices and failed or pending payments will be flagged here." /> : <ul className="tb-list">{problemInvoices.map((invoice) => <li className="tb-dash-row" key={invoice.id}><div className="tb-dash-row__body"><div className="tb-dash-row__meta"><span>Invoice</span><span>•</span><span>{invoice.invoiceNumber}</span></div><p className="tb-dash-row__title">{money(invoice.amountDue - invoice.amountPaid, invoice.currency || currency)} outstanding</p><p className="tb-dash-row__sub">{invoice.billedName ?? "Unassigned"}{invoice.dueAt ? ` · due ${date(invoice.dueAt)}` : ""}</p></div><div className="tb-dash-row__side"><Badge tone="warning">{invoice.status.replace(/_/g, " ")}</Badge></div></li>)}{problemPayments.map((payment) => <li className="tb-dash-row" key={payment.id}><div className="tb-dash-row__body"><div className="tb-dash-row__meta"><span>Payment</span><span>•</span><span>{payment.method.replace(/_/g, " ")}</span></div><p className="tb-dash-row__title">{money(payment.amount, payment.currency || currency)}</p><p className="tb-dash-row__sub">{payment.payerName ?? "Unassigned"} · {payment.reason ?? "No reason provided"}</p></div><div className="tb-dash-row__side"><Badge tone="danger">{payment.status}</Badge></div></li>)}</ul>}</Card>;
}

function PayoutsView({ settings, stripe, payments, currency, canManage, saving, onSave }: { settings: FinanceSettings; stripe: StripeConnection | null; payments: Payment[]; currency: string; canManage: boolean; saving: boolean; onSave: (next: FinanceSettings) => Promise<boolean> }) {
  const collected = payments.filter((payment) => ["confirmed", "manually_verified"].includes(payment.status)).reduce((total, payment) => total + payment.amount, 0);
  const [schedule, setSchedule] = React.useState(settings.payout.schedule);
  const [accountName, setAccountName] = React.useState(settings.payout.accountName);
  return <><div className="tb-kpis"><div className="tb-stat"><span className="tb-stat__label">Available to settle</span><div className="tb-stat__value">{money(collected, currency)}</div><p className="tb-stat__sub">Confirmed payments in this club</p></div><div className="tb-stat"><span className="tb-stat__label">Provider</span><div className="tb-stat__value" style={{ fontSize: "1.35rem" }}>{stripe?.status === "connected" ? "Stripe connected" : "Not connected"}</div><p className="tb-stat__sub">Connect a provider to receive online settlements</p></div></div><Card><div className="tb-cardhead"><div><h2>Settlement schedule</h2><p className="tb-dash-caption">Keep the club’s payout expectations visible to finance admins.</p></div><Badge tone="slate">{settings.payout.schedule}</Badge></div>{canManage ? <form className="tb-finance-assignment-form" onSubmit={async (event) => { event.preventDefault(); await onSave({ ...settings, payout: { schedule, accountName } }); }}><Select id="payout-schedule" label="Payout schedule" value={schedule} onChange={(event) => setSchedule(event.target.value as FinanceSettings["payout"]["schedule"])} options={[{ value: "manual", label: "Manual review" }, { value: "daily", label: "Daily" }, { value: "weekly", label: "Weekly" }, { value: "monthly", label: "Monthly" }]} /><TextInput id="payout-account" label="Settlement account label" value={accountName} onChange={(event) => setAccountName(event.target.value)} placeholder="e.g. Club current account" /><div className="tb-finance-modal__actions"><Button type="submit" loading={saving}>Save schedule</Button></div></form> : <p className="tb-auth__help">Finance management access is required to change payout settings.</p>}</Card></>;
}

function ProvidersView({ clubId, stripe, canManage, onRefresh }: { clubId: string; stripe: StripeConnection | null; canManage: boolean; onRefresh: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [secret, setSecret] = React.useState("");
  const [publishable, setPublishable] = React.useState("");
  const [webhook, setWebhook] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  async function connect(event: React.FormEvent) { event.preventDefault(); setBusy(true); setError(null); const result = await stripeApi.connect(clubId, { secretKey: secret.trim(), publishableKey: publishable.trim() || undefined, webhookSecret: webhook.trim() || undefined }); setBusy(false); if (!result.ok) { setError(result.message ?? "Stripe could not be connected."); return; } setSecret(""); setPublishable(""); setWebhook(""); setOpen(false); setNotice("Payment provider connected."); onRefresh(); }
  async function disconnect() { setBusy(true); const result = await stripeApi.disconnect(clubId); setBusy(false); if (!result.ok) { setError(result.message ?? "Provider could not be disconnected."); return; } setNotice("Payment provider disconnected."); onRefresh(); }
  return <>
    <Card><div className="tb-cardhead"><div><h2>Payment providers</h2><p className="tb-dash-caption">Online payments land in the same club ledger as bank transfers and cash.</p></div><Badge tone={stripe?.status === "connected" ? "mint" : "slate"}>{stripe?.status === "connected" ? "Connected" : "Not connected"}</Badge></div>{notice && <Alert tone="success" title="Provider">{notice}</Alert>}{error && <Alert tone="warning" title="Provider">{error}</Alert>}{stripe ? <div className="tb-finance-provider"><div className="tb-finance-provider__icon"><CreditCard size={22} /></div><div><h3>Stripe</h3><p>{stripe.providerAccountName ?? stripe.providerAccountId ?? "Connected account"}</p><small>{stripe.livemode ? "Live mode" : "Test mode"} · Last sync {stripe.lastSyncedAt ? new Date(stripe.lastSyncedAt).toLocaleString("en-GB") : "never"}</small></div><div className="tb-finance-provider__actions">{canManage && <><Button variant="secondary" onClick={() => setOpen(true)}>Update keys</Button><Button variant="secondary" onClick={disconnect} loading={busy}>Disconnect</Button></>}</div></div> : <EmptyState title="No payment provider connected" description="Connect the club’s Stripe account to accept online payments and sync them into the finance ledger." action={canManage ? <Button onClick={() => setOpen(true)}><CreditCard size={16} />Connect Stripe</Button> : undefined} />}</Card>
    {canManage && <Modal open={open} onClose={() => setOpen(false)} title="Connect Stripe"><form className="tb-club__form" onSubmit={connect}><p className="tb-auth__help">Keys are verified with Stripe and encrypted before they are stored. The secret key is never shown again.</p><TextInput id="provider-secret" label="Secret key" value={secret} onChange={(event) => setSecret(event.target.value)} placeholder="sk_live_… or sk_test_…" autoComplete="off" required /><TextInput id="provider-publishable" label="Publishable key (optional)" value={publishable} onChange={(event) => setPublishable(event.target.value)} placeholder="pk_live_… or pk_test_…" autoComplete="off" /><TextInput id="provider-webhook" label="Webhook signing secret (optional)" value={webhook} onChange={(event) => setWebhook(event.target.value)} placeholder="whsec_…" autoComplete="off" />{error && <Alert tone="warning" title="Provider">{error}</Alert>}<div className="tb-finance-modal__actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" loading={busy} disabled={secret.trim().length < 10}>Connect provider</Button></div></form></Modal>}
  </>;
}

function VatInvoicesView({ settings, invoices, currency, canManage, saving, onSave }: { settings: FinanceSettings; invoices: Invoice[]; currency: string; canManage: boolean; saving: boolean; onSave: (next: FinanceSettings) => Promise<boolean> }) {
  const [enabled, setEnabled] = React.useState(settings.vat.enabled);
  const [rate, setRate] = React.useState(String(settings.vat.rate));
  const [businessName, setBusinessName] = React.useState(settings.vat.businessName);
  const [registrationNumber, setRegistrationNumber] = React.useState(settings.vat.registrationNumber);
  return <><Card><div className="tb-cardhead"><div><h2>VAT invoice settings</h2><p className="tb-dash-caption">Use these details for finance reporting and invoice exports.</p></div><Badge tone={enabled ? "mint" : "slate"}>{enabled ? `${rate}% VAT enabled` : "VAT not enabled"}</Badge></div>{canManage ? <form className="tb-finance-assignment-form" onSubmit={async (event) => { event.preventDefault(); await onSave({ ...settings, vat: { enabled, rate: Math.min(100, Math.max(0, Number(rate) || 0)), businessName, registrationNumber } }); }}><label className="tb-finance-check"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /><span>Include VAT information on invoice reports</span></label><div className="tb-club__grid"><TextInput id="vat-business-name" label="Legal business name" value={businessName} onChange={(event) => setBusinessName(event.target.value)} placeholder="Club or organisation name" /><TextInput id="vat-number" label="VAT registration number" value={registrationNumber} onChange={(event) => setRegistrationNumber(event.target.value)} placeholder="GB123456789" /></div><TextInput id="vat-rate" label="VAT rate (%)" type="number" value={rate} onChange={(event) => setRate(event.target.value)} /><div className="tb-finance-modal__actions"><Button type="submit" loading={saving}>Save VAT settings</Button></div></form> : <p className="tb-auth__help">Finance management access is required to change VAT settings.</p>}</Card><Card><div className="tb-cardhead"><div><h2>Invoice register</h2><p className="tb-dash-caption">Invoices with a transparent VAT estimate for reporting.</p></div><Badge tone="slate">{invoices.length} invoices</Badge></div>{invoices.length === 0 ? <EmptyState title="No invoices yet" description="Raise an invoice to see it in this register." /> : <div className="tb-finance-table"><div className="tb-finance-table__head"><span>Invoice</span><span>Member</span><span>Net</span><span>VAT</span><span>Total</span><span>Status</span></div>{invoices.map((invoice) => { const vat = enabled ? Math.round(invoice.amountDue * (Number(rate) || 0) / (100 + (Number(rate) || 0))) : 0; return <div className="tb-finance-table__row" key={invoice.id}><strong>{invoice.invoiceNumber}</strong><span>{invoice.billedName ?? "Unassigned"}</span><span>{money(invoice.amountDue - vat, invoice.currency || currency)}</span><span>{money(vat, invoice.currency || currency)}</span><strong>{money(invoice.amountDue, invoice.currency || currency)}</strong><span>{invoice.status.replace(/_/g, " ")}</span></div>; })}</div>}</Card></>;
}
