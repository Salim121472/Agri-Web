import type { MoneyMethod } from "@/data/credit-ledger/creditLedger";

/*
 * POS & Sales (Module 11).
 * Sales come from the database (GET /api/sales). Completing a sale (POST /api/sales) takes stock
 * from batches in FEFO order (never expired) and, for credit sales, adds to the customer ledger.
 * Sales are never deleted — they are cancelled (POST /api/sales/:id/cancel) with reverse entries.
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

export function formatSaleCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function getSaleSubtotal(sale: Pick<Sale, "items">) {
  return sale.items.reduce((total, item) => total + item.quantity * item.unitPrice, 0);
}

export function getSaleTotal(sale: Pick<Sale, "items" | "discount" | "deliveryFee">) {
  return Math.max(0, getSaleSubtotal(sale) - sale.discount) + (sale.deliveryFee ?? 0);
}

/** Amount put on the customer's credit ledger. */
export function getSaleCreditAmount(sale: Sale) {
  return sale.paymentMethod === "Credit" ? getSaleTotal(sale) - sale.paidAmount : 0;
}