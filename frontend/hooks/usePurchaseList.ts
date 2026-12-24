import { useMemo } from "react";

import type { Purchase } from "@/data/purchases/purchases";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetPurchasesQuery } from "@/redux/services/purchasesApi";
import type { ApiPurchase } from "@/types/purchases";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PURCHASES: ApiPurchase[] = [];

/**
 * Purchases (Module 9) from GET /api/purchases, for roles with "purchases.view".
 * `apiIds` holds the ids of these purchases.
 */
export function usePurchaseList() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("purchases.view");

  const query = useGetPurchasesQuery(undefined, { skip: !canLoad });
  const apiPurchases = canLoad ? (query.data ?? NO_PURCHASES) : NO_PURCHASES;

  return useMemo(() => {
    // The same Purchase shape every screen already uses (data/purchases/purchases.ts).
    const purchases: Purchase[] = apiPurchases.map((purchase) => ({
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
      invoiceAttachmentUrl: purchase.invoiceAttachmentUrl,
      receivedDate: purchase.receivedDate,
    }));

    return {
      purchases,
      apiIds: new Set(purchases.map((purchase) => purchase.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiPurchases, status, canLoad, query.isLoading]);
}