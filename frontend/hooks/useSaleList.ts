import { useMemo } from "react";

import { saleStore, type Sale } from "@/data/sales/sales";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetSalesQuery } from "@/redux/services/salesApi";
import type { ApiSale } from "@/types/sales";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_SALES: ApiSale[] = [];

/**
 * Sales (Module 11).
 * Sales saved in the database come from GET /api/sales for roles with "pos.use".
 * The browser-saved demo sales are still added after them, so nothing that was
 * recorded before disappears.
 * `apiIds` tells which sales are in the database (saved with the API).
 */
export function useSaleList() {
  const local = useLocalStore(saleStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("pos.use");

  const query = useGetSalesQuery(undefined, { skip: !canLoad });
  const apiSales = query.data ?? NO_SALES;

  return useMemo(() => {
    // The same Sale shape every screen already uses (data/sales/sales.ts).
    const fromApi: Sale[] = apiSales.map((sale) => ({
      id: sale.id,
      invoiceNumber: sale.invoiceNumber,
      date: sale.date,
      time: sale.time,
      customerId: sale.customerId,
      customerName: sale.customerName,
      items: sale.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        allocations: item.allocations.map((part) => ({
          batchId: part.batchId,
          batchNumber: part.batchNumber,
          quantity: part.quantity,
          // Roles without "products.cost" do not receive the cost.
          unitCost: part.unitCost ?? 0,
        })),
      })),
      discount: sale.discount,
      // Sales of delivered online orders (Module 23).
      deliveryFee: sale.deliveryFee,
      orderNumber: sale.orderNumber,
      paymentMethod: sale.paymentMethod,
      paidAmount: sale.paidAmount,
      dueDate: sale.dueDate,
      status: sale.status,
      cashier: sale.cashier ?? "Unknown",
      cancelledAt: sale.cancelledAt?.slice(0, 10),
      cancelledBy: sale.cancelledBy,
      cancelReason: sale.cancelReason,
    }));

    return {
      sales: [...fromApi, ...local],
      apiIds: new Set(fromApi.map((sale) => sale.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiSales, local, status, canLoad, query.isLoading]);
}