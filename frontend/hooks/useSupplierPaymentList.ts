import { useMemo } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetSupplierPaymentsQuery } from "@/redux/services/paymentsApi";
import type { ApiSupplierPayment } from "@/types/payments";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PAYMENTS: ApiSupplierPayment[] = [];

/**
 * Supplier payments (Module 13) from GET /api/supplier-payments, for roles with "payments.view".
 * Reversed payments are kept in the list with `reversed: true`; they never count as paid.
 */
export function useSupplierPaymentList() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("payments.view");

  const query = useGetSupplierPaymentsQuery(undefined, { skip: !canLoad });
  const payments = canLoad ? (query.data ?? NO_PAYMENTS) : NO_PAYMENTS;

  return useMemo(
    () => ({
      /** Every payment, reversed ones included (marked). */
      payments,
      /** Payments that count as paid (reversed ones left out). */
      activePayments: payments.filter((payment) => !payment.reversed),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    }),
    [payments, status, canLoad, query.isLoading]
  );
}