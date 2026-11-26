import { createLocalStore } from "@/lib/localStore";
import { logAudit } from "@/data/audit-logs/auditLogs";
import {
  inventoryStore,
  saveInventory,
  allocateFefo,
  todayISO,
  type StockMovement,
} from "@/data/inventory/ledger";
import {
  creditStore,
  getCustomerBalance,
  type MoneyMethod,
} from "@/data/credit-ledger/creditLedger";
import { WALK_IN, type Customer } from "@/data/customers/customers";
import { getBusinessSettings } from "@/data/settings/businessSettings";
import { orderStore, getReservedQuantity } from "@/data/orders/orders";
import { returnStore } from "@/data/returns/returns";

/*
 * POS & Sales (Module 11).
 * Completing a sale: takes stock from batches in FEFO order (never expired),
 * records Sale movements, and for credit sales adds a Credit sale entry
 * to the customer ledger. Sales are never deleted — they are cancelled with
 * reverse entries.
 */

export type SalePaymentMethod = MoneyMethod | "Credit";

export const salePaymentMethods: SalePaymentMethod[] = ["Cash", "Bank", "Card", "Credit"];

export type SaleLine = {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  /** Batches the stock came from (FEFO). */
  allocations: { batchId: string; batchNumber: string; quantity: number; unitCost: number }[];
};

export type Sale = {
  id: string;
  invoiceNumber: string;
  /** ISO date */
  date: string;
  time: string;
  customerId: string | null;
  customerName: string;
  items: SaleLine[];
  discount: number;
  /** Delivery charge for online orders. */
  deliveryFee?: number;
  /** Online order this sale came from. */
  orderNumber?: string;
  paymentMethod: SalePaymentMethod;
  /** Money received at the counter. For credit sales the rest goes to the customer ledger. */
  paidAmount: number;
  dueDate?: string;
  status: "Completed" | "Cancelled";
  cashier: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
};

export const saleStore = createLocalStore<Sale[]>(
  "agribusiness-demo-sales-v2",
  [],
  Array.isArray
);

export function formatSaleCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function getSaleSubtotal(sale: Pick<Sale, "items">) {
  return sale.items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
}

export function getSaleTotal(sale: Pick<Sale, "items" | "discount" | "deliveryFee">) {
  return Math.max(0, getSaleSubtotal(sale) - sale.discount) + (sale.deliveryFee ?? 0);
}

/** Cost of goods sold, from the batch costs used. */
export function getSaleCost(sale: Pick<Sale, "items">) {
  return sale.items.reduce(
    (total, item) =>
      total + item.allocations.reduce((sum, part) => sum + part.quantity * part.unitCost, 0),
    0
  );
}

/** Amount put on the customer's credit ledger. */
export function getSaleCreditAmount(sale: Sale) {
  return sale.paymentMethod === "Credit" ? getSaleTotal(sale) - sale.paidAmount : 0;
}

/** Invoice prefix and starting number come from Business Settings. Numbers never go backwards. */
function nextInvoiceNumber(sales: Sale[]) {
  const settings = getBusinessSettings();
  const last = sales.reduce((max, sale) => Math.max(max, Number(sale.invoiceNumber.replace(/\D/g, "")) || 0), 0);
  return `${settings.invoicePrefix}-${Math.max(last + 1, settings.nextInvoiceNumber)}`;
}

function nowTime() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export type CheckoutLine = {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number;
};

export type CheckoutInput = {
  customer: Customer | null;
  lines: CheckoutLine[];
  discount: number;
  paymentMethod: SalePaymentMethod;
  /** Only used for credit sales: amount paid now in cash. */
  paidNow: number;
  dueDate?: string;
  cashier: string;
  /** Online orders: customer name, delivery fee and the order that reserved this stock. */
  customerName?: string;
  deliveryFee?: number;
  orderId?: string;
  orderNumber?: string;
};

