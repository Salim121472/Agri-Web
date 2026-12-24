import { authApi } from "@/redux/services/authApi";
import type { ApiSale, CancelSaleRequest, SaleInput, SaleListQuery } from "@/types/sales";

/*
 * Module 11 — Sales API (every route needs "pos.use"; cancelling also needs "sales.cancel").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: completing or cancelling a sale reloads the sales ("Sale"), stock, batches and
 * movements ("Inventory", "Batch") because stock changed, and the customers ("Customer")
 * because their totals and credit balance changed, and the credit ledger ("CreditEntry", Module 12).
 */
export const salesApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Sale", "Inventory", "Batch", "Customer", "CreditEntry"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Sales history, newest first. */
      getSales: builder.query<ApiSale[], SaleListQuery | void>({
        query: (params) => ({ url: "/sales", params: params ?? undefined }),
        providesTags: ["Sale"],
      }),

      /** One sale with everything the receipt needs. */
      getSale: builder.query<ApiSale, string>({
        query: (id) => `/sales/${id}`,
        providesTags: ["Sale"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** Completes a sale: stock is taken FEFO and the invoice number is given. */
      createSale: builder.mutation<ApiSale, SaleInput>({
        query: (body) => ({ url: "/sales", method: "POST", body }),
        invalidatesTags: ["Sale", "Inventory", "Batch", "Customer", "CreditEntry"],
      }),

      /** Cancels a completed sale: stock goes back to the same batches. */
      cancelSale: builder.mutation<ApiSale, CancelSaleRequest>({
        query: ({ id, ...body }) => ({ url: `/sales/${id}/cancel`, method: "POST", body }),
        invalidatesTags: ["Sale", "Inventory", "Batch", "Customer", "CreditEntry"],
      }),
    }),
  });

export const {
  useGetSalesQuery,
  useGetSaleQuery,
  useCreateSaleMutation,
  useCancelSaleMutation,
} = salesApi;