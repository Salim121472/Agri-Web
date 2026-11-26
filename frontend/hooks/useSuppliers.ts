import { useMemo } from "react";

import {
  supplierStore,
  getSupplierSummary,
} from "@/data/suppliers/suppliers";
import { purchaseStore } from "@/data/purchases/purchases";
import { supplierPaymentStore } from "@/data/payments/supplierPayments";
import { returnStore } from "@/data/returns/returns";
import { useLocalStore } from "@/hooks/useLocalStore";

/** Suppliers with live totals, payables (after supplier-return credits) and products supplied. */
export function useSuppliers() {
  const suppliers = useLocalStore(supplierStore);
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