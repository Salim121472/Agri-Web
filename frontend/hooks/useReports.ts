import { useMemo } from "react";

import { getSaleTotal } from "@/data/sales/sales";
import { returnStore } from "@/data/returns/returns";
import { expenseStore } from "@/data/expenses/expenses";
import { todayISO } from "@/data/inventory/ledger";
import type { ReportSources } from "@/data/reports/reportDetails";
import type { TrendPoint } from "@/types/charts";
import { useLocalStore } from "@/hooks/useLocalStore";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSaleList } from "@/hooks/useSaleList";
import { useCreditEntries } from "@/hooks/useCreditEntries";
import { useProducts } from "@/hooks/useProducts";
import { useInventory } from "@/hooks/useInventory";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useCustomers } from "@/hooks/useBusinessData";

/** Every record the reports are built from. Updates when any of them changes. */
export function useReportSources(): ReportSources {
  const { sales } = useSaleList();
  const returns = useLocalStore(returnStore);
  const { purchases } = usePurchaseList();
  const creditEntries = useCreditEntries();
  const expenses = useLocalStore(expenseStore);
  const products = useProducts();
  const inventory = useInventory();
  const suppliers = useSuppliers();
  const customers = useCustomers();

  return useMemo(
    () => ({ sales, returns, products, inventory, purchases, suppliers, customers, creditEntries, expenses }),
    [sales, returns, products, inventory, purchases, suppliers, customers, creditEntries, expenses]
  );
}

/** Net sales per day (completed sales − approved customer returns) for the last `days` days, oldest first. */
export function useSalesTrend(days = 14): TrendPoint[] {
  const { sales } = useSaleList();
  const returns = useLocalStore(returnStore);

  return useMemo(() => {
    const today = todayISO();

    return Array.from({ length: days }, (_, index) => {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - (days - 1 - index));
      const day = date.toISOString().slice(0, 10);

      const sold = sales
        .filter((sale) => sale.status === "Completed" && sale.date === day)
        .reduce((total, sale) => total + getSaleTotal(sale), 0);
      const returned = returns
        .filter((record) => record.type === "Customer return" && record.status === "Completed" && (record.completedAt ?? record.createdAt) === day)
        .reduce((total, record) => total + record.value, 0);

      return {
        day: date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }),
        amount: sold - returned,
      };
    });
  }, [sales, returns, days]);
}