/** Server-only helpers shared by real onboarding pages. */
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { getDb, getOnboardingState, mediaAssets, invitations, teams } from "@teambaze/database";
import { getCurrentUser } from "./auth";
import { displayName } from "./club-workspace-format";

/**
 * Require a signed-in, verified user for an onboarding page.
 *
 * `nextPath` is the page's own URL INCLUDING its query string. Without it a
 * staff member who clicks an invitation link while signed out is sent to
 * /sign-in?next=/welcome and the invite token is lost — they land on the
 * generic join page with an empty token field. Passing the real path keeps
 * the token through the sign-in round trip.
 */
export async function requireOnboardingUser(nextPath?: string) {
 const session = await getCurrentUser();
 if (!session) {
 const next = nextPath && nextPath.startsWith("/") ? nextPath : "/welcome";
 // Route through the cookie-clearing handler: a stale tb_session cookie would
 // otherwise make middleware bounce /sign-in back to /overview forever.
 redirect(`/api/auth/session/reset?next=${encodeURIComponent(next)}`);
 }
 if (!session.user.emailVerifiedAt) redirect("/verify-email");
 return session;
}

export async function onboardingContext(clubId?: string) {
 const session = await requireOnboardingUser();
 const state = await getOnboardingState(getDb(), session.user.id);
 const selected = clubId
 ? state.draftClubs.find((c) => c.id === clubId) ?? state.activeClubs.find((c) => c.club.id === clubId)?.club
 : state.draftClubs[0] ?? state.activeClubs[0]?.club;
 if (clubId && !selected) redirect("/welcome");
 const db = getDb();
 const assets = selected
 ? (await db.select().from(mediaAssets).where(eq(mediaAssets.clubId, selected.id)).orderBy(desc(mediaAssets.createdAt))).map((a) => ({
 id: a.id, objectKey: a.objectKey, fileName: a.fileName, mimeType: a.mimeType ?? "",
 url: a.storageProvider === "r2" ? `/api/media/club/${a.id}` : `/api/media/local/${a.objectKey}`,
 }))
 : [];
 const teamRows = selected ? await db.select().from(teams).where(eq(teams.clubId, selected.id)).orderBy(teams.name) : [];
 const inviteRows = selected ? await db.select().from(invitations).where(eq(invitations.clubId, selected.id)).orderBy(desc(invitations.createdAt)) : [];
 return {
 userLabel: displayName(session.user) ?? session.user.email,
 state,
 club: selected ?? null,
 assets,
 teams: teamRows.map((t) => ({ id: t.id, name: t.name, slug: t.slug, ageGroup: t.ageGroup, status: t.status })),
 invitations: inviteRows.map((i) => ({ id: i.id, email: i.invitedEmail, intendedRole: i.intendedRole, status: i.invitationStatus })),
 };
}
