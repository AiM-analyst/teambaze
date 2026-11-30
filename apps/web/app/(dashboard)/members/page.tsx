import { Badge, Card, SearchInput, Select, Table } from "@teambaze/ui";
import { DemoBanner } from "../../../components/demo/DemoBanner";

/* Members management demo. Search/filters are static; rows are Figma samples. */
interface MemberRow { name: string; squad: string; status: string; tone: "mint" | "periwinkle" | "slate" | "danger" | "warning"; dues: string; }

const ROWS: Array<MemberRow> = [
  { name: "Alexandre Silva", squad: "Academy U19 — Premier Flight", status: "Match Ready", tone: "mint", dues: "Paid" },
  { name: "Ethan Miller (#12)", squad: "U-14 Colts", status: "Squad Reserve", tone: "slate", dues: "Pending Dues Clearance" },
  { name: "Marcus Vance", squad: "Senior Men (First XI)", status: "Confirmed Starting XI", tone: "mint", dues: "Paid" },
  { name: "Liam Foster", squad: "U-12 Development Squad", status: "Pending Clearance", tone: "warning", dues: "Pending" },
];

export default function MembersPage() {
  return (
    <div className="tb-page">
      <DemoBanner area="Members" />
      <Card>
        <div className="tb-cardhead">
          <h2>Members</h2>
          <div className="tb-row">
            <SearchInput label="Search by name, email, jersey number, role, or ID" placeholder="Search by name, email, jersey #, role, or ID..." />
          </div>
        </div>
        <div className="tb-row">
          <Select id="demo-role" label="Role filter" options={[{ value: "all", label: "All Roles" }]} defaultValue="all" />
          <Select id="demo-squad" label="Squad filter" options={[{ value: "all", label: "All Squads / Teams" }]} defaultValue="all" />
          <Select id="demo-dues" label="Dues filter" options={[{ value: "all", label: "All Dues & Status" }]} defaultValue="all" />
        </div>
      </Card>
      <Table<MemberRow>
        caption="Club members (sample rows)"
        columns={[
          { key: "name", header: "Member", render: (r) => r.name },
          { key: "squad", header: "Squad", render: (r) => r.squad },
          { key: "status", header: "Status", render: (r) => <Badge tone={r.tone}>{r.status}</Badge> },
          { key: "dues", header: "Dues", render: (r) => r.dues },
        ]}
        rows={ROWS}
        getRowId={(r) => r.name}
      />
    </div>
  );
}
