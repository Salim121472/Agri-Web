import type { SecurityEventType } from '../generated/prisma/enums';
import type { AuditResult } from './dto/audit-logs.dto';

/**
 * Module 19 — how account events (SecurityEvent, Modules 1 and 2) are shown in the audit log.
 * STAFF_UPDATED is left out: the audit log saves "Staff details changed" with the old and new values.
 */
export const SECURITY_EVENT_LABELS: Record<Exclude<SecurityEventType, 'STAFF_UPDATED'>, [event: string, result: AuditResult]> = {
  OWNER_REGISTERED: ['Owner registered', 'Success'],
  EMAIL_VERIFIED: ['Email verified', 'Success'],
  LOGIN_SUCCESS: ['Login', 'Success'],
  LOGIN_FAILED: ['Failed login', 'Failed'],
  LOGIN_BLOCKED: ['Login blocked', 'Blocked'],
  ACCOUNT_LOCKED: ['Account locked', 'Blocked'],
  MFA_CHALLENGE_FAILED: ['Wrong MFA code', 'Failed'],
  LOGOUT: ['Logout', 'Success'],
  REFRESH_TOKEN_REUSED: ['Old sign-in token used again', 'Blocked'],
  PASSWORD_RESET_REQUESTED: ['Password reset requested', 'Success'],
  PASSWORD_RESET: ['Password reset', 'Success'],
  PASSWORD_CHANGED: ['Password changed', 'Success'],
  MFA_ENABLED: ['MFA turned on', 'Success'],
  MFA_DISABLED: ['MFA turned off', 'Success'],
  MFA_RECOVERY_CODE_USED: ['MFA recovery code used', 'Success'],
  MFA_RECOVERY_CODES_REGENERATED: ['MFA recovery codes renewed', 'Success'],
  SESSION_REVOKED: ['Session ended', 'Success'],
  ALL_SESSIONS_REVOKED: ['Staff sessions ended', 'Success'],
  STAFF_INVITED: ['Staff invited', 'Success'],
  INVITATION_ACCEPTED: ['Invitation accepted', 'Success'],
  ROLE_CHANGED: ['User role changed', 'Success'],
  STAFF_DISABLED: ['Staff account deactivated', 'Success'],
  STAFF_ENABLED: ['Staff account activated', 'Success'],
};