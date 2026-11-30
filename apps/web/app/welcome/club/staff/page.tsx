import { Badge, Button, Card, Select, TextInput } from "@teambaze/ui";
import { DemoForm } from "../../../../components/onboarding/DemoForm";
import { ClubFlow } from "../ClubShell";

const STAFF = [
  { name: "Marcus Vance", role: "League Secretary", access: "Full access" },
  { name: "Priya Nair", role: "Head Coach — Football", access: "Squads & fixtures" },
  { name: "Tom Okafor", role: "Safeguarding Officer", access: "Welfare & checks" },
];

/* Step 3 — Staff & Access. Static example staff table, demo invite form. */
export default function StaffPage() {
  return (
    <ClubFlow
      step="staff"
      stepLabel="Step 4 of 5 · Staff & access"
      done={2}
      title="Invite staff & set access"
      lede="Coaches, officials, and volunteers join with scoped roles. Invites below are illustrative — none are sent."
      backHref="/welcome/club/rosters"
      backLabel="Back to disciplines & rosters"
      nextHref="/welcome/club/review"
      nextLabel="Continue to review & launch"
    >
      <Card>
        <div className="tb-cardhead">
          <h2>Example staff</h2>
          <Badge tone="mint">3 invited · demo copy</Badge>
        </div>
        <ul className="tb-club__list">
          {STAFF.map((s) => (
            <li key={s.name} className="tb-club__row">
              <div>
                <strong>{s.name}</strong>
                <small>{s.role}</small>
              </div>
              <Badge tone="periwinkle">{s.access}</Badge>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <div className="tb-cardhead">
          <h2>Invite a staff member</h2>
          <Badge tone="slate">Demo form</Badge>
        </div>
        <DemoForm label="Invite staff (demo)" className="tb-club__form">
          <div className="tb-club__grid">
            <TextInput
              label="Email"
              id="staff-email"
              name="staff-email"
              placeholder="coach@example.org"
              autoComplete="off"
              hint="No invite is sent — illustrative only"
            />
            <Select
              label="Role"
              id="staff-role"
              name="staff-role"
              options={[
                { value: "coach", label: "Coach" },
                { value: "manager", label: "Team Manager" },
                { value: "official", label: "Official" },
                { value: "welfare", label: "Safeguarding Officer" },
              ]}
              defaultValue="coach"
            />
          </div>
          <Button variant="secondary" type="submit">
            Send invite
          </Button>
        </DemoForm>
      </Card>
    </ClubFlow>
  );
}
