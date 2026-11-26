import { createLocalStore } from "@/lib/localStore";

/* Expenses (Module 15). Non-product costs used for net profit and the cash summary. */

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
  /** ISO date */
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paidVia: ExpensePaymentMethod;
  notes?: string;
  /** File name of the receipt (uploaded to storage once the backend exists). */
  receiptName?: string;
  recordedBy?: string;
};

export const initialExpenses: Expense[] = [
  { id: "1", date: "2026-10-07", category: "Transport", description: "Delivery fuel", amount: 8500, paidVia: "Cash" },
  { id: "2", date: "2026-10-05", category: "Utilities", description: "Electricity bill", amount: 32000, paidVia: "Bank" },
  { id: "3", date: "2026-10-01", category: "Salaries", description: "Staff payroll", amount: 160000, paidVia: "Bank" },
  { id: "4", date: "2026-10-01", category: "Rent", description: "Shop rent", amount: 70000, paidVia: "Bank" },
];

/** @deprecated Fixed demo list. Use expenseStore for live data. */
export const expenses = initialExpenses;

export const expenseStore = createLocalStore<Expense[]>(
  "agribusiness-demo-expenses-v2",
  initialExpenses,
  Array.isArray
);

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