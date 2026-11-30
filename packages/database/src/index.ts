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
  resolvePermissions,
  hasPermission,
  requirePermission,
  getMembershipRoles,
  isPlatformAdmin,
  grantRole,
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
export { writeAuditLog } from "./audit.js";
export type { AuditEntry, Tx, AuditDb } from "./audit.js";
export * from "./schema/index.js";
