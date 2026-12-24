import { useMemo } from "react";

import { getCustomerBalance, getNextDueDate } from "@/data/credit-ledger/creditLedger";
import { getCashTransactions } from "@/data/payments/cashManagement";
import { getSaleTotal } from "@/data/sales/sales";
import { useSupplierList } from "@/hooks/useSupplierList";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useSaleList } from "@/hooks/useSaleList";
import { useCreditEntries } from "@/hooks/useCreditEntries";
import { useSupplierPaymentList } from "@/hooks/useSupplierPaymentList";
import { useReturnList } from "@/hooks/useReturnList";
import { useExpenseList } from "@/hooks/useExpenseList";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetDashboardQuery } from "@/redux/services/dashboardApi";

/** Customers with live totals from sales and the credit ledger. */
export function useCustomers() {
  // Customer records from the API (Module 10), then the browser-saved demo customers.
  const { customers, apiIds, apiDueDates } = useCustomerList();
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales } = useSaleList();
  // Credit ledger from the API (Module 12), then the browser ledger of demo customers.
  const entries = useCreditEntries();

  return useMemo(
    () =>
      customers.map((customer) => {
        const own = sales.filter((sale) => sale.customerId === customer.id && sale.status === "Completed");

        return {
          ...customer,
          totalPurchases: own.reduce((total, sale) => total + getSaleTotal(sale), 0),
          saleCount: own.length,
          lastPurchase: own.map((sale) => sale.date).sort().at(-1) ?? null,
          outstanding: getCustomerBalance(customer.id, entries),
          // Database customers: the due date the API calculated (unpaid credit sales only).
          nextDueDate: apiIds.has(customer.id) ? (apiDueDates.get(customer.id) ?? null) : getNextDueDate(customer.id, entries),
        };
      }),
    [customers, apiIds, apiDueDates, sales, entries]
  );
}

/** Every money record (in and out), built from the source documents. */
export function useCashTransactions() {
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales } = useSaleList();
  const creditEntries = useCreditEntries();
  const { customers } = useCustomerList();
  const { suppliers } = useSupplierList();
  // Supplier payments from the API (Module 13), then demo payments; reversed ones never moved money.
  const { activePayments: supplierPayments } = useSupplierPaymentList();
  const { purchases } = usePurchaseList();
  // Expenses from the API (Module 15); reversed ones are not in the list.
  const { expenses } = useExpenseList();
  // Returns from the API (Module 14), then the browser-saved demo returns.
  const { returns } = useReturnList();

  return useMemo(
    () =>
      getCashTransactions({
        sales,
        creditEntries,
        customerNames: new Map(customers.map((item) => [item.id, item.name])),
        supplierPayments,
        supplierNames: new Map(suppliers.map((item) => [item.id, item.name])),
        purchases,
        expenses,
        returns,
      }),
    [sales, creditEntries, customers, suppliers, supplierPayments, purchases, expenses, returns]
  );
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