/*
 * Supplier payments (Module 13). They come from the database (GET /api/supplier-payments) and
 * lower the supplier payable. A wrong payment is reversed, never deleted.
 */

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