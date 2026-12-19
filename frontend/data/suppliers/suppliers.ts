import { createLocalStore } from "@/lib/localStore";
import {
  getPurchaseTotal,
  type Purchase,
} from "@/data/purchases/purchases";
import type { SupplierPayment } from "@/data/payments/supplierPayments";
import type { ReturnRecord } from "@/data/returns/returns";

/*
 * Suppliers (Module 8).
 * Totals, payables, last purchase and products supplied are calculated
 * from purchases, supplier payments and supplier returns — never typed in by hand.
 */

export type SupplierStatus = "Active" | "Inactive";

export type Supplier = {
  id: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  address?: string;
  /** Amount already owed when the supplier was added to the system. */
  openingPayable: number;
  status: SupplierStatus;
};

/**
 * Browser-saved suppliers. Empty: real suppliers come from the database (GET /api/suppliers, Module 8).
 * The demo suppliers were removed.
 */
export const initialSuppliers: Supplier[] = [];

/** @deprecated Fixed demo list. Use supplierStore / useSuppliers() for live data. */
export const suppliers = initialSuppliers;

export const supplierStore = createLocalStore<Supplier[]>(
  "agribusiness-demo-suppliers-v3",
  initialSuppliers,
  Array.isArray
);

export function formatSupplierCurrency(amount: number) {
  if (amount >= 1_000_000) {
    return `Rs. ${(amount / 1_000_000).toFixed(2)}M`;
  }

  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

export type SupplierSummary = {
  purchaseCount: number;
  totalPurchases: number;
  payable: number;
  lastPurchase: string | null;
  /** Product ids received from this supplier. */
  productIds: string[];
};

export function getSupplierSummary(
  supplier: Supplier,
  purchases: Purchase[],
  payments: SupplierPayment[],
  returns: ReturnRecord[] = []
): SupplierSummary {
  const received = purchases.filter(
    (purchase) => purchase.supplierId === supplier.id && purchase.status === "Received"
  );

  const totalPurchases = received.reduce(
    (total, purchase) => total + getPurchaseTotal(purchase),
    0
  );

  const unpaidOnInvoices = received.reduce(
    (total, purchase) => total + getPurchaseTotal(purchase) - purchase.paidAmount,
    0
  );

  const paidLater = payments
    .filter((payment) => payment.supplierId === supplier.id)
    .reduce((total, payment) => total + payment.amount, 0);

  // Completed supplier returns settled as credit reduce what the shop owes.
  const returnCredit = returns
    .filter(
      (record) =>
        record.type === "Supplier return" &&
        record.status === "Completed" &&
        record.resolution === "Credit" &&
        record.partyId === supplier.id
    )
    .reduce((total, record) => total + record.value, 0);

  return {
    purchaseCount: received.length,
    totalPurchases,
    payable: Math.max(0, supplier.openingPayable + unpaidOnInvoices - paidLater - returnCredit),
    lastPurchase:
      received.map((purchase) => purchase.invoiceDate).sort().at(-1) ?? null,
    productIds: Array.from(
      new Set(received.flatMap((purchase) => purchase.items.map((item) => item.productId)))
    ),
  };
}