import type { CashClosure } from "@/data/payments/cashManagement";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetCashClosuresQuery, useGetCashDayQuery } from "@/redux/services/paymentsApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_CLOSURES: CashClosure[] = [];

/**
 * Closed cash days (Module 13) from GET /api/cash/closures, for roles with "payments.view".
 * The closings are shared by every device.
 */
export function useCashClosures() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("payments.view");
  const query = useGetCashClosuresQuery(undefined, { skip: !canLoad });

  return {
    closures: canLoad ? (query.data ?? NO_CLOSURES) : NO_CLOSURES,
    isLoading: status === "loading" || (canLoad && query.isLoading),
  };
}

/**
 * One cash day from GET /api/cash?date=. The API adds up every sale, payment, purchase, expense and
 * refund of that day, so the figures are right for every role that can open Payments & Cash.
 * It loads again each time the page opens, so sales made at another counter show too.
 * `day` is undefined until the figures of that date have arrived.
 */
export function useCashDay(date: string) {
  const { status, session, can } = useAuthSession();
  const canLoad = Boolean(date) && status === "signed-in" && session?.mfaEnabled === true && can("payments.view");
  const { currentData, error } = useGetCashDayQuery(date, { skip: !canLoad, refetchOnMountOrArgChange: true });

  return { day: canLoad ? currentData : undefined, error: canLoad ? error : undefined };
}