/** Completes a sale. Returns an error message or the saved sale. */
export function completeSale(input: CheckoutInput): { error: string } | { sale: Sale } {
  const lines = input.lines.filter((line) => line.quantity > 0);
  if (lines.length === 0) return { error: "The cart is empty." };

  if (lines.some((line) => !Number.isInteger(line.quantity))) {
    return { error: "Quantities must be whole numbers." };
  }

  const subtotal = lines.reduce((total, line) => total + line.quantity * line.unitPrice, 0);
  if (!Number.isFinite(input.discount) || input.discount < 0 || input.discount > subtotal) {
    return { error: "Discount cannot be negative or more than the subtotal." };
  }
  const deliveryFee = input.deliveryFee ?? 0;
  const total = subtotal - input.discount + deliveryFee;

  // Credit sales must identify a real, active customer and stay within the credit limit.
  const isCredit = input.paymentMethod === "Credit";
  const paidAmount = isCredit ? input.paidNow : total;

  if (isCredit) {
    if (!input.customer) return { error: "Credit sales need a real customer, not walk-in." };
    if (input.customer.status !== "Active") return { error: "This customer is inactive." };
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount >= total) {
      return { error: "Amount paid now must be zero or more and less than the total." };
    }

    const balance = getCustomerBalance(input.customer.id, creditStore.load());
    const newBalance = balance + (total - paidAmount);
    if (newBalance > input.customer.creditLimit) {
      return {
        error: `Credit limit exceeded: balance would be Rs. ${newBalance.toLocaleString("en-PK")} (limit Rs. ${input.customer.creditLimit.toLocaleString("en-PK")}).`,
      };
    }
  }

  // Stock: FEFO allocation from non-expired batches. Blocks quantities above sellable stock.
  const inventory = inventoryStore.load();
  const orders = orderStore.load();
  const items: SaleLine[] = [];

  for (const line of lines) {
    // Units held by open online orders cannot be sold at the counter.
    const reserved = getReservedQuantity(orders, line.productId, input.orderId);
    const reservedCheck = allocateFefo(inventory, line.productId, line.quantity + reserved);
    if (reserved > 0 && !reservedCheck) {
      return { error: `Not enough stock for ${line.name}: ${reserved} units are reserved for online orders.` };
    }

    const allocations = allocateFefo(inventory, line.productId, line.quantity);
    if (!allocations) {
      return { error: `Not enough sellable stock for ${line.name}. Expired batches cannot be sold.` };
    }
    items.push({ ...line, allocations });
  }

  const sales = saleStore.load();
  const sale: Sale = {
    id: crypto.randomUUID(),
    invoiceNumber: nextInvoiceNumber(sales),
    date: todayISO(),
    time: nowTime(),
    customerId: input.customer?.id ?? null,
    customerName: input.customer?.name ?? input.customerName ?? WALK_IN,
    items,
    discount: input.discount,
    deliveryFee: deliveryFee || undefined,
    orderNumber: input.orderNumber,
    paymentMethod: input.paymentMethod,
    paidAmount,
    dueDate: isCredit ? input.dueDate || undefined : undefined,
    status: "Completed",
    cashier: input.cashier,
  };

  const movements: StockMovement[] = items.flatMap((item) =>
    item.allocations.map((part) => ({
      id: crypto.randomUUID(),
      date: sale.date,
      productId: item.productId,
      batchId: part.batchId,
      type: "Sale" as const,
      quantity: -part.quantity,
      reference: sale.invoiceNumber,
      recordedBy: input.cashier,
    }))
  );

  saveInventory({ ...inventory, movements: [...inventory.movements, ...movements] });

  if (isCredit && total - paidAmount > 0) {
    creditStore.save([
      ...creditStore.load(),
      {
        id: crypto.randomUUID(),
        customerId: sale.customerId as string,
        date: sale.date,
        reference: sale.invoiceNumber,
        type: "Credit sale",
        amount: total - paidAmount,
        invoiceNumber: sale.invoiceNumber,
        dueDate: sale.dueDate,
        recordedBy: input.cashier,
      },
    ]);
  }

  saleStore.save([sale, ...sales]);
  return { sale };
}

/**
 * Cancels a completed sale with reverse entries: stock goes back to the same
 * batches, the credit entry is reversed, and money taken is shown as a refund.
 */
export function cancelSale(saleId: string, reason: string, user: string): string | null {
  const sales = saleStore.load();
  const sale = sales.find((item) => item.id === saleId);

  if (!sale || sale.status !== "Completed") return "Only completed sales can be cancelled.";
  if (reason.trim().length < 5) return "Please enter a clear cancellation reason.";

  // Items already returned (or waiting for approval) would come back to stock twice.
  const hasReturns = returnStore
    .load()
    .some((record) => record.sourceId === sale.id && record.status !== "Rejected");
  if (hasReturns) {
    return "This invoice has returns. Handle the remaining items with a customer return instead of cancelling.";
  }

  const date = todayISO();
  const inventory = inventoryStore.load();

  saveInventory({
    ...inventory,
    movements: [
      ...inventory.movements,
      ...sale.items.flatMap((item) =>
        item.allocations.map((part) => ({
          id: crypto.randomUUID(),
          date,
          productId: item.productId,
          batchId: part.batchId,
          type: "Sale cancelled" as const,
          quantity: part.quantity,
          reference: sale.invoiceNumber,
          reason: reason.trim(),
          recordedBy: user,
        }))
      ),
    ],
  });

  const credit = getSaleCreditAmount(sale);
  if (credit > 0 && sale.customerId) {
    creditStore.save([
      ...creditStore.load(),
      {
        id: crypto.randomUUID(),
        customerId: sale.customerId,
        date,
        reference: sale.invoiceNumber,
        type: "Sale cancelled",
        amount: -credit,
        invoiceNumber: sale.invoiceNumber,
        note: reason.trim(),
        recordedBy: user,
      },
    ]);
  }

  saleStore.save(
    sales.map((item) =>
      item.id === saleId
        ? { ...item, status: "Cancelled", cancelledAt: date, cancelledBy: user, cancelReason: reason.trim() }
        : item
    )
  );

  logAudit(user, "Sale cancelled", `${sale.invoiceNumber} (${formatSaleCurrency(getSaleTotal(sale))}): ${reason.trim()}`);
  return null;
}