import { Alert } from "@teambaze/ui";
import { eq } from "drizzle-orm";
import { clubs, getDb } from "@teambaze/database";
import { FinanceFlowWorkspace, type FinanceView } from "../../../components/finance/FinanceFlowWorkspace";
import { getWorkspace } from "../../../lib/club-workspace";

/**
 * Payments & Finance — invoices and manual payments, scoped to the
 * authorised club. The currency comes from the club record, not the client.
 */
export const dynamic = "force-dynamic";

export default async function PaymentsPage({ searchParams }: { searchParams?: { focus?: string; view?: string } }) {
  const workspace = await getWorkspace();
  const focus = searchParams?.focus === "match-fees" || searchParams?.focus === "shop"
    ? searchParams.focus
    : searchParams?.focus === "payment-tools"
      ? "payment-tools"
      : undefined;
  const requestedView = searchParams?.view;
  const view: FinanceView = requestedView === "products" || requestedView === "assignments" || requestedView === "transactions" || requestedView === "problems" || requestedView === "payouts" || requestedView === "providers" || requestedView === "vat-invoices"
    ? requestedView
    : "dashboard";

  if (!workspace?.club) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="No active club">
          You need an active club membership to view finance.
        </Alert>
      </div>
    );
  }
  if (!workspace.permissions.includes("finance.view")) {
    return (
      <div className="tb-page">
        <Alert tone="warning" title="Finance is not available to your role">
          Ask a club administrator if you need access to club finances.
        </Alert>
      </div>
    );
  }

  const [club] = await getDb()
    .select({ currency: clubs.currency })
    .from(clubs)
    .where(eq(clubs.id, workspace.club.id))
    .limit(1);

  return (
    <FinanceFlowWorkspace
      clubId={workspace.club.id}
      permissions={workspace.permissions}
      currency={club?.currency || "GBP"}
      focus={focus}
      view={view}
    />
  );
}
