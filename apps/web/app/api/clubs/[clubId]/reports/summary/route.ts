import { getClubDashboardData, getDb } from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { clubId: string } }) {
  return withClubAccess(params.clubId, ["reports.view"], async ({ clubId }) => {
    const { summary } = await getClubDashboardData(getDb(), clubId);
    const rows = [
      ["Metric", "Count"],
      ["Total members", summary.totalMembers],
      ["Active memberships", summary.activeMembers],
      ["Pending memberships", summary.pendingMembers],
      ["Suspended memberships", summary.suspendedMembers],
      ["Teams", summary.totalTeams],
      ["Upcoming fixtures", summary.upcomingFixtures],
      ["Pending applications", summary.pendingApplications],
    ];
    return new Response(rows.map((row) => row.join(",")).join("\r\n") + "\r\n", {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="teambaze-club-summary.csv"',
        "Cache-Control": "private, no-store",
      },
    });
  });
}
