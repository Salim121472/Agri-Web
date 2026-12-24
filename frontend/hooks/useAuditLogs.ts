import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetAuditLogsQuery } from "@/redux/services/auditLogsApi";
import type { AuditLogQuery } from "@/types/auditLogs";

/** The newest entries shown at once. Older ones are found with the filters, which search the whole log. */
const AUDIT_LOG_LIMIT = 500;

/**
 * Audit log (Module 19) from GET /api/audit-logs, for roles with "audit.view".
 * It loads again each time the page opens. While new filters load, the last answer stays on the screen.
 */
export function useAuditLogs(filters: AuditLogQuery) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("audit.view");

  const { data, error } = useGetAuditLogsQuery(
    { ...filters, limit: AUDIT_LOG_LIMIT },
    { skip: !canLoad, refetchOnMountOrArgChange: true }
  );

  return { log: data, error };
}