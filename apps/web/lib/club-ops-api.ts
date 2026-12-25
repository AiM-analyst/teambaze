/**
 * Client-safe typed access to the club operations APIs (teams, fixtures,
 * website, finance, guardians, member import).
 *
 * Every URL is built from the SERVER-PROVIDED clubId — a client never picks
 * a tenant. Errors are normalised by apiFetch so components can show an
 * honest message without echoing raw server bodies.
 */
import { apiFetch, type ApiResult } from "./member-api";

export type { ApiResult };

const base = (clubId: string, path: string) =>
  `/api/clubs/${encodeURIComponent(clubId)}${path}`;

/* ------------------------------- teams -------------------------------- */

export interface TeamSummary {
  id: string;
  name: string;
  slug: string;
  ageGroup: string | null;
  description: string | null;
  status: string;
  playerCount: number;
  coachCount: number;
}

export interface RosterEntry {
  teamMembershipId: string;
  userId: string;
  name: string;
  email: string;
  membershipType: string;
  jerseyNumber: number | null;
  joinedAt: string;
}

export interface AssignableMember {
  userId: string;
  name: string;
  email: string;
  membershipType: string;
}

export const teamApi = {
  list: (clubId: string) =>
    apiFetch<{ ok: true; teams: TeamSummary[] }>(base(clubId, "/teams")),

  detail: (clubId: string, teamId: string) =>
    apiFetch<{ ok: true; roster: RosterEntry[]; assignable: AssignableMember[] }>(
      base(clubId, `/teams/${encodeURIComponent(teamId)}`),
    ),

  create: (clubId: string, input: { name: string; ageGroup?: string }) =>
    apiFetch<{ ok: true; team: { id: string } }>(base(clubId, "/teams"), {
      method: "POST",
      body: JSON.stringify(input),
    }),

  update: (
    clubId: string,
    teamId: string,
    input: { name?: string; ageGroup?: string | null; status?: string; description?: string | null },
  ) =>
    apiFetch<{ ok: true }>(base(clubId, `/teams/${encodeURIComponent(teamId)}`), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  addMember: (
    clubId: string,
    teamId: string,
    input: { userId: string; membershipType?: string; jerseyNumber?: number | null },
  ) =>
    apiFetch<{ ok: true; teamMembershipId: string }>(
      base(clubId, `/teams/${encodeURIComponent(teamId)}/members`),
      { method: "POST", body: JSON.stringify(input) },
    ),

  removeMember: (clubId: string, teamId: string, userId: string) =>
    apiFetch<{ ok: true }>(
      base(clubId, `/teams/${encodeURIComponent(teamId)}/members?userId=${encodeURIComponent(userId)}`),
      { method: "DELETE" },
    ),
};

export interface TrainingSessionSummary {
  id: string;
  teamId: string | null;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  sessionStatus: string;
}

export const trainingApi = {
  list: (clubId: string, teamId?: string) =>
    apiFetch<{ ok: true; sessions: TrainingSessionSummary[] }>(
      base(clubId, `/training${teamId ? `?teamId=${encodeURIComponent(teamId)}` : ""}`),
    ),
};

export interface TeamAvailabilityFixture {
  id: string;
  title: string;
  scheduledAt: string | null;
  status: string;
  responses: Array<{ userId: string; response: string }>;
}

export const teamAvailabilityApi = {
  list: (clubId: string, teamId: string) =>
    apiFetch<{ ok: true; players: Array<{ userId: string; name: string; email: string }>; fixtures: TeamAvailabilityFixture[] }>(
      base(clubId, `/teams/${encodeURIComponent(teamId)}/availability`),
    ),
};

export const teamExportApi = {
  downloadUrl: (clubId: string, teamId: string, format: "csv" | "json" = "csv") =>
    base(clubId, `/teams/${encodeURIComponent(teamId)}/export?format=${format}`),
};

/* ------------------------------ fixtures ------------------------------ */

export interface Fixture {
  id: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeTeamName: string | null;
  awayTeamName: string | null;
  opponentName: string | null;
  sport: string | null;
  scorecardPublished: boolean;
  venueName: string | null;
  seasonName: string | null;
  scheduledAt: string | null;
  fixtureStatus: string;
  homeScore: string | null;
  awayScore: string | null;
  resultSummary: string | null;
}

export interface SeasonSummary {
  id: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  status: string;
}

export interface VenueSummary {
  id: string;
  name: string;
  address: string | null;
}

export const seasonApi = {
  list: (clubId: string) => apiFetch<{ ok: true; seasons: SeasonSummary[] }>(base(clubId, "/seasons")),
  update: (clubId: string, seasonId: string, input: { name?: string; start?: string; end?: string; status?: string }) =>
    apiFetch<{ ok: true; seasonId: string }>(base(clubId, `/seasons/${encodeURIComponent(seasonId)}`), {
      method: "PATCH", body: JSON.stringify(input),
    }),
  remove: (clubId: string, seasonId: string) =>
    apiFetch<{ ok: true; seasonId: string }>(base(clubId, `/seasons/${encodeURIComponent(seasonId)}`), {
      method: "DELETE",
    }),
};

export const venueApi = {
  list: (clubId: string) => apiFetch<{ ok: true; venues: VenueSummary[]; homeVenueId: string | null }>(base(clubId, "/venues")),
};

export const fixtureApi = {
  list: (clubId: string) =>
    apiFetch<{ ok: true; fixtures: Fixture[] }>(base(clubId, "/fixtures")),

  create: (
    clubId: string,
    input: {
      homeTeamId?: string | null;
      awayTeamId?: string | null;
      opponentName?: string | null;
      scheduledAt?: string | null;
      fixtureStatus?: string;
      venueId?: string | null;
      seasonId?: string | null;
    },
  ) =>
    apiFetch<{ ok: true; fixtureId: string }>(base(clubId, "/fixtures"), {
      method: "POST",
      body: JSON.stringify(input),
    }),

  update: (
    clubId: string,
    fixtureId: string,
    input: {
      opponentName?: string | null;
      scheduledAt?: string | null;
      fixtureStatus?: string;
      homeScore?: string | null;
      awayScore?: string | null;
      resultSummary?: string | null;
    },
  ) =>
    apiFetch<{ ok: true }>(base(clubId, `/fixtures/${encodeURIComponent(fixtureId)}`), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  remove: (clubId: string, fixtureId: string) =>
    apiFetch<{ ok: true; fixtureId: string }>(base(clubId, `/fixtures/${encodeURIComponent(fixtureId)}`), {
      method: "DELETE",
    }),

  importPlayCricketSeason: (clubId: string, seasonId: string) =>
    apiFetch<{ ok: true; imported: number; skipped: number; total: number }>(
      base(clubId, "/integrations/playcricket/fixtures"),
      { method: "POST", body: JSON.stringify({ seasonId }) },
    ),
};

/* ------------------------------- website ------------------------------ */

export interface BlockItem {
  label?: string;
  value?: string;
  url?: string;
  alt?: string;
}

export interface ContentBlock {
  kind: string;
  text?: string;
  level?: 2 | 3;
  url?: string;
  alt?: string;
  caption?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  align?: "left" | "center" | "right";
  items?: BlockItem[];
}

export interface WebsiteTheme {
  primaryColour?: string;
  secondaryColour?: string;
  accentColour?: string;
  headerStyle?: "classic" | "compact" | "minimal";
  headerAlignment?: "left" | "center" | "right";
  headerBackgroundColour?: string;
  headerTextColour?: string;
  headerTitle?: string;
  headerTagline?: string;
  headerShowUtility?: boolean;
  headerShowNavigation?: boolean;
  headerShowJoin?: boolean;
  headerLogoShape?: "square" | "rounded" | "circle";
  headerLinks?: WebsiteHeaderLink[];
  headerSponsors?: WebsiteSponsor[];
  footerAffiliations?: WebsiteAffiliation[];
  leagueBanner?: WebsiteLeagueBanner | null;
  homepageTemplate?: "editorial" | "classic";
  homepageModules?: WebsiteHomepageModules;
  fontFamily?: string;
  layoutWidth?: "narrow" | "standard" | "wide";
  showPoweredBy?: boolean;
}

export interface WebsiteHomepageModules {
  featuredContent: boolean;
  mainContent: boolean;
  matches: boolean;
  leagueTable: boolean;
  events: boolean;
  photos: boolean;
  videos: boolean;
}

export interface WebsiteHeaderLink {
  label: string;
  url: string;
  newWindow?: boolean;
}

export interface WebsiteSponsor {
  name: string;
  type?: string;
  description?: string;
  url?: string;
  imageUrl?: string;
  active?: boolean;
}

export interface WebsiteAffiliation {
  name: string;
  imageUrl?: string;
  url?: string;
}

export interface WebsiteLeagueBanner {
  name: string;
  imageUrl: string;
  url?: string;
}

export interface WebsitePage {
  id: string;
  slug: string;
  title: string;
  published: boolean;
  isHome: boolean;
  showInNav: boolean;
  sortOrder: number;
  blocks: ContentBlock[];
}

export interface WebsiteState {
  websiteId: string;
  subdomain: string | null;
  publicationStatus: string;
  logoUrl: string | null;
  theme: WebsiteTheme;
  pages: WebsitePage[];
}

export interface WebsiteArticleDraft {
  title: string;
  summary: string;
  body: string;
}

export interface WebsiteArticle extends WebsiteArticleDraft {
  id: string;
  slug: string;
  publishedAt: string | null;
}

export interface WebsiteEnquiry {
  id: string;
  name: string;
  email: string;
  message: string;
  handledAt: string | null;
  createdAt: string;
}

export const websiteApi = {
  applyTemplate: (clubId: string, templateKey: string) =>
    apiFetch<{ ok: true; created: number; skipped: number; firstPageId: string | null }>(
      base(clubId, "/website/templates"),
      { method: "POST", body: JSON.stringify({ templateKey }) },
    ),
  importPlayCricketSeason: (clubId: string, seasonId: string) =>
    apiFetch<{ ok: true; imported: number; skipped: number; total: number }>(
      base(clubId, "/integrations/playcricket/fixtures"),
      { method: "POST", body: JSON.stringify({ seasonId }) },
    ),

  listArticles: (clubId: string) =>
    apiFetch<{ articles: WebsiteArticle[] }>(base(clubId, "/website/articles")),

  createArticle: (clubId: string, content: WebsiteArticleDraft) =>
    apiFetch<{ article: WebsiteArticle }>(base(clubId, "/website/articles"), {
      method: "POST", body: JSON.stringify(content),
    }),

  updateArticle: (clubId: string, articleId: string, change:
    | ({ action: "save" } & WebsiteArticleDraft)
    | { action: "publish" | "unpublish" }) =>
    apiFetch<{ article: WebsiteArticle }>(base(clubId, "/website/articles"), {
      method: "PATCH", body: JSON.stringify({ articleId, ...change }),
    }),

  listEnquiries: (clubId: string) =>
    apiFetch<{ enquiries: WebsiteEnquiry[] }>(base(clubId, "/website/enquiries")),

  setEnquiryHandled: (clubId: string, enquiryId: string, handled: boolean) =>
    apiFetch<{ enquiry: WebsiteEnquiry }>(base(clubId, "/website/enquiries"), {
      method: "PATCH",
      body: JSON.stringify({ enquiryId, handled }),
    }),

  get: (clubId: string) =>
    apiFetch<{ ok: true; website: WebsiteState }>(base(clubId, "/website")),

  publishSite: (clubId: string) =>
    apiFetch<{ ok: true }>(base(clubId, "/website"), { method: "POST" }),

  unpublishSite: (clubId: string) =>
    apiFetch<{ ok: true }>(base(clubId, "/website"), {
      method: "PATCH", body: JSON.stringify({ published: false }),
    }),

  createPage: (clubId: string, input: { title: string }) =>
    apiFetch<{ ok: true; pageId: string }>(base(clubId, "/website/pages"), {
      method: "POST",
      body: JSON.stringify(input),
    }),

  savePage: (
    clubId: string,
    pageId: string,
    input: { title?: string; blocks?: ContentBlock[] },
  ) =>
    apiFetch<{ ok: true }>(base(clubId, `/website/pages/${encodeURIComponent(pageId)}`), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  updatePage: (
    clubId: string,
    pageId: string,
    input: {
      title?: string;
      slug?: string;
      isHome?: boolean;
      showInNav?: boolean;
      sortOrder?: number;
      move?: "up" | "down";
    },
  ) =>
    apiFetch<{ ok: true }>(base(clubId, `/website/pages/${encodeURIComponent(pageId)}`), {
      method: "PATCH",
      body: JSON.stringify(input),
    }),

  deletePage: (clubId: string, pageId: string) =>
    apiFetch<{ ok: true }>(base(clubId, `/website/pages/${encodeURIComponent(pageId)}`), {
      method: "DELETE",
    }),

  duplicatePage: (clubId: string, pageId: string) =>
    apiFetch<{ ok: true; pageId: string }>(
      base(clubId, `/website/pages/${encodeURIComponent(pageId)}/duplicate`),
      { method: "POST" },
    ),

  saveTheme: (clubId: string, theme: WebsiteTheme) =>
    apiFetch<{ ok: true; theme: WebsiteTheme }>(base(clubId, "/website/theme"), {
      method: "PUT",
      body: JSON.stringify(theme),
    }),

  setPublished: (clubId: string, pageId: string, published: boolean) =>
    apiFetch<{ ok: true }>(base(clubId, `/website/pages/${encodeURIComponent(pageId)}`), {
      method: "PATCH",
      body: JSON.stringify({ published }),
    }),
};

/* ------------------------------- finance ------------------------------ */

export interface Invoice {
  reason: string | null;
  id: string;
  invoiceNumber: string;
  billedUserId: string | null;
  billedName: string | null;
  currency: string;
  amountDue: number;
  amountPaid: number;
  status: string;
  issuedAt: string | null;
  dueAt: string | null;
  createdAt: string;
}

export interface Payment {
  reason: string | null;
  id: string;
  amount: number;
  currency: string;
  method: string;
  status: string;
  providerReference: string | null;
  receivedAt: string | null;
  createdAt: string;
  payerName: string | null;
}

export interface BillableMember {
  userId: string;
  name: string;
  email: string;
}

export interface StripeConnection {
  provider: string;
  status: string;
  publishableKey: string | null;
  providerAccountId: string | null;
  providerAccountName: string | null;
  livemode: boolean;
  hasWebhookSecret: boolean;
  lastVerifiedAt: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

export interface StripeSyncResult {
  scanned: number;
  imported: number;
  skipped: number;
  linkedToInvoice: number;
  totalMinor: number;
  currency: string;
  sinceDays: number;
}

export const stripeApi = {
  get: (clubId: string) =>
    apiFetch<{ ok: true; connection: StripeConnection | null }>(
      base(clubId, "/finance/stripe"),
    ),

  connect: (
    clubId: string,
    input: { secretKey: string; publishableKey?: string; webhookSecret?: string },
  ) =>
    apiFetch<{ ok: true; connection: StripeConnection; keyHint: string }>(
      base(clubId, "/finance/stripe"),
      { method: "PUT", body: JSON.stringify(input) },
    ),

  disconnect: (clubId: string) =>
    apiFetch<{ ok: true }>(base(clubId, "/finance/stripe"), { method: "DELETE" }),

  sync: (clubId: string, sinceDays: number) =>
    apiFetch<{ ok: true } & StripeSyncResult>(base(clubId, "/finance/stripe/sync"), {
      method: "POST",
      body: JSON.stringify({ sinceDays }),
    }),
};

export const financeApi = {
  invoices: (clubId: string) =>
    apiFetch<{ ok: true; invoices: Invoice[]; members: BillableMember[] }>(
      base(clubId, "/finance/invoices"),
    ),

  createInvoice: (
    clubId: string,
    input: { reason: string; amountDue: number; billedUserId?: string | null; dueAt?: string | null },
  ) =>
    apiFetch<{ ok: true; invoiceId: string; invoiceNumber: string }>(
      base(clubId, "/finance/invoices"),
      { method: "POST", body: JSON.stringify(input) },
    ),

  payments: (clubId: string) =>
    apiFetch<{ ok: true; payments: Payment[] }>(base(clubId, "/finance/payments")),

  recordPayment: (
    clubId: string,
    input: {
      amount: number;
      method: string;
      invoiceId?: string | null;
      reason?: string | null;
      providerReference?: string | null;
    },
  ) =>
    apiFetch<{ ok: true; paymentId: string }>(base(clubId, "/finance/payments"), {
      method: "POST",
      body: JSON.stringify(input),
    }),
};

/* ------------------------------ guardians ----------------------------- */

export interface GuardianLink {
  id: string;
  parentUserId: string;
  parentName: string;
  parentEmail: string;
  childUserId: string;
  childName: string;
  childEmail: string;
  relationshipType: string;
  verificationStatus: string;
  verifiedAt: string | null;
  createdAt: string;
}

export const guardianApi = {
  list: (clubId: string) =>
    apiFetch<{ ok: true; links: GuardianLink[] }>(base(clubId, "/guardians")),

  link: (
    clubId: string,
    input: { parentUserId: string; childUserId: string; verify?: boolean },
  ) =>
    apiFetch<{ ok: true; linkId: string }>(base(clubId, "/guardians"), {
      method: "POST",
      body: JSON.stringify(input),
    }),

  revoke: (clubId: string, linkId: string) =>
    apiFetch<{ ok: true }>(
      base(clubId, `/guardians?linkId=${encodeURIComponent(linkId)}`),
      { method: "DELETE" },
    ),
};

/* --------------------------- member import ---------------------------- */

export interface ImportOutcome {
  line: number;
  email: string;
  status: "membership_created" | "invited" | "already_member" | "failed";
  message?: string;
  inviteToken?: string;
  team?: string | null;
}

export interface ImportResponse {
  ok: true;
  summary: {
    rows: number;
    created: number;
    invited: number;
    skipped: number;
    duplicatesInFile: number;
    invalidRows: number;
  };
  outcomes: ImportOutcome[];
  rowErrors: Array<{ line: number; message: string }>;
}

export const importApi = {
  run: (clubId: string, csv: string, inviteUnknown: boolean) =>
    apiFetch<ImportResponse>(base(clubId, "/members/import"), {
      method: "POST",
      body: JSON.stringify({ csv, inviteUnknown }),
    }),
};
