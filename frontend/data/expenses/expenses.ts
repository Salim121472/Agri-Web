/*
 * Expenses (Module 15). Non-product costs used for net profit and the cash summary.
 * The records come from the API: see hooks/useExpenseList.ts and redux/services/expensesApi.ts.
 */

export type ExpenseCategory =
  | "Transport"
  | "Utilities"
  | "Salaries"
  | "Rent"
  | "Maintenance"
  | "Delivery"
  | "Other";

export const expenseCategories: ExpenseCategory[] = [
  "Transport", "Utilities", "Salaries", "Rent", "Maintenance", "Delivery", "Other",
];

export type ExpensePaymentMethod = "Cash" | "Bank" | "Card";

export type Expense = {
  id: string;
  /** e.g. "EXP-0001". Given by the API. */
  reference: string;
  /** ISO date */
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paidVia: ExpensePaymentMethod;
  notes?: string;
  /** File name of the receipt (the file itself is saved once file storage is added). */
  receiptName?: string;
  recordedBy?: string;
};

export function formatExpenseCurrency(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;
}

/** Totals per category for one month (YYYY-MM). */
export function getMonthlySummary(items: Expense[], month: string) {
  const monthly = items.filter((item) => item.date.startsWith(month));
  const byCategory = new Map<ExpenseCategory, number>();

  for (const item of monthly) {
    byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + item.amount);
  }

  const largest = [...byCategory.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    total: monthly.reduce((sum, item) => sum + item.amount, 0),
    count: monthly.length,
    largestCategory: largest?.[0] ?? null,
    largestAmount: largest?.[1] ?? 0,
    byCategory,
  };
}