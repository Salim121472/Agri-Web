import { authApi } from "@/redux/services/authApi";
import type { AuditLogQuery, AuditLogResponse } from "@/types/auditLogs";

/*
 * Module 19 — Audit Logs API (needs "audit.view": Owner, Manager).
 * injectEndpoints adds this to the same API as auth, so it shares the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Read only: the backend writes the entries by itself when an action succeeds.
 */
export const auditLogsApi = authApi.injectEndpoints({
  endpoints: (builder) => ({
    /** Filtered entries, newest first, with the choices for the User and Event filters. */
    getAuditLogs: builder.query<AuditLogResponse, AuditLogQuery>({
      query: (params) => ({ url: "/audit-logs", params }),
    }),
  }),
});

export const { useGetAuditLogsQuery } = auditLogsApi;