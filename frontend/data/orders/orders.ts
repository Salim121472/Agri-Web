import { createLocalStore } from "@/lib/localStore";
import { getProductStock, type InventoryStore } from "@/data/inventory/ledger";

/*
 * Online orders (Modules 22 & 23).
 * Customer orders placed on the website, shared with the admin Orders page.
 * Open orders reserve stock so the same units cannot be sold twice
 * (online or at the POS). When an order is delivered it becomes a sale.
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

/** Statuses that still hold (reserve) stock. */
export const openOrderStatuses: OrderStatus[] = [
  "Pending",
  "Confirmed",
  "Preparing",
  "Ready for Pickup",
  "Shipped",
];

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

const seedHistory = (date: string, events: string[]): OrderHistoryEntry[] =>
  events.map((event, index) => ({
    at: `${date}T${String(9 + index).padStart(2, "0")}:00:00`,
    event,
    by: index === 0 ? "Customer (website)" : "Ali Raza",
  }));

export const initialOrders: OnlineOrder[] = [
  {
    id: "order-218",
    orderNumber: "ORD-00218",
    customerName: "Muhammad Ali",
    phone: "03017654321",
    date: "2026-10-07",
    fulfillment: "Pickup",
    paymentMethod: "COD",
    paymentStatus: "Unpaid",
    status: "Pending",
    deliveryFee: 0,
    items: [
      { productId: "1", productName: "Crop Shield 500 ml", quantity: 2, unitPrice: 1350 },
      { productId: "2", productName: "Green Max 1 L", quantity: 1, unitPrice: 2100 },
    ],
    history: seedHistory("2026-10-07", ["Order placed"]),
  },
  {
    id: "order-217",
    orderNumber: "ORD-00217",
    customerName: "Raza Traders",
    phone: "03001234567",
    address: "Committee Chowk, Rawalpindi, Pakistan",
    date: "2026-10-07",
    fulfillment: "Delivery",
    paymentMethod: "Bank Transfer",
    paymentStatus: "Unpaid",
    status: "Preparing",
    deliveryFee: 400,
    items: [{ productId: "4", productName: "NPK Gold 10 kg", quantity: 2, unitPrice: 4600 }],
    history: seedHistory("2026-10-07", ["Order placed", "Confirmed", "Preparing"]),
  },
  {
    id: "order-216",
    orderNumber: "ORD-00216",
    customerName: "Walk-in web",
    phone: "03009876543",
    date: "2026-10-06",
    fulfillment: "Pickup",
    paymentMethod: "COD",
    paymentStatus: "Unpaid",
    status: "Ready for Pickup",
    deliveryFee: 0,
    packed: true,
    items: [{ productId: "2", productName: "Green Max 1 L", quantity: 1, unitPrice: 2100 }],
    history: seedHistory("2026-10-06", ["Order placed", "Confirmed", "Preparing", "Ready for Pickup"]),
  },
  {
    id: "order-215",
    orderNumber: "ORD-00215",
    customerName: "Aslam Farm",
    phone: "03005554433",
    address: "Chakri Road, Rawalpindi",
    date: "2026-10-06",
    fulfillment: "Delivery",
    paymentMethod: "COD",
    paymentStatus: "Paid",
    status: "Delivered",
    deliveryFee: 500,
    packed: true,
    courier: "TCS",
    trackingReference: "TCS-771204",
    items: [{ productId: "4", productName: "NPK Gold 10 kg", quantity: 4, unitPrice: 4600 }],
    history: seedHistory("2026-10-06", ["Order placed", "Confirmed", "Preparing", "Shipped", "Delivered"]),
  },
];

export const orderStore = createLocalStore<OnlineOrder[]>(
  "agribusiness-demo-orders-v2",
  initialOrders,
  Array.isArray
);

export function getOrderSubtotal(order: Pick<OnlineOrder, "items">) {
  return order.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
}

export function getOrderTotal(order: OnlineOrder) {
  return getOrderSubtotal(order) + order.deliveryFee;
}

export function formatOrderCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK")}`;
}

/** Units of a product held by open orders (optionally ignoring one order). */
export function getReservedQuantity(orders: OnlineOrder[], productId: string, exceptOrderId?: string) {
  return orders
    .filter((order) => order.id !== exceptOrderId && openOrderStatuses.includes(order.status))
    .reduce(
      (total, order) =>
        total + order.items.filter((item) => item.productId === productId).reduce((sum, item) => sum + item.quantity, 0),
      0
    );
}

/** Sellable stock that is not held by another open order. */
export function getAvailableQuantity(
  inventory: InventoryStore,
  orders: OnlineOrder[],
  productId: string,
  exceptOrderId?: string
) {
  return Math.max(
    0,
    getProductStock(inventory, productId).sellable - getReservedQuantity(orders, productId, exceptOrderId)
  );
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

function nextOrderNumber(orders: OnlineOrder[]) {
  const last = orders.reduce((max, item) => Math.max(max, Number(item.orderNumber.replace(/\D/g, "")) || 0), 0);
  return `ORD-${String(last + 1).padStart(5, "0")}`;
}

export type NewOnlineOrder = Omit<
  OnlineOrder,
  "id" | "orderNumber" | "history" | "status" | "paymentStatus" | "date" | "deliveryFee"
>;

/**
 * Places a customer order as Pending. Stock is checked against what is not
 * already reserved, so two customers cannot order the same last units.
 */
export function addOrder(input: NewOnlineOrder, inventory: InventoryStore): { error: string } | { order: OnlineOrder } {
  const orders = orderStore.load();

  if (input.items.length === 0) return { error: "Your cart is empty." };

  for (const item of input.items) {
    const available = getAvailableQuantity(inventory, orders, item.productId);
    if (!Number.isInteger(item.quantity) || item.quantity < 1) {
      return { error: `Invalid quantity for ${item.productName}.` };
    }
    if (item.quantity > available) {
      return {
        error:
          available > 0
            ? `Only ${available} of ${item.productName} can be ordered right now. Please reduce the quantity.`
            : `${item.productName} is out of stock. Please remove it from your cart.`,
      };
    }
  }

  const now = new Date().toISOString();
  const order: OnlineOrder = {
    ...input,
    id: crypto.randomUUID(),
    orderNumber: nextOrderNumber(orders),
    date: now.slice(0, 10),
    status: "Pending",
    paymentStatus: "Unpaid",
    // The delivery fee is set by staff when they confirm the order.
    deliveryFee: 0,
    history: [{ at: now, event: "Order placed", by: "Customer (website)" }],
  };

  orderStore.save([order, ...orders]);
  return { order };
}

/** Customers track an order with its number and the phone number used. */
export function findOrderForCustomer(orders: OnlineOrder[], orderNumber: string, phone: string) {
  const digits = (value: string) => value.replace(/\D/g, "");
  return orders.find(
    (order) =>
      order.orderNumber.toUpperCase() === orderNumber.trim().toUpperCase() &&
      digits(order.phone) === digits(phone) &&
      digits(phone).length >= 7
  );
}