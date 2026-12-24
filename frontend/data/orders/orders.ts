/*
 * Online orders (Modules 22 & 23).
 * The orders come from the API: see hooks/useOrders.ts and redux/services/ordersApi.ts.
 * The API reserves the stock of open orders, so the same units cannot be sold twice
 * (online or at the POS), and turns a delivered order into a sale.
 */

export type OrderStatus =
  | "Pending"
  | "Confirmed"
  | "Preparing"
  | "Ready for Pickup"
  | "Shipped"
  | "Delivered"
  | "Cancelled"
  | "Returned";

export type FulfillmentType = "Pickup" | "Delivery";

export type OrderPaymentMethod = "COD" | "Bank Transfer" | "Online";

export const orderPaymentMethods: { value: OrderPaymentMethod; label: string; help: string }[] = [
  { value: "COD", label: "Cash on delivery / at pickup", help: "Pay when you receive the order." },
  { value: "Bank Transfer", label: "Manual bank transfer", help: "We send bank details after confirming your order." },
  { value: "Online", label: "Online payment", help: "We send a secure payment link after confirming your order." },
];

export type OrderItem = {
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
};

/** One line of the order's status history. */
export type OrderHistoryEntry = {
  at: string;
  event: string;
  by: string;
  note?: string;
};

export type OnlineOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  email?: string;
  address?: string;
  date: string;
  fulfillment: FulfillmentType;
  paymentMethod: OrderPaymentMethod;
  paymentStatus: "Unpaid" | "Paid" | "Refunded";
  paymentReference?: string;
  status: OrderStatus;
  items: OrderItem[];
  deliveryFee: number;
  notes?: string;
  courier?: string;
  trackingReference?: string;
  /** Picking / packing checklist done (Module 23). */
  packed?: boolean;
  /** Sale created when the order was delivered. */
  saleId?: string;
  invoiceNumber?: string;
  cancelReason?: string;
  history: OrderHistoryEntry[];
};

export const orderStatuses: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready for Pickup",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Returned",
];

export function getOrderSubtotal(order: Pick<OnlineOrder, "items">) {
  return order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

export function getOrderTotal(order: OnlineOrder) {
  return getOrderSubtotal(order) + order.deliveryFee;
}

export function formatOrderCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK")}`;
}

/** Allowed next steps. Delivery orders are shipped; pickup orders become ready for pickup. */
export function getNextStatuses(order: OnlineOrder): OrderStatus[] {
  switch (order.status) {
    case "Pending":
      return ["Confirmed", "Cancelled"];
    case "Confirmed":
      return ["Preparing", "Cancelled"];
    case "Preparing":
      return order.fulfillment === "Pickup" ? ["Ready for Pickup", "Cancelled"] : ["Shipped", "Cancelled"];
    case "Ready for Pickup":
      return ["Delivered", "Cancelled"];
    case "Shipped":
      return ["Delivered"];
    case "Delivered":
      return ["Returned"];
    default:
      return [];
  }
}