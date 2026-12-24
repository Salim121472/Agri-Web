/*
 * Audit log (Module 19). The backend writes and keeps the entries:
 * see hooks/useAuditLogs.ts and redux/services/auditLogsApi.ts.
 */

export type AuditLogResult = "Success" | "Blocked" | "Failed";

export const auditLogResults: AuditLogResult[] = ["Success", "Blocked", "Failed"];

export type AuditLog = {
  id: string;
  /** Display time, e.g. "07 Oct 01:18". */
  time: string;
  /** Local date and time (YYYY-MM-DDTHH:mm), in the shop's time zone. */
  at: string;
  user: string;
  event: string;
  details: string;
  result: AuditLogResult;
};

/**
 * @deprecated Does nothing. The backend now records every sensitive action by itself.
 * Kept so the screens that still call it do not have to change.
 */
export function logAudit(...entry: [user: string, event: string, details: string, result?: AuditLogResult]) {
  void entry;
}