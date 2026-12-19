import { useMemo } from "react";

import {
  initialSupplierPayments,
  supplierPaymentStore,
  type SupplierPayment,
} from "@/data/payments/supplierPayments";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLocalStore } from "@/hooks/useLocalStore";
import { useSupplierList } from "@/hooks/useSupplierList";
import { useGetSupplierPaymentsQuery } from "@/redux/services/paymentsApi";
import type { ApiSupplierPayment } from "@/types/payments";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_PAYMENTS: ApiSupplierPayment[] = [];

/**
 * Supplier payments (Module 13).
 * Payments saved in the database come from GET /api/supplier-payments for roles with
 * "payments.view". The browser-saved demo payments are still added after them, but only for
 * suppliers that are not in the database, so a database supplier's payable always matches the API.
 * Reversed payments are kept in the list with `reversed: true`; they never count as paid.
 */
export function useSupplierPaymentList() {
  const local = useLocalStore(supplierPaymentStore);
  const { apiIds: supplierApiIds } = useSupplierList();
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("payments.view");

  const query = useGetSupplierPaymentsQuery(undefined, { skip: !canLoad });
  const apiPayments = query.data ?? NO_PAYMENTS;

  return useMemo(() => {
    const fromApi: SupplierPayment[] = apiPayments.map((payment) => ({
      id: payment.id,
      supplierId: payment.supplierId,
      date: payment.date,
      reference: payment.reference,
      invoiceReference: payment.invoiceReference,
      method: payment.method,
      amount: payment.amount,
      balanceAfter: payment.balanceAfter,
      notes: payment.notes,
      reversed: payment.reversed,
    }));
    const localOnly = [...local, ...initialSupplierPayments].filter((payment) => !supplierApiIds.has(payment.supplierId));
    const payments = [...fromApi, ...localOnly];

    return {
      /** Every payment, reversed ones included (marked). */
      payments,
      /** Payments that count as paid (reversed ones left out). */
      activePayments: payments.filter((payment) => !payment.reversed),
      apiIds: new Set(fromApi.map((payment) => payment.id)),
      isLoading: status === "loading" || (canLoad && query.isLoading),
    };
  }, [apiPayments, local, supplierApiIds, status, canLoad, query.isLoading]);
}