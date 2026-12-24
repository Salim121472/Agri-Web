import { useAuthSession } from "@/hooks/useAuthSession";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useGetDashboardQuery } from "@/redux/services/dashboardApi";

/**
 * Customers with their totals: purchases, number of sales, last purchase, balance and next due date.
 * The API calculates them from every sale and the credit ledger, so they are right for every role.
 */
export function useCustomers() {
  return useCustomerList().customers;
}

/**
 * Dashboard figures (Module 16), calculated by the API from real records: GET /api/dashboard.
 * Every dashboard card calls this hook, but RTK Query sends the request only once.
 * The figures load again each time the dashboard opens, so sales made at another counter show too.
 * Roles without "reports.financial" get stock alerts only; the page hides the other cards from them.
 */
export function useDashboardMetrics() {
  const { status, session } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true;
  const query = useGetDashboardQuery(undefined, { skip: !canLoad, refetchOnMountOrArgChange: true });

  const stock = query.data?.stock;
  const financial = query.data?.financial;

  return {
    isLoading: !query.data && !query.error,
    error: query.data ? undefined : query.error,

    lowStock: stock?.lowStockCount ?? 0,
    expiring: stock?.expiring ?? [],
    /** Longest expiry alert window in Settings (Module 24). Undefined until it arrives. */
    expiryWindowDays: stock?.expiryWindowDays,

    salesToday: financial?.salesToday ?? 0,
    profitToday: financial?.grossProfitToday ?? 0,
    unitsToday: financial?.unitsToday ?? 0,
    saleCountToday: financial?.saleCountToday ?? 0,
    receivables: financial?.receivables ?? 0,
    overdueCustomers: financial?.overdueCustomers ?? 0,
    payables: financial?.payables ?? 0,
    trend: financial?.trend ?? [],
    weekTotal: financial?.weekTotal ?? 0,
    recentSales: financial?.recentSales ?? [],
    topProducts: financial?.topProducts ?? [],
  };
}