import { useMemo } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetCustomersQuery } from "@/redux/services/customersApi";
import type { ApiCustomer } from "@/types/customers";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_CUSTOMERS: ApiCustomer[] = [];

/**
 * Customers (Module 10) from GET /api/customers, for roles with "customers.view".
 * Every customer comes with the totals the API calculated (purchases, balance, next due date).
 * `apiIds` holds the ids of these customers.
 */
export function useCustomerList() {
  const { status, session, can } = useAuthSession();

  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("customers.view");
  const query = useGetCustomersQuery(undefined, { skip: !canLoad });
  const customers = canLoad ? (query.data ?? NO_CUSTOMERS) : NO_CUSTOMERS;

  return useMemo(
    () => ({
      customers,
      apiIds: new Set(customers.map((customer) => customer.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    }),
    [customers, status, canLoad, query.isLoading]
  );
}