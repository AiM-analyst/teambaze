/**
 * @teambaze/shared-types — cross-package TypeScript types.
 * Strict mode. No runtime dependencies.
 */

export type ClubId = string;
export type UserId = string;
export type SeasonId = string;

export type ClubRole =
  | "owner"
  | "admin"
  | "coach"
  | "manager"
  | "player"
  | "parent"
  | "member"
  | "viewer";

export interface Club {
  id: ClubId;
  name: string;
  slug: string;
  sport: string; // e.g. "cricket" initially
  createdAt: string;
}

export interface ClubMembership {
  userId: UserId;
  clubId: ClubId;
  roles: ClubRole[];
}

export interface Season {
  id: SeasonId;
  clubId: ClubId;
  name: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export type PaymentCategory =
  | "membership_dues"
  | "matchday_contributions"
  | "sponsorships"
  | "fundraising_donations"
  | "merchandise_other_income"
  | "club_operations"
  | "travel_logistics"
  | "events_welfare"
  | "equipment_facilities";

export type PaymentStatus =
  | "pending"
  | "confirmed"
  | "failed"
  | "refunded"
  | "manually_verified";

export type WebsiteBlockType =
  | "hero"
  | "club_intro"
  | "fixtures"
  | "teams_squads"
  | "news"
  | "gallery"
  | "sponsors"
  | "membership_cta"
  | "contact"
  | "footer";
