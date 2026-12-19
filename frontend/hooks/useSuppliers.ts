import { useMemo } from "react";

import { getSupplierSummary } from "@/data/suppliers/suppliers";
import { supplierPaymentStore } from "@/data/payments/supplierPayments";
import { returnStore } from "@/data/returns/returns";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useSupplierList } from "@/hooks/useSupplierList";
import { usePurchaseList } from "@/hooks/usePurchaseList";

/**
 * Suppliers with live totals, payables (after supplier-return credits) and products supplied.
 * Supplier records come from the API (Module 8), see useSupplierList. Purchases come from
 * the API too (Module 9), see usePurchaseList. Payments and returns are still the browser
 * records until Modules 13 and 14 are connected.
 */
export function useSuppliers() {
  const { suppliers } = useSupplierList();
  const { purchases } = usePurchaseList();
  const payments = useLocalStore(supplierPaymentStore);
  const returns = useLocalStore(returnStore);

  return useMemo(
    () =>
      suppliers.map((supplier) => ({
        ...supplier,
        ...getSupplierSummary(supplier, purchases, payments, returns),
      })),
    [suppliers, purchases, payments, returns]
  );
}