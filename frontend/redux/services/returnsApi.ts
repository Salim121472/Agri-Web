import { authApi } from "@/redux/services/authApi";
import type {
  ApiReturn,
  ApiReturnSource,
  RejectReturnRequest,
  ReturnInput,
  ReturnSourceQuery,
} from "@/types/returns";

/*
 * Module 14 — Returns API (every route needs "returns.view"; approving and rejecting also
 * need "returns.approve"; supplier returns also need "purchases.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: requesting or rejecting a return reloads only the returns ("Return"). Approving also
 * reloads stock, batches and movements ("Inventory", "Batch"), the customers and their credit
 * ledger ("Customer", "CreditEntry"), and the suppliers, their payments and purchases
 * ("Supplier", "SupplierPayment", "Purchase"), because an approved return changes all of them.
 */
export const returnsApi = authApi
  .enhanceEndpoints({
    addTagTypes: ["Return", "Sale", "Inventory", "Batch", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Every return, newest first. */
      getReturns: builder.query<ApiReturn[], void>({
        query: () => ({ url: "/returns", params: { limit: 5000 } }),
        providesTags: ["Return"],
      }),

      /** Lines of one sale / purchase and how many units can still be returned. */
      getReturnSource: builder.query<ApiReturnSource, ReturnSourceQuery>({
        query: (params) => ({ url: "/returns/source", params }),
        providesTags: ["Return", "Sale", "Purchase", "Inventory", "Batch"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** Requests a return. Saved as Pending: stock and money do not change yet. */
      createReturn: builder.mutation<ApiReturn, ReturnInput>({
        query: (body) => ({ url: "/returns", method: "POST", body }),
        invalidatesTags: ["Return"],
      }),

      /** Approves a pending return: the API creates the stock and money entries. */
      approveReturn: builder.mutation<ApiReturn, string>({
        query: (id) => ({ url: `/returns/${id}/approve`, method: "POST" }),
        invalidatesTags: ["Return", "Inventory", "Batch", "Customer", "CreditEntry", "Supplier", "SupplierPayment", "Purchase"],
      }),

      /** Rejects a pending return with a reason. Nothing else changes. */
      rejectReturn: builder.mutation<ApiReturn, RejectReturnRequest>({
        query: ({ id, ...body }) => ({ url: `/returns/${id}/reject`, method: "POST", body }),
        invalidatesTags: ["Return"],
      }),
    }),
  });

export const {
  useGetReturnsQuery,
  useGetReturnSourceQuery,
  useCreateReturnMutation,
  useApproveReturnMutation,
  useRejectReturnMutation,
} = returnsApi;