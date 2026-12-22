import { useMemo } from "react";

import { purchaseStore, type Purchase } from "@/data/purchases/purchases";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetPurchasesQuery } from "@/redux/services/purchasesApi";
import type { ApiPurchase } from "@/types/purchases";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PURCHASES: ApiPurchase[] = [];

/**
 * Purchases (Module 9).
 * Purchases saved in the database come from GET /api/purchases for roles with
 * "purchases.view". The browser-saved demo purchases are still added after them,
 * so nothing that was recorded before disappears.
 * `apiIds` tells which purchases are in the database (saved with the API).
 */
export function usePurchaseList() {
  const local = useLocalStore(purchaseStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("purchases.view");

  const query = useGetPurchasesQuery(undefined, { skip: !canLoad });
  const apiPurchases = query.data ?? NO_PURCHASES;

  return useMemo(() => {
    // The same Purchase shape every screen already uses (data/purchases/purchases.ts).
    const fromApi: Purchase[] = apiPurchases.map((purchase) => ({
      id: purchase.id,
      purchaseNumber: purchase.purchaseNumber,
      supplierId: purchase.supplierId,
      invoiceDate: purchase.invoiceDate,
      supplierInvoice: purchase.supplierInvoice,
      status: purchase.status,
      items: purchase.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost,
        batchNumber: item.batchNumber,
        manufacturingDate: item.manufacturingDate,
        expiryDate: item.expiryDate,
      })),
      discount: purchase.discount,
      additionalCosts: purchase.additionalCosts,
      paidAmount: purchase.paidAmount,
      paymentMethod: purchase.paymentMethod,
      // Supplier payments and approved return credits (Module 14) both lower what is owed on the invoice.
      paidLater: purchase.paidLater + (purchase.returnCredit ?? 0),
      notes: purchase.notes,
      receivedDate: purchase.receivedDate,
    }));

    return {
      purchases: [...fromApi, ...local],
      apiIds: new Set(fromApi.map((purchase) => purchase.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiPurchases, local, status, canLoad, query.isLoading]);
}