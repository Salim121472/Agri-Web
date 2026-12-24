import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetReportQuery, useGetSalesTrendQuery } from "@/redux/services/reportsApi";
import type { ReportQuery, ReportTrendPoint } from "@/types/reports";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_POINTS: ReportTrendPoint[] = [];

/**
 * One report (Module 17), calculated by the API from every record: GET /api/reports/:type.
 * It loads again each time the report opens. While new filters load, the last answer stays on the screen.
 */
export function useReport(query: ReportQuery) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("reports.view");
  const result = useGetReportQuery(query, { skip: !canLoad, refetchOnMountOrArgChange: true });

  return {
    // Never show the rows of another report.
    report: result.data?.type === query.type ? result.data : undefined,
    error: result.error,
  };
}

/** Net sales per day (completed sales − approved customer returns) for the last `days` days, oldest first. */
export function useSalesTrend(days = 14) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("reports.view");
  const { data } = useGetSalesTrendQuery(days, { skip: !canLoad, refetchOnMountOrArgChange: true });

  return data ?? NO_POINTS;
}