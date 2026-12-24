import { authApi } from "@/redux/services/authApi";
import type {
  ApiOrder,
  CancelOrderRequest,
  PackOrderRequest,
  PlaceOrderRequest,
  RecordOrderPaymentRequest,
  ReservedStockRow,
  TrackOrderRequest,
  UpdateOrderStatusRequest,
} from "@/types/orders";

/*
 * Modules 22 and 23 — Online orders API.
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: placing or cancelling an order changes what can still be sold, so it reloads the
 * stock ("Inventory") as well as the orders ("Order") and the order alerts ("Notification").
 * Delivering creates a sale and returning reverses it, so they also reload the sales ("Sale"),
 * which the dashboard, reports and Payments & Cash use, and the batches ("Batch").
 */
export const ordersApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Order", "Inventory", "Notification", "Sale", "Batch"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      // ─── Website, no sign-in ───────────────────────────────────────────
      /** Also reloads the stock when the order is refused, so the cart shows what is left. */
      placeOrder: builder.mutation<ApiOrder, PlaceOrderRequest>({
        query: (body) => ({ url: "/public/orders", method: "POST", body }),
        invalidatesTags: ["Order", "Inventory", "Notification"],
      }),

      /** A POST, so the phone number is never part of an address. */
      trackOrder: builder.mutation<ApiOrder, TrackOrderRequest>({
        query: (body) => ({ url: "/public/orders/track", method: "POST", body }),
      }),

      // ─── Staff (needs "orders.view") ───────────────────────────────────
      /** Newest first. */
      getOrders: builder.query<ApiOrder[], void>({
        query: () => "/orders",
        providesTags: ["Order"],
      }),

      getOrder: builder.query<ApiOrder, string>({
        query: (id) => `/orders/${encodeURIComponent(id)}`,
        providesTags: ["Order"],
      }),

      /** For every role with "products.view". */
      getReservedStock: builder.query<ReservedStockRow[], void>({
        query: () => "/orders/reserved-stock",
        providesTags: ["Order"],
      }),

      cancelOrder: builder.mutation<ApiOrder, CancelOrderRequest>({
        query: ({ id, ...body }) => ({ url: `/orders/${id}/cancel`, method: "POST", body }),
        invalidatesTags: ["Order", "Inventory", "Notification"],
      }),

      // ─── Fulfillment (Module 23) ───────────────────────────────────────
      updateOrderStatus: builder.mutation<ApiOrder, UpdateOrderStatusRequest>({
        query: ({ id, ...body }) => ({ url: `/orders/${id}/status`, method: "POST", body }),
        invalidatesTags: (_result, _error, { status }) =>
          status === "Delivered" ? ["Order", "Inventory", "Batch", "Sale"] : ["Order", "Notification"],
      }),

      setOrderPacked: builder.mutation<ApiOrder, PackOrderRequest>({
        query: ({ id, ...body }) => ({ url: `/orders/${id}/packed`, method: "POST", body }),
        invalidatesTags: ["Order"],
      }),

      recordOrderPayment: builder.mutation<ApiOrder, RecordOrderPaymentRequest>({
        query: ({ id, ...body }) => ({ url: `/orders/${id}/payment`, method: "POST", body }),
        invalidatesTags: ["Order"],
      }),

      /** Also needs "sales.cancel" (Owner, Manager). */
      returnOrder: builder.mutation<ApiOrder, CancelOrderRequest>({
        query: ({ id, ...body }) => ({ url: `/orders/${id}/return`, method: "POST", body }),
        invalidatesTags: ["Order", "Inventory", "Batch", "Sale"],
      }),
    }),
  });

export const {
  usePlaceOrderMutation,
  useTrackOrderMutation,
  useGetOrdersQuery,
  useGetOrderQuery,
  useGetReservedStockQuery,
  useCancelOrderMutation,
  useUpdateOrderStatusMutation,
  useSetOrderPackedMutation,
  useRecordOrderPaymentMutation,
  useReturnOrderMutation,
} = ordersApi;