import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetOrderQuery, useGetOrdersQuery } from "@/redux/services/ordersApi";
import type { ApiOrder } from "@/types/orders";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_ORDERS: ApiOrder[] = [];

/** Customers order at any time, so an open Orders page looks for new orders every minute. */
const CHECK_EVERY = 60_000;

/**
 * Online orders (Module 22) from GET /api/orders, for roles with "orders.view".
 * With an id, that order also comes from GET /api/orders/:id, so a link to an old order works too.
 */
export function useOrders(selectedId: string | null) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("orders.view");

  const list = useGetOrdersQuery(undefined, {
    skip: !canLoad,
    refetchOnMountOrArgChange: true,
    pollingInterval: CHECK_EVERY,
  });
  const selected = useGetOrderQuery(selectedId ?? "", {
    skip: !canLoad || !selectedId,
    refetchOnMountOrArgChange: true,
  });
  const current = selectedId ? selected : list;

  return {
    orders: list.data ?? NO_ORDERS,
    selectedOrder: selectedId ? selected.currentData : undefined,
    isLoading: !current.currentData && !current.error,
    error: current.currentData ? undefined : current.error,
  };
}