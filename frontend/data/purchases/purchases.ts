import { todayISO } from "@/data/inventory/ledger";

/*
 * Purchasing (Module 9).
 * Purchases come from the database (GET /api/purchases). A purchase starts as a Draft (no stock).
 * When it is received, the API creates one batch per line and a "Purchase" movement in the
 * stock ledger, so stock, batches and supplier payables all come from the same records.
 */

export type PurchaseStatus = "Draft" | "Received" | "Cancelled";
export type PaymentStatus = "Unpaid" | "Partial" | "Paid";

export type PurchaseItem = {
  id: string;
  productId: string;
  quantity: number;
  unitCost: number;
  batchNumber: string;
  manufacturingDate?: string;
  /** ISO date */
  expiryDate: string;
};

export type Purchase = {
  id: string;
  purchaseNumber: string;
  supplierId: string;
  /** ISO date */
  invoiceDate: string;
  supplierInvoice: string;
  status: PurchaseStatus;
  items: PurchaseItem[];
  discount: number;
  additionalCosts: number;
  /** Paid to the supplier when the invoice was recorded. Later payments are in Payments. */
  paidAmount: number;
  /** How the amount paid on the invoice was paid. Empty when nothing was paid. */
  paymentMethod?: "Cash" | "Bank" | "Card";
  /** Paid later with supplier payments (Module 13) + approved supplier return credit (Module 14). */
  paidLater?: number;
  notes?: string;
  /** Path of the uploaded supplier invoice (picture or PDF). */
  invoiceAttachmentUrl?: string;
  receivedDate?: string;
};

export function formatPurchaseCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export function getPurchaseSubtotal(purchase: Pick<Purchase, "items">) {
  return purchase.items.reduce(
    (total, item) => total + item.quantity * item.unitCost,
    0
  );
}

/** Invoice total: items − discount + additional costs (freight, loading). */
export function getPurchaseTotal(
  purchase: Pick<Purchase, "items" | "discount" | "additionalCosts">
) {
  return getPurchaseSubtotal(purchase) - purchase.discount + purchase.additionalCosts;
}

/** Still owed on this invoice. A draft or cancelled purchase owes nothing. */
export function getBalanceDue(purchase: Purchase) {
  if (purchase.status !== "Received") return 0;
  return Math.max(0, getPurchaseTotal(purchase) - purchase.paidAmount - (purchase.paidLater ?? 0));
}

/** Paid on the invoice + paid later for it (see paidLater). */
export function getPaymentStatus(purchase: Purchase): PaymentStatus {
  const total = getPurchaseTotal(purchase);
  const paid = purchase.paidAmount + (purchase.paidLater ?? 0);
  if (paid <= 0) return "Unpaid";
  return paid >= total ? "Paid" : "Partial";
}

/** Checks a purchase before it is saved or received. Returns an error message or null. */
export function validatePurchase(purchase: Purchase, purchases: Purchase[]): string | null {
  if (!purchase.supplierId) return "Select a supplier.";
  if (!purchase.invoiceDate) return "Enter the invoice date.";
  if (!purchase.supplierInvoice.trim()) return "Enter the supplier invoice number.";

  const duplicateInvoice = purchases.some(
    (item) =>
      item.id !== purchase.id &&
      item.status !== "Cancelled" &&
      item.supplierId === purchase.supplierId &&
      item.supplierInvoice.trim().toLowerCase() === purchase.supplierInvoice.trim().toLowerCase()
  );
  if (duplicateInvoice) return "This supplier invoice number is already recorded.";

  if (purchase.items.length === 0) return "Add at least one product.";

  const seen = new Set<string>();

  for (const [index, item] of purchase.items.entries()) {
    const line = `Line ${index + 1}`;

    if (!item.productId) return `${line}: select a product.`;
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return `${line}: quantity must be a whole number above zero.`;
    }
    if (!Number.isFinite(item.unitCost) || item.unitCost < 0) {
      return `${line}: enter a valid unit cost.`;
    }
    if (!item.batchNumber.trim()) return `${line}: enter the batch number.`;
    if (!item.expiryDate) return `${line}: enter the expiry date.`;
    if (item.manufacturingDate && item.expiryDate <= item.manufacturingDate) {
      return `${line}: expiry must be after the manufacturing date.`;
    }
    if (item.expiryDate <= todayISO()) {
      return `${line}: this batch is already expired and cannot be received.`;
    }

    const key = `${item.productId}|${item.batchNumber.trim().toLowerCase()}`;
    if (seen.has(key)) return `${line}: the same batch is entered twice.`;
    seen.add(key);
  }

  const total = getPurchaseTotal(purchase);
  if (purchase.discount < 0 || purchase.discount > getPurchaseSubtotal(purchase)) {
    return "Discount cannot be negative or more than the items total.";
  }
  if (purchase.additionalCosts < 0) return "Additional costs cannot be negative.";
  if (purchase.paidAmount < 0 || purchase.paidAmount > total) {
    return "Amount paid must be between zero and the invoice total.";
  }
  if (purchase.paidAmount > 0 && !purchase.paymentMethod) {
    return "Select how the amount was paid: cash, bank transfer or card.";
  }

  return null;
}