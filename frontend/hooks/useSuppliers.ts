import { useMemo } from "react";

import { getSupplierSummary } from "@/data/suppliers/suppliers";
import { useReturnList } from "@/hooks/useReturnList";
import { useSupplierList } from "@/hooks/useSupplierList";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSupplierPaymentList } from "@/hooks/useSupplierPaymentList";

/**
 * Suppliers with live totals, payables (after supplier-return credits) and products supplied.
 * Supplier records come from the API (Module 8), see useSupplierList. Purchases come from
 * the API too (Module 9), see usePurchaseList, and supplier payments (Module 13), see
 * useSupplierPaymentList, and supplier returns (Module 14), see useReturnList.
 *
 * Database suppliers use the payable the API calculated (opening + unpaid invoices − payments −
 * return credits), so it is right for every role, minus any old browser supplier-return credit.
 */
export function useSuppliers() {
  const { suppliers, apiPayables } = useSupplierList();
  const { purchases } = usePurchaseList();
  const { activePayments } = useSupplierPaymentList();
  const { returns, apiIds: returnApiIds } = useReturnList();

  return useMemo(
    () =>
      suppliers.map((supplier) => {
        const summary = getSupplierSummary(supplier, purchases, activePayments, returns);
        const apiPayable = apiPayables.get(supplier.id);
        if (apiPayable === undefined) return { ...supplier, ...summary };

        // The API payable already counts the returns saved in the database. Only old browser returns are left to take off.
        const returnCredit = returns
          .filter(
            (record) =>
              !returnApiIds.has(record.id) &&
              record.type === "Supplier return" &&
              record.status === "Completed" &&
              record.resolution === "Credit" &&
              record.partyId === supplier.id
          )
          .reduce((total, record) => total + record.value, 0);

        return { ...supplier, ...summary, payable: Math.max(0, apiPayable - returnCredit) };
      }),
    [suppliers, apiPayables, purchases, activePayments, returns, returnApiIds]
  );
}