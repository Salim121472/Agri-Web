import { useMemo } from "react";

import { creditStore, type CreditEntry } from "@/data/credit-ledger/creditLedger";
import { getSaleCreditAmount } from "@/data/sales/sales";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useCustomerList } from "@/hooks/useCustomerList";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useSaleList } from "@/hooks/useSaleList";
import { useGetCreditEntriesQuery } from "@/redux/services/creditLedgerApi";
import type { ApiCreditEntry } from "@/types/creditLedger";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_ENTRIES: ApiCreditEntry[] = [];

/**
 * Customer credit (udhaar) ledger entries.
 *
 * - Customers saved in the database: their whole ledger (credit sales, cancellations,
 *   opening balance, payments, reversals) comes from GET /api/credit-ledger/entries
 *   (Module 12) for roles with "credit.view".
 * - Browser-saved demo customers keep their browser ledger, as before.
 * - A role without "credit.view" (but with "pos.use") still sees the credit sales saved in the
 *   database, built from the sales list, so the POS credit check keeps working.
 */
export function useCreditEntries(): CreditEntry[] {
  const local = useLocalStore(creditStore);
  const { sales, apiIds: saleApiIds } = useSaleList();
  const { apiIds: customerApiIds } = useCustomerList();
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("credit.view");

  const query = useGetCreditEntriesQuery(undefined, { skip: !canLoad });
  const apiEntries = query.data ?? NO_ENTRIES;

  return useMemo(() => {
    // Browser entries only for customers that are not in the database (demo customers).
    const localOnly = local.filter((entry) => !customerApiIds.has(entry.customerId));

    if (canLoad) return [...localOnly, ...apiEntries];

    // No "credit.view": the credit sales saved in the database, as Module 11 showed them.
    const fromSales: CreditEntry[] = sales
      .filter((sale) => saleApiIds.has(sale.id) && sale.customerId && getSaleCreditAmount(sale) > 0)
      .flatMap((sale) => {
        const credit = getSaleCreditAmount(sale);
        const entries: CreditEntry[] = [
          {
            id: `api-sale-${sale.id}`,
            customerId: sale.customerId as string,
            date: sale.date,
            reference: sale.invoiceNumber,
            type: "Credit sale",
            amount: credit,
            invoiceNumber: sale.invoiceNumber,
            dueDate: sale.dueDate,
            recordedBy: sale.cashier,
          },
        ];

        if (sale.status === "Cancelled") {
          entries.push({
            id: `api-sale-cancelled-${sale.id}`,
            customerId: sale.customerId as string,
            date: sale.cancelledAt ?? sale.date,
            reference: sale.invoiceNumber,
            type: "Sale cancelled",
            amount: -credit,
            invoiceNumber: sale.invoiceNumber,
            note: sale.cancelReason,
            recordedBy: sale.cancelledBy,
          });
        }

        return entries;
      });

    return [...localOnly, ...fromSales];
  }, [local, customerApiIds, canLoad, apiEntries, sales, saleApiIds]);
}