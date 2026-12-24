import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetCreditEntriesQuery } from "@/redux/services/creditLedgerApi";
import type { ApiCreditEntry } from "@/types/creditLedger";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_ENTRIES: ApiCreditEntry[] = [];

/**
 * Customer credit (udhaar) ledger (Module 12) from GET /api/credit-ledger/entries, for roles with
 * "credit.view": credit sales, cancellations, opening balances, payments, returns and reversals.
 */
export function useCreditEntries() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("credit.view");
  const query = useGetCreditEntriesQuery(undefined, { skip: !canLoad });

  return canLoad ? (query.data ?? NO_ENTRIES) : NO_ENTRIES;
}