import { useMemo } from "react";

import type { Sale } from "@/data/sales/sales";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetSaleQuery, useGetSalesQuery } from "@/redux/services/salesApi";
import type { ApiSale, SaleListQuery } from "@/types/sales";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_SALES: ApiSale[] = [];

/** The Sale shape every screen already uses (data/sales/sales.ts). */
function toSale(sale: ApiSale): Sale {
  return {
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
  };
}

/**
 * Sales (Module 11) from GET /api/sales, newest first, for roles with "pos.use".
 * `filters` (search, status, limit) are applied by the API, over the whole sales history.
 * `apiIds` holds the ids of these sales.
 */
export function useSaleList(filters?: SaleListQuery) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("pos.use");

  const query = useGetSalesQuery(filters, { skip: !canLoad });
  const apiSales = canLoad ? (query.data ?? NO_SALES) : NO_SALES;

  return useMemo(
    () => ({
      sales: apiSales.map(toSale),
      apiIds: new Set(apiSales.map((sale) => sale.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
      isFetching: query.isFetching,
      error: query.error,
    }),
    [apiSales, status, canLoad, query.isLoading, query.isFetching, query.error]
  );
}

/** One sale from GET /api/sales/:id, however old it is. */
export function useSale(saleId: string) {
  const { status, session, can } = useAuthSession();
  const canLoad = Boolean(saleId) && status === "signed-in" && session?.mfaEnabled === true && can("pos.use");
  const { currentData, isFetching } = useGetSaleQuery(saleId, { skip: !canLoad });

  return {
    sale: useMemo(() => (currentData ? toSale(currentData) : undefined), [currentData]),
    isLoading: status === "loading" || (canLoad && isFetching && !currentData),
  };
}