import type { AuditLog, AuditLogResult } from "@/data/audit-logs/auditLogs";

/*
 * Module 19 API shapes (NestJS /api/audit-logs).
 * They match backend/src/audit-logs/audit-logs.service.ts and dto/audit-logs.dto.ts.
 */

/** One edited field, e.g. { field: "Selling price", from: 1300, to: 1350 }. */
export type AuditChange = {
  field: string;
  from: string | number | boolean | null;
  to: string | number | boolean | null;
};

/** The same AuditLog shape the screen uses, plus the record and the old/new values. */
export type ApiAuditLog = AuditLog & {
  entity: string;
  entityId: string | null;
  changes: AuditChange[];
  ipAddress: string | null;
  createdAt: string;
};

/** GET /api/audit-logs?... — all optional. */
export type AuditLogQuery = {
  search?: string;
  user?: string;
  event?: string;
  result?: AuditLogResult;
  /** YYYY-MM-DD */
  from?: string;
  to?: string;
  page?: number;
  /** At most 500. */
  limit?: number;
};

export type AuditLogResponse = {
  items: ApiAuditLog[];
  /** Entries that match the filters. */
  total: number;
  /** Every entry this user may see. */
  allEntries: number;
  page: number;
  limit: number;
  /** Choices for the User and Event filters. */
  users: string[];
  events: string[];
};