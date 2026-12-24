/*
 * Payments & cash (Module 13).
 * Everything here comes from the database: GET /api/cash (one day) and GET /api/cash/closures.
 * Money records are not stored separately: the API builds them from the invoices
 * and payments that caused them (sales, customer payments, supplier payments,
 * purchases paid on invoice, expenses, refunds, return refunds). Payments stay separate from
 * invoices so partial payments work.
 */

export type CashPaymentMethod = "Cash" | "Bank" | "Card";

export type CashTransactionType =
  | "Sale"
  | "Credit payment"
  | "Supplier payment"
  | "Expense"
  | "Refund"
  | "Supplier refund";

export type CashTransaction = {
  id: string;
  date: string;
  time: string;
  reference: string;
  party: string;
  method: CashPaymentMethod;
  amount: number;
  type: CashTransactionType;
  direction: "In" | "Out";
};

export type CashClosure = {
  date: string;
  openingCash: number;
  expectedCash: number;
  countedCash: number;
  variance: number;
  closedAt: string;
  closedBy: string;
  notes?: string;
};

export function formatCashCurrency(amount: number) {
  return `Rs. ${amount.toLocaleString("en-PK", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}