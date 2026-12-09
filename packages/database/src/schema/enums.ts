import { pgEnum } from "drizzle-orm/pg-core";

/** Central account lifecycle — never a substitute for club membership status. */
export const accountStatusEnum = pgEnum("account_status", [
  "active",
  "suspended",
  "deactivated",
]);

/** Per-club membership lifecycle. */
export const membershipStatusEnum = pgEnum("membership_status", [
  "pending",
  "active",
  "rejected",
  "suspended",
  "inactive",
]);

export const membershipTypeEnum = pgEnum("membership_type", [
  "player",
  "parent",
  "staff",
  "fan",
  "general",
]);

export const clubStatusEnum = pgEnum("club_status", [
  "draft",
  "pending_verification",
  "active",
  "suspended",
  "archived",
]);

/** Role scope: platform roles apply globally, club roles attach to a membership. */
export const roleScopeEnum = pgEnum("role_scope", ["platform", "club"]);

export const teamStatusEnum = pgEnum("team_status", [
  "active",
  "inactive",
  "archived",
]);

export const teamMembershipStatusEnum = pgEnum("team_membership_status", [
  "active",
  "inactive",
  "left",
]);

export const playerProfileStatusEnum = pgEnum("player_profile_status", [
  "active",
  "inactive",
  "archived",
]);

export const guardianVerificationStatusEnum = pgEnum(
  "guardian_verification_status",
  ["pending", "verified", "rejected", "revoked"],
);

export const invitationStatusEnum = pgEnum("invitation_status", [
  "pending",
  "accepted",
  "revoked",
  "expired",
]);

export const registrationTypeEnum = pgEnum("registration_type", [
  "player",
  "parent",
  "fan",
  "general",
]);

export const registrationApplicationStatusEnum = pgEnum(
  "registration_application_status",
  ["pending", "approved", "rejected", "cancelled"],
);

export const seasonStatusEnum = pgEnum("season_status", [
  "upcoming",
  "active",
  "completed",
  "archived",
]);

export const fixtureStatusEnum = pgEnum("fixture_status", [
  "scheduled",
  "rescheduled",
  "in_progress",
  "completed",
  "cancelled",
  "postponed",
]);

export const venueStatusEnum = pgEnum("venue_status", [
  "active",
  "inactive",
  "archived",
]);

export const trainingSessionStatusEnum = pgEnum("training_session_status", [
  "scheduled",
  "completed",
  "cancelled",
]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "present",
  "absent",
  "late",
  "excused",
]);

export const invoiceStatusEnum = pgEnum("invoice_status", [
  "draft",
  "issued",
  "partially_paid",
  "paid",
  "overdue",
  "cancelled",
  "refunded",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "pending",
  "processing",
  "confirmed",
  "failed",
  "refunded",
  "manually_verified",
]);

export const paymentMethodEnum = pgEnum("payment_method", [
  "stripe",
  "manual_bank_transfer",
  "manual_cash",
  "manual_other",
]);

export const refundStatusEnum = pgEnum("refund_status", [
  "pending",
  "completed",
  "failed",
  "cancelled",
]);

export const notificationChannelEnum = pgEnum("notification_channel", [
  "email",
  "in_app",
]);

export const notificationStatusEnum = pgEnum("notification_status", [
  "queued",
  "sent",
  "delivered",
  "failed",
  "read",
]);

export const emailDeliveryStatusEnum = pgEnum("email_delivery_status", [
  "queued",
  "sent",
  "delivered",
  "bounced",
  "failed",
]);

export const websitePublicationStatusEnum = pgEnum(
  "website_publication_status",
  ["draft", "published", "unpublished"],
);

export const domainVerificationStatusEnum = pgEnum(
  "domain_verification_status",
  ["pending", "verified", "failed"],
);

export const mediaVisibilityEnum = pgEnum("media_visibility", [
  "public",
  "club",
  "private",
]);

export const competitionStatusEnum = pgEnum("competition_status", [
  "draft",
  "active",
  "completed",
  "archived",
]);

/** A player's availability response to a fixture. */
export const rsvpStatusEnum = pgEnum("rsvp_status", [
  "pending",
  "available",
  "unavailable",
  "tentative",
]);

export const injurySeverityEnum = pgEnum("injury_severity", [
  "minor",
  "moderate",
  "serious",
]);

/** Injury lifecycle — medical staff close rows with `cleared`. */
export const injuryStatusEnum = pgEnum("injury_status", [
  "active",
  "recovering",
  "cleared",
]);
