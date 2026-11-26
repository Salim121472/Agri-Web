import { createLocalStore } from "@/lib/localStore";
import { logAudit } from "@/data/audit-logs/auditLogs";
import {
  inventoryStore,
  saveInventory,
  isBatchNumberTaken,
  todayISO,
  type Batch,
  type StockMovement,
} from "@/data/inventory/ledger";

/*
 * Purchasing (Module 9).
 * A purchase starts as a Draft (no stock). Receiving it creates one batch per
 * line and a "Purchase" movement in the stock ledger, so stock, batches,
 * movement history and supplier payables all come from the same records.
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
  /** How the amount paid on the invoice was paid (default Bank). */
  paymentMethod?: "Cash" | "Bank" | "Card";
  notes?: string;
  receivedDate?: string;
};

const initialPurchases: Purchase[] = [
  {
    id: "pur-241",
    purchaseNumber: "PUR-000241",
    supplierId: "1",
    invoiceDate: "2026-10-07",
    supplierInvoice: "AG-8821",
    status: "Draft",
    discount: 0,
    additionalCosts: 0,
    paidAmount: 0,
    items: [
      { id: "i1", productId: "1", quantity: 20, unitCost: 1100, batchNumber: "B-2027-001", expiryDate: "2028-11-30" },
      { id: "i2", productId: "2", quantity: 15, unitCost: 1650, batchNumber: "B-2027-002", expiryDate: "2028-03-12" },
      { id: "i3", productId: "4", quantity: 10, unitCost: 3800, batchNumber: "B-2027-003", expiryDate: "2028-06-30" },
    ],
  },
  {
    id: "pur-240",
    purchaseNumber: "PUR-000240",
    supplierId: "2",
    invoiceDate: "2026-10-05",
    supplierInvoice: "FC-3310",
    status: "Received",
    receivedDate: "2026-10-05",
    discount: 0,
    additionalCosts: 0,
    paidAmount: 142600,
    items: [
      { id: "i1", productId: "3", quantity: 12, unitCost: 800, batchNumber: "B-2026-088", expiryDate: "2027-01-10" },
      { id: "i2", productId: "4", quantity: 35, unitCost: 3800, batchNumber: "B-2026-051", expiryDate: "2028-08-30" },
    ],
  },
  {
    id: "pur-239",
    purchaseNumber: "PUR-000239",
    supplierId: "3",
    invoiceDate: "2026-10-03",
    supplierInvoice: "NM-1107",
    status: "Draft",
    discount: 0,
    additionalCosts: 0,
    paidAmount: 0,
    items: [
      { id: "i1", productId: "5", quantity: 30, unitCost: 900, batchNumber: "B-2026-301", expiryDate: "2028-01-10" },
      { id: "i2", productId: "6", quantity: 10, unitCost: 1400, batchNumber: "B-2026-305", expiryDate: "2028-02-15" },
    ],
  },
];

export const purchaseStore = createLocalStore<Purchase[]>(
  "agribusiness-demo-purchases-v2",
  initialPurchases,
  Array.isArray
);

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

export function getPaymentStatus(purchase: Purchase): PaymentStatus {
  const total = getPurchaseTotal(purchase);
  if (purchase.paidAmount <= 0) return "Unpaid";
  return purchase.paidAmount >= total ? "Paid" : "Partial";
}

export function nextPurchaseNumber(purchases: Purchase[]) {
  const last = purchases.reduce((max, item) => {
    const value = Number(item.purchaseNumber.replace(/\D/g, ""));
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);

  return `PUR-${String(last + 1).padStart(6, "0")}`;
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

  const inventory = inventoryStore.load();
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

    if (purchase.status === "Draft" && isBatchNumberTaken(inventory, item.productId, item.batchNumber)) {
      return `${line}: batch ${item.batchNumber} already exists for this product.`;
    }
  }

  const total = getPurchaseTotal(purchase);
  if (purchase.discount < 0 || purchase.discount > getPurchaseSubtotal(purchase)) {
    return "Discount cannot be negative or more than the items total.";
  }
  if (purchase.additionalCosts < 0) return "Additional costs cannot be negative.";
  if (purchase.paidAmount < 0 || purchase.paidAmount > total) {
    return "Amount paid must be between zero and the invoice total.";
  }

  return null;
}

/** Saves a new or edited draft. */
export function saveDraftPurchase(purchase: Purchase, recordedBy?: string): string | null {
  const purchases = purchaseStore.load();
  const error = validatePurchase(purchase, purchases);
  if (error) return error;

  const exists = purchases.some((item) => item.id === purchase.id);
  if (exists && purchases.find((item) => item.id === purchase.id)?.status !== "Draft") {
    return "Only draft purchases can be edited.";
  }

  purchaseStore.save(
    exists
      ? purchases.map((item) => (item.id === purchase.id ? purchase : item))
      : [purchase, ...purchases]
  );

  if (exists) {
    logAudit(recordedBy ?? "Unknown", "Purchase edited", `${purchase.purchaseNumber}: total ${formatPurchaseCurrency(getPurchaseTotal(purchase))}`);
  }

  return null;
}

/** Receives a draft: creates batches and Purchase movements in the stock ledger. */
export function receivePurchase(purchaseId: string, recordedBy: string): string | null {
  const purchases = purchaseStore.load();
  const purchase = purchases.find((item) => item.id === purchaseId);

  if (!purchase) return "Purchase not found.";
  if (purchase.status !== "Draft") return "Only draft purchases can be received.";

  const error = validatePurchase(purchase, purchases);
  if (error) return error;

  const inventory = inventoryStore.load();
  const date = todayISO();

  const batches: Batch[] = purchase.items.map((item) => ({
    id: crypto.randomUUID(),
    productId: item.productId,
    batchNumber: item.batchNumber.trim(),
    supplierId: purchase.supplierId,
    purchaseId: purchase.id,
    manufacturingDate: item.manufacturingDate,
    expiryDate: item.expiryDate,
    receivedDate: date,
    unitCost: item.unitCost,
  }));

  const movements: StockMovement[] = purchase.items.map((item, index) => ({
    id: crypto.randomUUID(),
    date,
    productId: item.productId,
    batchId: batches[index].id,
    type: "Purchase",
    quantity: item.quantity,
    reference: purchase.purchaseNumber,
    recordedBy,
  }));

  saveInventory({
    batches: [...inventory.batches, ...batches],
    movements: [...inventory.movements, ...movements],
  });

  purchaseStore.save(
    purchases.map((item) =>
      item.id === purchase.id
        ? { ...item, status: "Received", receivedDate: date }
        : item
    )
  );

  logAudit(recordedBy, "Purchase received", `${purchase.purchaseNumber}: ${purchase.items.length} batches added to stock`);
  return null;
}

/** Drafts can be cancelled; received purchases need a supplier return instead. */
export function cancelPurchase(purchaseId: string, recordedBy = "Unknown"): string | null {
  const purchases = purchaseStore.load();
  const purchase = purchases.find((item) => item.id === purchaseId);

  if (!purchase || purchase.status !== "Draft") return "Only draft purchases can be cancelled.";

  purchaseStore.save(
    purchases.map((item) =>
      item.id === purchaseId ? { ...item, status: "Cancelled" } : item
    )
  );

  logAudit(recordedBy, "Purchase cancelled", purchase.purchaseNumber);
  return null;
}