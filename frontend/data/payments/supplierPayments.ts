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

export const initialSupplierPayments: SupplierPayment[] = [
  {
    id: "sp-001",
    supplierId: "1",
    date: "2026-10-07",
    reference: "PAY-S-0091",
    method: "Bank Transfer",
    amount: 50000,
    balanceAfter: 120000,
  },
  {
    id: "sp-002",
    supplierId: "3",
    date: "2026-10-05",
    reference: "PAY-S-0090",
    method: "Cash",
    amount: 25000,
    balanceAfter: 86000,
  },
  {
    id: "sp-003",
    supplierId: "2",
    date: "2026-09-30",
    reference: "PAY-S-0088",
    method: "Bank Transfer",
    amount: 40000,
    balanceAfter: 0,
  },
];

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
  "agribusiness-demo-supplier-payments-v2",
  [],
  Array.isArray
);