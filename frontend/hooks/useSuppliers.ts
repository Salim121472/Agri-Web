import { useMemo } from "react";

import { useSupplierList } from "@/hooks/useSupplierList";

/**
 * Suppliers with their totals: number of purchases, total purchases, payable, last purchase and
 * products supplied. The API calculates them from every received purchase, supplier payment and
 * approved supplier return, so they are right for every role.
 */
export function useSuppliers() {
  const { suppliers } = useSupplierList();

  return useMemo(
    // Paid more than owed: nothing is payable.
    () => suppliers.map((supplier) => ({ ...supplier, payable: Math.max(0, supplier.payable) })),
    [suppliers]
  );
}