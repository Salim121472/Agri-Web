import { useMemo } from "react";

import { getSupplierSummary } from "@/data/suppliers/suppliers";
import { purchaseStore } from "@/data/purchases/purchases";
import { supplierPaymentStore } from "@/data/payments/supplierPayments";
import { returnStore } from "@/data/returns/returns";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useSupplierList } from "@/hooks/useSupplierList";

/**
 * Suppliers with live totals, payables (after supplier-return credits) and products supplied.
 * Supplier records come from the API (Module 8), see useSupplierList. Totals are still
 * calculated from the browser purchases, payments and returns until Modules 9, 13 and 14
 * are connected.
 */
export function useSuppliers() {
  const { suppliers } = useSupplierList();
  const purchases = useLocalStore(purchaseStore);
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