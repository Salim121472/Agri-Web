import { authApi } from "@/redux/services/authApi";
import type {
  AdjustmentRequest,
  AdjustmentResponse,
  ApiMovement,
  ApiProductStock,
  LowStockResponse,
  MovementListQuery,
} from "@/types/inventory";

/*
 * Module 7 — Inventory Management API (every route needs "inventory.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: the queries reload after a new adjustment ("Inventory") and after a new
 * opening stock batch ("Batch", Module 6). A new adjustment also reloads the batch
 * list, because batch balances change.
 */
export const inventoryApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Inventory", "Batch"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Read ──────────────────────────────────────────────────────────
      /** Movement history, newest first, with the product's running balance. */
      getMovements: builder.query<ApiMovement[], MovementListQuery | void>({
        query: (params) => ({ url: "/inventory/movements", params: params ?? undefined }),
        providesTags: ["Inventory", "Batch"],
      }),

      /** Stock adjustments only (Damaged, Expired, Stock count correction, Other). */
      getAdjustments: builder.query<ApiMovement[], void>({
        query: () => "/inventory/adjustments",
        providesTags: ["Inventory", "Batch"],
      }),

      /** Current stock by product. */
      getInventoryStock: builder.query<ApiProductStock[], void>({
        query: () => "/inventory/stock",
        providesTags: ["Inventory", "Batch"],
      }),

      /** Active products at or below their low-stock level. */
      getLowStock: builder.query<LowStockResponse, void>({
        query: () => "/inventory/low-stock",
        providesTags: ["Inventory", "Batch"],
      }),

      // ─── Write ─────────────────────────────────────────────────────────
      /** New stock adjustment: saved as one movement on the batch. */
      createAdjustment: builder.mutation<AdjustmentResponse, AdjustmentRequest>({
        query: (body) => ({ url: "/inventory/adjustments", method: "POST", body }),
        invalidatesTags: ["Inventory", "Batch"],
      }),
    }),
  });

export const {
  useGetMovementsQuery,
  useGetAdjustmentsQuery,
  useGetInventoryStockQuery,
  useGetLowStockQuery,
  useCreateAdjustmentMutation,
} = inventoryApi;