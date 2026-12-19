import { authApi } from "@/redux/services/authApi";
import type {
  ApiCreditEntry,
  ApiCreditEntryResult,
  ApiCreditStatement,
  CustomerPaymentRequest,
  OpeningBalanceRequest,
  ReverseCreditEntryRequest,
} from "@/types/creditLedger";

/*
 * Module 12 — Credit Ledger API (every route needs "credit.view"; opening balances and
 * reversals also need "payments.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: a payment, opening balance or reversal reloads the ledger ("CreditEntry") and the
 * customers ("Customer"), because their outstanding balance and due date changed.
 */
export const creditLedgerApi = authApi
  .enhanceEndpoints({ addTagTypes: ["CreditEntry", "Customer"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Every ledger line: credit sales, cancellations, opening balances, payments, reversals. */
      getCreditEntries: builder.query<ApiCreditEntry[], void>({
        query: () => "/credit-ledger/entries",
        providesTags: ["CreditEntry"],
      }),

      /** One customer's statement with the credit sales that are still unpaid. */
      getCreditStatement: builder.query<ApiCreditStatement, string>({
        query: (customerId) => `/credit-ledger/customers/${customerId}`,
        providesTags: ["CreditEntry"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** Full or partial payment from a customer. */
      recordCustomerPayment: builder.mutation<ApiCreditEntryResult, CustomerPaymentRequest>({
        query: (body) => ({ url: "/credit-ledger/payments", method: "POST", body }),
        invalidatesTags: ["CreditEntry", "Customer"],
      }),

      /** Balance carried from the old register (one per customer). */
      addOpeningBalance: builder.mutation<ApiCreditEntryResult, OpeningBalanceRequest>({
        query: (body) => ({ url: "/credit-ledger/opening-balances", method: "POST", body }),
        invalidatesTags: ["CreditEntry", "Customer"],
      }),

      /** Reverses a wrong payment or opening balance. Nothing is deleted. */
      reverseCreditEntry: builder.mutation<ApiCreditEntryResult, ReverseCreditEntryRequest>({
        query: ({ id, ...body }) => ({ url: `/credit-ledger/entries/${id}/reverse`, method: "POST", body }),
        invalidatesTags: ["CreditEntry", "Customer"],
      }),
    }),
  });

export const {
  useGetCreditEntriesQuery,
  useGetCreditStatementQuery,
  useRecordCustomerPaymentMutation,
  useAddOpeningBalanceMutation,
  useReverseCreditEntryMutation,
} = creditLedgerApi;