/**
 * POST /api/clubs/:clubId/members/import — bulk member import from CSV.
 *
 * Gated on `members.create`. Two honest outcomes per row:
 *
 * - the email already has an account → a PENDING membership is created
 *   (never active, never with a role — approval stays a separate action)
 * - the email has no account → an invitation is created and its token is
 *   returned so the admin can send the link. This endpoint never creates a
 *   user account and never sets a password.
 *
 * Rows are processed independently: one bad row does not roll back the rest,
 * and the response reports exactly what happened to every line.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  createClubInvitation,
  createMembership,
  findUserByEmail,
  getDb,
  listClubTeams,
  assignTeamMember,
} from "@teambaze/database";
import { withClubAccess } from "../../../../../../lib/club-route";
import { requestMeta } from "../../../../../../lib/club-write-http";
import { parseMemberCsv } from "../../../../../../lib/member-import";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: { clubId: string };
}

interface RowOutcome {
  line: number;
  email: string;
  status: "membership_created" | "invited" | "already_member" | "failed";
  message?: string;
  inviteToken?: string;
  team?: string | null;
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["members.create"], async ({ clubId, user }) => {
    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return Response.json({ error: "invalid_json", message: "Request body must be valid JSON." }, { status: 400 });
    }
    const raw = (payload ?? {}) as Record<string, unknown>;
    const csv = typeof raw.csv === "string" ? raw.csv : "";
    if (!csv.trim()) {
      return Response.json({ error: "invalid_request", message: "No CSV content supplied." }, { status: 400 });
    }
    const inviteUnknown = raw.inviteUnknown !== false;

    const parsed = parseMemberCsv(csv);
    if (parsed.rows.length === 0) {
      return Response.json(
        {
          error: "invalid_request",
          message: "No importable rows were found.",
          rowErrors: parsed.errors,
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const meta = requestMeta(req);
    const teams = await listClubTeams(db, clubId);
    const teamByName = new Map(teams.map((team) => [team.name.toLowerCase(), team.id]));

    const outcomes: RowOutcome[] = [];
    let created = 0;
    let invited = 0;
    let skipped = 0;

    for (const row of parsed.rows) {
      const existing = await findUserByEmail(db, row.email);
      if (!existing) {
        if (!inviteUnknown) {
          outcomes.push({
            line: row.line,
            email: row.email,
            status: "failed",
            message: "No account uses that email and invitations are switched off for this import.",
          });
          skipped += 1;
          continue;
        }
        const token = randomBytes(32).toString("base64url");
        await createClubInvitation(db, {
          clubId,
          userId: user.id,
          email: row.email,
          intendedRole: row.membershipType === "general" ? "general_member" : row.membershipType,
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        });
        outcomes.push({ line: row.line, email: row.email, status: "invited", inviteToken: token });
        invited += 1;
        continue;
      }

      const result = await createMembership(db, {
        clubId,
        userId: existing.id,
        membershipType: row.membershipType === "general" ? undefined : (row.membershipType as never),
        actorUserId: user.id,
        ...meta,
      });
      if (!result.ok) {
        if (result.code === "duplicate") {
          outcomes.push({
            line: row.line,
            email: row.email,
            status: "already_member",
            message: `Already has a ${result.existingStatus} membership.`,
          });
          skipped += 1;
        } else {
          outcomes.push({ line: row.line, email: row.email, status: "failed", message: "Club not found." });
          skipped += 1;
        }
        continue;
      }

      // Optional team column: only assign when the team name matches a real
      // team in THIS club. A typo is reported, never silently dropped.
      let teamNote: string | null = null;
      if (row.team) {
        const teamId = teamByName.get(row.team.toLowerCase());
        if (!teamId) {
          teamNote = `Team "${row.team}" was not found in this club — membership created without a squad.`;
        } else {
          await assignTeamMember(db, {
            clubId,
            teamId,
            userId: existing.id,
            membershipType: row.membershipType === "coach" ? "coach" : "player",
            actorUserId: user.id,
          });
        }
      }

      outcomes.push({
        line: row.line,
        email: row.email,
        status: "membership_created",
        message: teamNote ?? undefined,
        team: row.team,
      });
      created += 1;
    }

    return Response.json({
      ok: true,
      clubId,
      summary: {
        rows: parsed.rows.length,
        created,
        invited,
        skipped,
        duplicatesInFile: parsed.duplicates,
        invalidRows: parsed.errors.length,
      },
      outcomes,
      rowErrors: parsed.errors,
    });
  });
}
