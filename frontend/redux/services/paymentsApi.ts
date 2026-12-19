import { authApi } from "@/redux/services/authApi";
import type {
  ApiCashClosure,
  ApiSupplierPayment,
  CloseCashDayRequest,
  ReverseSupplierPaymentRequest,
  SupplierPaymentRequest,
} from "@/types/payments";

/*
 * Module 13 — Payments & Cash API (every route needs "payments.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: a supplier payment (or its reversal) reloads the payments ("SupplierPayment"), the
 * suppliers ("Supplier", their payable changed) and the purchases ("Purchase", the invoice
 * may now be Partial or Paid). Closing a day reloads the closed days ("CashClosure").
 */
export const paymentsApi = authApi
  .enhanceEndpoints({ addTagTypes: ["SupplierPayment", "Supplier", "Purchase", "CashClosure"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Supplier payments ─────────────────────────────────────────────
      /** Supplier payment history, newest first, with the balance after each payment. */
      getSupplierPayments: builder.query<ApiSupplierPayment[], void>({
        query: () => "/supplier-payments",
        providesTags: ["SupplierPayment"],
      }),

      createSupplierPayment: builder.mutation<ApiSupplierPayment, SupplierPaymentRequest>({
        query: (body) => ({ url: "/supplier-payments", method: "POST", body }),
        invalidatesTags: ["SupplierPayment", "Supplier", "Purchase"],
      }),

      reverseSupplierPayment: builder.mutation<ApiSupplierPayment, ReverseSupplierPaymentRequest>({
        query: ({ id, ...body }) => ({ url: `/supplier-payments/${id}/reverse`, method: "POST", body }),
        invalidatesTags: ["SupplierPayment", "Supplier", "Purchase"],
      }),

      // ─── Cash days ─────────────────────────────────────────────────────
      /** Closed cash days, newest first. */
      getCashClosures: builder.query<ApiCashClosure[], void>({
        query: () => "/cash/closures",
        providesTags: ["CashClosure"],
      }),

      /** Closes a cash day. The API calculates the expected cash and saves the count. */
      closeCashDay: builder.mutation<{ closure: ApiCashClosure | null }, CloseCashDayRequest>({
        query: (body) => ({ url: "/cash/closures", method: "POST", body }),
        invalidatesTags: ["CashClosure"],
      }),
    }),
  });

export const {
  useGetSupplierPaymentsQuery,
  useCreateSupplierPaymentMutation,
  useReverseSupplierPaymentMutation,
  useGetCashClosuresQuery,
  useCloseCashDayMutation,
} = paymentsApi;