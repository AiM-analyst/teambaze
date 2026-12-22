/**
 * Staff invitations for onboarding. Tokens are hashed at rest; no roles are
 * granted by an invitation — acceptance creates a PENDING membership.
 *
 * POST now also attempts delivery and reports the outcome honestly:
 * `emailSent: false` means the invitation exists but no email left the
 * building, so the UI must show the copy-link fallback instead of claiming
 * the person was emailed.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { clubMemberships, clubs, createClubInvitation, getDb, invitations, users } from "@teambaze/database";
import { clubInvitationTemplate } from "@teambaze/notifications";
import { withClubAccess } from "../../../../../lib/club-route";
import { dispatchEmail } from "../../../../../lib/email";
import { validateInvitation } from "../../../../../lib/onboarding-validation";

export const dynamic = "force-dynamic";
interface RouteParams { params: { clubId: string } }

const INVITE_TTL_DAYS = 14;

export async function GET(_req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["invitations.manage"], async ({ clubId }) => {
    const rows = await getDb().select({
      id: invitations.id,
      email: invitations.invitedEmail,
      intendedRole: invitations.intendedRole,
      status: invitations.invitationStatus,
      expiresAt: invitations.expiresAt,
    }).from(invitations).where(eq(invitations.clubId, clubId)).orderBy(desc(invitations.createdAt));
    return Response.json({ ok: true, clubId, invitations: rows });
  });
}

export async function POST(req: Request, { params }: RouteParams): Promise<Response> {
  return withClubAccess(params.clubId, ["invitations.manage"], async ({ clubId, user }) => {
    let body: unknown;
    try { body = await req.json(); } catch { return Response.json({ error: "invalid_request" }, { status: 400 }); }
    const parsed = validateInvitation(body);
    if (!parsed.ok) return Response.json({ error: "invalid_request", fields: parsed.errors }, { status: 400 });

    const db = getDb();
    const [existingMembership] = await db
      .select({ id: clubMemberships.id, status: clubMemberships.membershipStatus })
      .from(clubMemberships)
      .innerJoin(users, eq(users.id, clubMemberships.userId))
      .where(
        and(
          eq(clubMemberships.clubId, clubId),
          eq(users.normalizedEmail, parsed.value.email),
          inArray(clubMemberships.membershipStatus, ["active", "pending", "suspended"]),
        ),
      )
      .limit(1);
    if (existingMembership) {
      return Response.json(
        {
          error: "duplicate_membership",
          message: "This person is already a member of the club. Open Members and use Roles to add or change roles.",
          membershipId: existingMembership.id,
          status: existingMembership.status,
        },
        { status: 409 },
      );
    }
    const [existingInvitation] = await db
      .select({
        id: invitations.id,
        email: invitations.invitedEmail,
        intendedRole: invitations.intendedRole,
        status: invitations.invitationStatus,
      })
      .from(invitations)
      .where(
        and(
          eq(invitations.clubId, clubId),
          eq(invitations.invitedEmail, parsed.value.email),
          eq(invitations.invitationStatus, "pending"),
          isNull(invitations.revokedAt),
          gt(invitations.expiresAt, new Date()),
        ),
      )
      .limit(1);
    if (existingInvitation) {
      return Response.json(
        {
          error: "duplicate_invitation",
          message: "This email already has a pending invitation. Use the existing invitation; after acceptance, add more roles from Members.",
          invitation: existingInvitation,
        },
        { status: 409 },
      );
    }
    const token = randomBytes(32).toString("base64url");
    const invitation = await createClubInvitation(db, {
      clubId,
      userId: user.id,
      email: parsed.value.email,
      intendedRole: parsed.value.intendedRole,
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000),
    });

    // The link carries the token in the query string so a signed-out
    // recipient is sent to sign-in and returned to this exact URL.
    const appUrl = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
    const inviteUrl = `${appUrl}/welcome/join?invite=${encodeURIComponent(token)}`;

    const [club] = await db
      .select({ name: clubs.name })
      .from(clubs)
      .where(eq(clubs.id, clubId))
      .limit(1);

    const delivery = await dispatchEmail({
      userId: null,
      to: parsed.value.email,
      eventKey: "club.invitation",
      message: clubInvitationTemplate({
        clubName: club?.name ?? "your club",
        role: parsed.value.intendedRole,
        inviteUrl,
        inviterName: user.displayName ?? null,
      }),
    });

    return Response.json(
      {
        ok: true,
        clubId,
        invitation,
        token,
        inviteUrl,
        emailSent: delivery.sent,
        emailError: delivery.error,
      },
      { status: 201 },
    );
  });
}
