import { useMemo } from "react";

import { customerStore, type Customer } from "@/data/customers/customers";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetCustomersQuery } from "@/redux/services/customersApi";
import type { ApiCustomer } from "@/types/customers";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_CUSTOMERS: ApiCustomer[] = [];

/**
 * Customer records (without totals).
 * Customers saved in the database come from GET /api/customers (Module 10) for roles with
 * "customers.view". The browser-saved demo customers are still added after them, because
 * the old browser sales and credit entries (demo data) point to them.
 * `apiIds` tells which customers are in the database (saved with the API).
 * `apiDueDates` is the next due date the API calculated (Module 12): only credit sales that
 * are still unpaid count, so cancelled or fully paid sales never show a due date.
 */
export function useCustomerList() {
  const local = useLocalStore(customerStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("customers.view");

  const query = useGetCustomersQuery(undefined, { skip: !canLoad });
  const apiCustomers = query.data ?? NO_CUSTOMERS;

  return useMemo(() => {
    // The same Customer shape every screen already uses (data/customers/customers.ts).
    const fromApi: Customer[] = apiCustomers.map((customer) => ({
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      area: customer.area,
      email: customer.email,
      address: customer.address,
      creditLimit: customer.creditLimit,
      status: customer.status,
      notes: customer.notes,
    }));

    return {
      customers: [...fromApi, ...local],
      apiIds: new Set(fromApi.map((customer) => customer.id)),
      apiDueDates: new Map(apiCustomers.map((customer) => [customer.id, customer.nextDueDate])),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiCustomers, local, status, canLoad, query.isLoading]);
}