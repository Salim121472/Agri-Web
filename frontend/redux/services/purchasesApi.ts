import { authApi } from "@/redux/services/authApi";
import type {
  ApiPurchase,
  CancelPurchaseRequest,
  PurchaseInput,
  UpdatePurchaseRequest,
} from "@/types/purchases";

/*
 * Module 9 — Purchases API (every route needs "purchases.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: every change reloads the purchase list ("Purchase"). Receiving also reloads
 * stock, batches and movements ("Inventory", "Batch") because new batches were added,
 * and the suppliers ("Supplier") because their purchase totals and payable changed.
 */
export const purchasesApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Purchase", "Inventory", "Batch", "Supplier"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Every purchase, newest invoice first. */
      getPurchases: builder.query<ApiPurchase[], void>({
        query: () => "/purchases",
        providesTags: ["Purchase"],
      }),

      getPurchase: builder.query<ApiPurchase, string>({
        query: (id) => `/purchases/${id}`,
        providesTags: ["Purchase"],
      }),

      /** The number the next new purchase will get, e.g. "PUR-000012". */
      getNextPurchaseNumber: builder.query<{ purchaseNumber: string }, void>({
        query: () => "/purchases/next-number",
        providesTags: ["Purchase"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** Saves a new Draft (no stock yet). */
      createPurchase: builder.mutation<ApiPurchase, PurchaseInput>({
        query: (body) => ({ url: "/purchases", method: "POST", body }),
        invalidatesTags: ["Purchase"],
      }),

      /** Edits a Draft. */
      updatePurchase: builder.mutation<ApiPurchase, UpdatePurchaseRequest>({
        query: ({ id, ...body }) => ({ url: `/purchases/${id}`, method: "PATCH", body }),
        invalidatesTags: ["Purchase"],
      }),

      /** Receives a Draft: creates the batches and adds the stock. */
      receivePurchase: builder.mutation<ApiPurchase, string>({
        query: (id) => ({ url: `/purchases/${id}/receive`, method: "POST" }),
        invalidatesTags: ["Purchase", "Inventory", "Batch", "Supplier"],
      }),

      /** Cancels a Draft (the record is kept). */
      cancelPurchase: builder.mutation<ApiPurchase, CancelPurchaseRequest>({
        query: ({ id, ...body }) => ({ url: `/purchases/${id}/cancel`, method: "POST", body }),
        invalidatesTags: ["Purchase"],
      }),
    }),
  });

export const {
  useGetPurchasesQuery,
  useGetPurchaseQuery,
  useGetNextPurchaseNumberQuery,
  useCreatePurchaseMutation,
  useUpdatePurchaseMutation,
  useReceivePurchaseMutation,
  useCancelPurchaseMutation,
} = purchasesApi;