import { inventoryStore } from "@/data/inventory/ledger";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { completeSale, cancelSale, type SalePaymentMethod } from "@/data/sales/sales";
import {
  orderStore,
  getAvailableQuantity,
  getNextStatuses,
  type OnlineOrder,
  type OrderStatus,
} from "@/data/orders/orders";

/*
 * Order fulfillment (Module 23).
 * Pending → Confirmed → Preparing → Ready for Pickup / Shipped → Delivered.
 * - Open orders reserve stock. Cancelling releases it.
 * - Delivered: the order becomes a sale (stock leaves the FEFO batches, money is recorded).
 * - Returned: the sale is cancelled, so stock goes back and the payment is refunded.
 */

export type StatusChangeDetails = {
  deliveryFee?: number;
  courier?: string;
  trackingReference?: string;
  reason?: string;
};

const salePaymentMethod: Record<OnlineOrder["paymentMethod"], SalePaymentMethod> = {
  COD: "Cash",
  "Bank Transfer": "Bank",
  Online: "Card",
};

function saveOrder(updated: OnlineOrder) {
  orderStore.save(orderStore.load().map((order) => (order.id === updated.id ? updated : order)));
}

function addHistory(order: OnlineOrder, event: string, by: string, note?: string): OnlineOrder {
  return { ...order, history: [...order.history, { at: new Date().toISOString(), event, by, note }] };
}

/** Moves an order to its next status. Returns an error message, or null when done. */
export function changeOrderStatus(
  orderId: string,
  next: OrderStatus,
  user: string,
  details: StatusChangeDetails = {}
): string | null {
  const order = orderStore.load().find((item) => item.id === orderId);
  if (!order) return "Order not found.";
  if (!getNextStatuses(order).includes(next)) return `An order that is ${order.status} cannot be marked ${next}.`;

  let updated: OnlineOrder = { ...order, status: next };
  let note: string | undefined;

  if (next === "Confirmed") {
    // Verify stock again: other orders or POS sales may have used it since the customer ordered.
    const inventory = inventoryStore.load();
    const orders = orderStore.load();
    for (const item of order.items) {
      const available = getAvailableQuantity(inventory, orders, item.productId, order.id);
      if (item.quantity > available) {
        return `Only ${available} of ${item.productName} available. Contact the customer or cancel the order.`;
      }
    }

    const fee = order.fulfillment === "Delivery" ? details.deliveryFee ?? 0 : 0;
    if (!Number.isFinite(fee) || fee < 0) return "Enter a valid delivery fee.";
    updated.deliveryFee = fee;
    if (order.fulfillment === "Delivery") note = `Delivery fee Rs. ${fee.toLocaleString("en-PK")}`;
  }

  if (next === "Ready for Pickup" || next === "Shipped") {
    if (!order.packed) return "Tick the picking & packing checklist first.";
  }

  if (next === "Shipped") {
    const courier = details.courier?.trim() ?? "";
    const tracking = details.trackingReference?.trim() ?? "";
    if (!courier || !tracking) return "Enter the courier and tracking reference before shipping.";
    updated = { ...updated, courier, trackingReference: tracking };
    note = `${courier} · ${tracking}`;
  }

  if (next === "Delivered") {
    // Bank transfer and online payments must be confirmed before handing over the goods.
    if (order.paymentMethod !== "COD" && order.paymentStatus !== "Paid") {
      return "Record the customer's payment before marking this order delivered.";
    }

    const result = completeSale({
      customer: null,
      customerName: order.customerName,
      lines: order.items.map((item) => ({
        productId: item.productId,
        name: item.productName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
      discount: 0,
      deliveryFee: order.deliveryFee,
      paymentMethod: salePaymentMethod[order.paymentMethod],
      paidNow: 0,
      cashier: user,
      orderId: order.id,
      orderNumber: order.orderNumber,
    });

    if ("error" in result) return result.error;

    updated = { ...updated, saleId: result.sale.id, invoiceNumber: result.sale.invoiceNumber, paymentStatus: "Paid" };
    note = `Invoice ${result.sale.invoiceNumber}`;
  }

  if (next === "Cancelled" || next === "Returned") {
    const reason = details.reason?.trim() ?? "";
    if (reason.length < 5) return "Please enter a clear reason.";
    updated.cancelReason = reason;
    note = reason;

    if (next === "Returned") {
      if (!order.saleId) return "This order has no sale to reverse.";
      const error = cancelSale(order.saleId, `Online order ${order.orderNumber} returned: ${reason}`, user);
      if (error) return error;
      updated.paymentStatus = "Refunded";
    } else if (order.paymentStatus === "Paid") {
      // Paid by bank/online before cancelling: the money has to go back.
      updated.paymentStatus = "Refunded";
      note = `${reason} · payment to be refunded`;
    }

    logAudit(user, `Online order ${next.toLowerCase()}`, `${order.orderNumber}: ${reason}`);
  }

  saveOrder(addHistory(updated, next, user, note));
  return null;
}

/** Staff confirm a bank transfer / online payment was received. */
export function recordOrderPayment(orderId: string, reference: string, user: string): string | null {
  const order = orderStore.load().find((item) => item.id === orderId);
  if (!order) return "Order not found.";
  if (order.paymentStatus !== "Unpaid") return "This order is not waiting for payment.";
  if (order.paymentMethod === "COD") return "Cash on delivery is collected when the order is delivered.";
  if (reference.trim().length < 3) return "Enter the bank or payment reference.";

  saveOrder(
    addHistory(
      { ...order, paymentStatus: "Paid", paymentReference: reference.trim() },
      "Payment received",
      user,
      `${order.paymentMethod} · ${reference.trim()}`
    )
  );
  return null;
}

/** Picking & packing checklist (Module 23). */
export function setOrderPacked(orderId: string, packed: boolean, user: string) {
  const order = orderStore.load().find((item) => item.id === orderId);
  if (!order || order.status !== "Preparing") return;
  saveOrder(addHistory({ ...order, packed }, packed ? "Picked & packed" : "Packing undone", user));
}