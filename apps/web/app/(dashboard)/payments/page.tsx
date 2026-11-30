import { Alert, Badge, Card, StatCard, Table } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Payments & finance demo — totals copy Figma Finance frame (1:5449). */
interface TxRow { ref: string; method: string; detail: string; amount: string; }

const ROWS: Array<TxRow> = [
  { ref: "#TX-8821", method: "Paystack Direct", detail: "Senior Men Matchday Contribution vs Lagos Lions", amount: "Confirmed" },
  { ref: "#TX-8819", method: "Wire Transfer", detail: "Main Jersey Sponsorship — Q4 (Installment 2 of 3)", amount: "Confirmed" },
  { ref: "#TX-8809", method: "Bank Transfer", detail: "Zilker Oval Pitch Rolling & Maintenance", amount: "Verified" },
  { ref: "#TX-8804", method: "Flutterwave Portal", detail: "Development Squad Kit & Tour Levy (Installment 1 of 2)", amount: "Confirmed" },
];

export default function PaymentsPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Payments & Finance" />
      <Alert tone="warning" title="Treasury note (sample)">
        Sample reconciliation note for the demo — no live ledger behind it.
      </Alert>
      <section className="tb-kpis" aria-label="Finance totals">
        <StatCard label="Collected" value="£148,500" subtext="£122k via Gateway • £26.5k manual verified" tone="mint" />
        <StatCard label="Match & Grounds Costs" value="£64,200" subtext="Logistics £31k • Grounds £24k" />
        <StatCard label="Member Dues & Sponsors" value="£38,700" subtext="£21k dues • £17.7k sponsors" tone="periwinkle" />
        <StatCard label="Liquid Balance" value="£84,300" subtext="Audited across accounts" tone="mint" />
      </section>
      <Table<TxRow>
        caption="Transactions (sample rows)"
        columns={[
          { key: "ref", header: "Reference", render: (r) => r.ref },
          { key: "method", header: "Method", render: (r) => r.method },
          { key: "detail", header: "Detail", render: (r) => r.detail },
          { key: "amount", header: "Status", render: (r) => <Badge tone="mint">{r.amount}</Badge> },
        ]}
        rows={ROWS}
        getRowId={(r) => r.ref}
      />
      <Card>
        <div className="tb-cardhead"><h2>Outstanding (sample)</h2></div>
        <dl className="tb-kv">
          <dt>Expected</dt><dd>£5,500</dd>
          <dt>Collected (80%)</dt><dd>£4,400</dd>
        </dl>
      </Card>
    </div>
  );
}
