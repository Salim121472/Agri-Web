import { useMemo } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetSuppliersQuery } from "@/redux/services/suppliersApi";
import type { ApiSupplier } from "@/types/suppliers";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_SUPPLIERS: ApiSupplier[] = [];

/**
 * Suppliers (Module 8) from GET /api/suppliers, for roles with "suppliers.view".
 * Every supplier comes with the totals the API calculated (purchases, payable, products supplied).
 * `apiIds` holds the ids of these suppliers.
 */
export function useSupplierList() {
  const { status, session, can } = useAuthSession();

  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("suppliers.view");
  const query = useGetSuppliersQuery(undefined, { skip: !canLoad });
  const suppliers = canLoad ? (query.data ?? NO_SUPPLIERS) : NO_SUPPLIERS;

  return useMemo(
    () => ({
      suppliers,
      apiIds: new Set(suppliers.map((supplier) => supplier.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    }),
    [suppliers, status, canLoad, query.isLoading]
  );
}