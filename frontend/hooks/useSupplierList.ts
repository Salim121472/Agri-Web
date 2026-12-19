import { useMemo } from "react";

import { supplierStore, type Supplier } from "@/data/suppliers/suppliers";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetSuppliersQuery } from "@/redux/services/suppliersApi";
import type { ApiSupplier } from "@/types/suppliers";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_SUPPLIERS: ApiSupplier[] = [];

/**
 * Supplier records (without totals).
 * Suppliers saved in the database come from GET /api/suppliers (Module 8) for roles with
 * "suppliers.view". The browser-saved suppliers are still added after them, because
 * the old browser purchases, payments and returns (demo data) point to them.
 * `apiIds` tells which suppliers are in the database (saved with the API).
 * `apiPayables` is the payable the API calculated (opening + unpaid invoices − supplier payments).
 */
export function useSupplierList() {
  const local = useLocalStore(supplierStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("suppliers.view");

  const query = useGetSuppliersQuery(undefined, { skip: !canLoad });
  const apiSuppliers = query.data ?? NO_SUPPLIERS;

  return useMemo(() => {
    const fromApi: Supplier[] = apiSuppliers.map((supplier) => ({
      id: supplier.id,
      name: supplier.name,
      phone: supplier.phone,
      whatsapp: supplier.whatsapp,
      email: supplier.email,
      address: supplier.address,
      openingPayable: supplier.openingPayable,
      status: supplier.status,
    }));

    return {
      suppliers: [...fromApi, ...local],
      apiIds: new Set(fromApi.map((supplier) => supplier.id)),
      apiPayables: new Map(apiSuppliers.map((supplier) => [supplier.id, supplier.payable])),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiSuppliers, local, status, canLoad, query.isLoading]);
}