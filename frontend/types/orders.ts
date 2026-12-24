import type { FulfillmentType, OnlineOrder, OrderPaymentMethod, OrderStatus } from "@/data/orders/orders";

/*
 * Modules 22 and 23 API shapes (NestJS /api/public/orders and /api/orders).
 * They match backend/src/orders/orders.service.ts and dto/orders.dto.ts.
 */

/** One order: the shape the screens already use, plus the totals the API calculated. */
export type ApiOrder = OnlineOrder & {
  subtotal: number;
  total: number;
};

/** POST /api/public/orders — the cart form. Prices are not sent: the API uses its own. */
export type PlaceOrderRequest = {
  customerName: string;
  phone: string;
  email?: string;
  fulfillment: FulfillmentType;
  /** Delivery only. */
  address?: string;
  paymentMethod: OrderPaymentMethod;
  notes?: string;
  items: { productId: string; quantity: number }[];
};

/** POST /api/public/orders/track */
export type TrackOrderRequest = {
  orderNumber: string;
  phone: string;
};

/** POST /api/orders/:id/cancel and POST /api/orders/:id/return */
export type CancelOrderRequest = {
  id: string;
  reason: string;
};

/** POST /api/orders/:id/status — the next step. Cancelling and returning have their own routes. */
export type UpdateOrderStatusRequest = {
  id: string;
  status: Exclude<OrderStatus, "Pending" | "Cancelled" | "Returned">;
  /** Confirming a delivery order. */
  deliveryFee?: number;
  /** Shipping. */
  courier?: string;
  trackingReference?: string;
};

/** POST /api/orders/:id/packed */
export type PackOrderRequest = {
  id: string;
  packed: boolean;
};

/** POST /api/orders/:id/payment */
export type RecordOrderPaymentRequest = {
  id: string;
  /** Bank or payment reference. */
  reference: string;
};

/** GET /api/orders/reserved-stock — units held for open orders. */
export type ReservedStockRow = {
  productId: string;
  reserved: number;
};