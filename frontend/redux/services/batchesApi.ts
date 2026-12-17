import { authApi } from "@/redux/services/authApi";
import type {
  ApiBatch,
  BatchListQuery,
  BatchStockRow,
  ExpiryAlertsResponse,
  OpeningBatchRequest,
  OpeningBatchResponse,
} from "@/types/batches";

/*
 * Module 6 — Batches & Expiry API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Every query "provides" the Batch tag and adding a batch "invalidates" it, so the
 * batch list, inventory page, product stock and expiry alerts all reload after a save.
 */
export const batchesApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Batch"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read (needs "inventory.view") ─────────────────────────────────
      /** Every batch with its live balance and expiry status, earliest expiry first. */
      getBatches: builder.query<ApiBatch[], BatchListQuery | void>({
        query: (params) => ({ url: "/batches", params: params ?? undefined }),
        providesTags: ["Batch"],
      }),

      getBatch: builder.query<ApiBatch, string>({
        query: (id) => `/batches/${id}`,
        providesTags: ["Batch"],
      }),

      /** Expired and expiring batches that still have stock (default 60 days). */
      getExpiryAlerts: builder.query<ExpiryAlertsResponse, number | void>({
        query: (days) => ({ url: "/batches/expiry-alerts", params: days ? { days } : undefined }),
        providesTags: ["Batch"],
      }),

      // ─── Read (needs "products.view", every role) ──────────────────────
      /** onHand / sellable / expired stock per product. */
      getBatchStock: builder.query<BatchStockRow[], string | void>({
        query: (productId) => ({ url: "/batches/stock", params: productId ? { productId } : undefined }),
        providesTags: ["Batch"],
      }),

      /** Sellable batches of one product in FEFO order (first = sold next). */
      getFefoBatches: builder.query<ApiBatch[], string>({
        query: (productId) => `/batches/fefo/${productId}`,
        providesTags: ["Batch"],
      }),

      // ─── Write (needs "inventory.view") ────────────────────────────────
      /** Add opening stock batch: creates the batch and its OPENING_STOCK ledger row. */
      createOpeningBatch: builder.mutation<OpeningBatchResponse, OpeningBatchRequest>({
        query: (body) => ({ url: "/batches", method: "POST", body }),
        invalidatesTags: ["Batch"],
      }),
    }),
  });

export const {
  useGetBatchesQuery,
  useGetBatchQuery,
  useGetExpiryAlertsQuery,
  useGetBatchStockQuery,
  useGetFefoBatchesQuery,
  useCreateOpeningBatchMutation,
} = batchesApi;