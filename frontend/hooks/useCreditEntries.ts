import { useMemo } from "react";

import { creditStore, type CreditEntry } from "@/data/credit-ledger/creditLedger";
import { getSaleCreditAmount } from "@/data/sales/sales";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useSaleList } from "@/hooks/useSaleList";

/**
 * Customer credit (udhaar) ledger entries.
 * The browser-saved ledger (Module 12, not connected yet) plus one entry for each
 * credit sale saved in the database (Module 11): a "Credit sale" entry for the unpaid
 * part and, when the sale was cancelled, a "Sale cancelled" entry that reverses it.
 * These are the same entries the browser POS used to save, so customer balances,
 * credit limits and the credit ledger stay correct until Module 12 is on the API.
 */
export function useCreditEntries(): CreditEntry[] {
  const local = useLocalStore(creditStore);
  const { sales, apiIds } = useSaleList();

  return useMemo(() => {
    const fromApi: CreditEntry[] = sales
      .filter((sale) => apiIds.has(sale.id) && sale.customerId && getSaleCreditAmount(sale) > 0)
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

    return [...local, ...fromApi];
  }, [local, sales, apiIds]);
}