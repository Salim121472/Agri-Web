import { cashClosureStore, type CashClosure } from "@/data/payments/cashManagement";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useGetCashClosuresQuery } from "@/redux/services/paymentsApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_CLOSURES: CashClosure[] = [];

/**
 * Closed cash days (Module 13).
 * From GET /api/cash/closures for roles with "payments.view" (the closings are shared by every
 * device). Without that permission, the old browser-saved closings are shown as before.
 */
export function useCashClosures() {
  const local = useLocalStore(cashClosureStore);
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("payments.view");

  const query = useGetCashClosuresQuery(undefined, { skip: !canLoad });

  return {
    closures: canLoad ? (query.data ?? NO_CLOSURES) : local,
    fromApi: canLoad,
    isLoading: status === "loading" || (canLoad && query.isLoading),
  };
}