/**
 * @teambaze/database — central database layer.
 *
 * SERVER-SIDE ONLY. Never import from browser/client components.
 */
export { db, getDb, closeDb, checkConnection } from "./client.js";
export type { Db } from "./client.js";
export {
  requireActiveMembership,
  getActiveMembership,
  getUserClubIds,
} from "./tenant.js";
export type { TenantContext } from "./tenant.js";
export {
  getClubDashboardData,
  getUserClubs,
  getWorkspaceRoleNames,
} from "./club-dashboard.js";
export type {
  ClubDashboardData,
  ClubDashboardSummary,
  RecentRegistration,
  RecentActivity,
} from "./club-dashboard.js";
export {
  resolvePermissions,
  hasPermission,
  requirePermission,
  getMembershipRoles,
  isPlatformAdmin,
  grantRole,
  listAssignableClubRoles,
} from "./permissions.js";
export {
  createMembership,
  approveMembership,
  suspendMembership,
  reinstateMembership,
  setMembershipRoles,
  getMemberRecord,
  findUserByEmail,
  membershipPrefix,
  formatMembershipNumber,
  MEMBERSHIP_STATUS_VALUES,
  MEMBERSHIP_TYPE_VALUES,
  PROTECTED_CLUB_ROLES,
} from "./member-management.js";
export type {
  MembershipStatusValue,
  MembershipTypeValue,
  MembershipWriteResult,
  RolesWriteResult,
  MemberRecord,
} from "./member-management.js";
export {
  STAFF_ROLES,
  PARTICIPANT_ROLES,
  ADULT_AGE,
  isStaffRole,
  isParticipantRole,
  ageInYears,
  isJunior,
  checkRoleCompatibility,
  assignableRolesFor,
} from "./role-rules.js";
export type { RoleConflict, CompatibilityResult } from "./role-rules.js";
export { writeAuditLog } from "./audit.js";
export {
  TEAM_STATUS_VALUES,
  TEAM_MEMBERSHIP_TYPES,
  listClubTeams,
  getTeamRoster,
  listAssignableTeamMembers,
  updateClubTeam,
  assignTeamMember,
  removeTeamMember,
  listTeamsForUser,
} from "./team-management.js";
export type {
  TeamStatusValue,
  TeamMembershipTypeValue,
  TeamSummary,
  RosterEntry,
  TeamWriteResult,
  TeamPatch,
  RosterWriteResult,
} from "./team-management.js";
export {
  COACH_MEMBERSHIP_TYPE,
  listCoachSquads,
  isCoachOfSquad,
  listCoachFixtures,
  listCoachResults,
  listCoachTraining,
  listCoachAttendance,
  getCoachSquadRoster,
  getCoachDashboard,
  getCoachSessionRoll,
  getCoachReports,
  getCoachFixture,
  getCoachPlayerDetail,
} from "./coach-management.js";
export type {
  CoachSquad,
  CoachFixture,
  CoachFixtureDetail,
  CoachPlayerDetail,
  CoachTrainingSession,
  AttendanceRoll,
  CoachSquadRoster,
  CoachDashboardSummary,
  CoachSessionRoll,
  CoachSessionRollRow,
  CoachReportsSummary,
  CoachPerPlayerAttendance,
} from "./coach-management.js";
export {
  PLAYER_MEMBERSHIP_TYPE,
  getPlayerPortalSummary,
  getPlayerTrainingCalendar,
  getPlayerFixtureDetail,
  getPlayerAttendanceHistory,
  getPlayerNotices,
  getPlayerPayments,
  getPlayerPerformanceSummary,
  getPlayerFixtureRsvp,
  getPlayerStandings,
} from "./player-portal.js";
export type {
  PlayerTeam,
  PlayerFixture,
  PlayerTrainingSession,
  PlayerAttendanceSummary,
  PlayerFinanceSummary,
  PlayerNotice,
  PlayerPortalSummary,
  PlayerTrainingEntry,
  PlayerTrainingCalendar,
  PlayerFixtureDetail,
  PlayerAttendanceEntry,
  PlayerAttendanceHistory,
  PlayerInvoiceEntry,
  PlayerPaymentEntry,
  PlayerPaymentsSummary,
  PlayerPerfRow,
  PlayerInjuryStatus,
  PlayerPerformanceSummary,
  PlayerFixtureRsvp,
  PlayerStandingRow,
  PlayerStandings,
} from "./player-portal.js";
export {
  FIXTURE_STATUS_VALUES,
  listClubFixtures,
  createClubFixture,
  updateClubFixture,
  deleteClubFixture,
  automaticFixtureResult,
} from "./fixture-management.js";
export type {
  FixtureStatusValue,
  FixtureSummary,
  FixtureInput,
  FixtureWriteResult,
} from "./fixture-management.js";
export {
  WEBSITE_PUBLICATION_VALUES,
  BLOCK_KINDS,
  normaliseBlocks,
  slugifyPage,
  getOrCreateClubWebsite,
  getWebsiteState,
  createWebsitePage,
  applyWebsiteTemplate,
  saveWebsitePageDraft,
  setWebsitePagePublished,
  updateWebsitePageSettings,
  moveWebsitePage,
  deleteWebsitePage,
  duplicateWebsitePage,
  saveWebsiteTheme,
  normaliseTheme,
  publishClubWebsite,
  unpublishClubWebsite,
  getPublicSite,
  createWebsiteEnquiry,
  listWebsiteEnquiries,
  markEnquiryHandled,
} from "./website-management.js";
export type {
  WebsitePublicationValue,
  BlockKind,
  ContentBlock,
  WebsitePageSummary,
  WebsiteState,
  WebsiteTheme,
  WebsiteWriteResult,
  PageSettingsResult,
  PublicPage,
  PublicSite,
  EnquirySummary,
} from "./website-management.js";
export {
  MANUAL_PAYMENT_METHODS,
  listClubInvoices,
  listClubPayments,
  createClubInvoice,
  recordManualPayment,
  listBillableMembers,
} from "./finance-management.js";
export type {
  ManualPaymentMethod,
  InvoiceSummary,
  PaymentSummary,
  InvoiceInput,
  PaymentInput,
  InvoiceWriteResult,
  PaymentWriteResult,
} from "./finance-management.js";
export {
  getPaymentProvider,
  getSealedProviderSecret,
  savePaymentProvider,
  disconnectPaymentProvider,
  markProviderSynced,
  importStripeCharges,
} from "./payment-providers.js";
export { getClubIntegration, getClubIntegrationSecret, saveClubIntegration, disconnectClubIntegration } from "./club-integrations.js";
export type { ClubIntegrationSummary } from "./club-integrations.js";
export type {
  PaymentProviderSummary,
  SaveProviderInput,
  ImportableCharge,
  ImportResult,
} from "./payment-providers.js";
export {
  GUARDIAN_STATUS_VALUES,
  listGuardianLinks,
  linkGuardian,
  revokeGuardianLink,
  listChildrenForParent,
} from "./guardian-management.js";
export type {
  GuardianStatusValue,
  GuardianLink,
  GuardianWriteResult,
} from "./guardian-management.js";
export {
  ORGANISATION_TYPES,
  createClubWithOwner,
  isClubSlugTaken,
  savePreClubDraft,
  updateClubDraft,
  getOnboardingState,
  getOnboardingReview,
  createClubTeam,
  createClubInvitation,
  acceptClubInvitation,
  joinClubWithCode,
  completeOnboarding,
} from "./onboarding.js";
export type { OrganisationType, OnboardingResult } from "./onboarding.js";
export type { AuditEntry, Tx, AuditDb } from "./audit.js";
export * from "./schema/index.js";

export { WEBSITE_TEMPLATES } from "./website-templates.js";
export {
  createWebsiteArticle,
  getPublicWebsiteArticle,
  listPublicWebsiteArticles,
  listWebsiteArticles,
  updateWebsiteArticle,
} from "./website-articles.js";
export { AVAILABILITY_RESPONSES, listCoachFixtureAvailability, saveFixtureAvailability } from "./fixture-availability.js";
export { changeFixtureLineup, getCoachFixtureLineup, getPlayerFixtureLineup } from "./fixture-lineup.js";
export * from "./cricket-scorecard-content.js";
export { changeCricketScorecard, getCricketMatch, getCricketScorecard, getScorecardLineupDefaults } from "./cricket-scorecards.js";
