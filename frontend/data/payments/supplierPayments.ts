import { createLocalStore } from "@/lib/localStore";


export type SupplierPaymentMethod =
  | "Cash"
  | "Bank Transfer"
  | "Card";

export type SupplierPayment = {
  id: string;
  supplierId: string;
  date: string;
  reference: string;
  invoiceReference?: string;
  method: SupplierPaymentMethod;
  amount: number;
  balanceAfter: number;
  notes?: string;
  /** Module 13 API: a wrong payment that was reversed. It stays in the history but never counts as paid. */
  reversed?: boolean;
};

/**
 * Fixed payments shown after the browser-saved ones. Empty: real payments come from the database
 * (GET /api/supplier-payments, Module 13). The demo payments were removed.
 */
export const initialSupplierPayments: SupplierPayment[] = [];

export function formatPaymentCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPaymentDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(year, month - 1, day));
}

/**
 * Supplier payments recorded in the app (after the demo history above).
 * These reduce supplier payables. Replace with the NestJS payments API later.
 */
export const supplierPaymentStore = createLocalStore<SupplierPayment[]>(
  "agribusiness-demo-supplier-payments-v3",
  [],
  Array.isArray
);