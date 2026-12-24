import type { Expense, ExpenseCategory, ExpensePaymentMethod } from "@/data/expenses/expenses";

/*
 * Module 15 API shapes (NestJS /api/expenses).
 * They match backend/src/expenses/expenses.service.ts and dto/expenses.dto.ts.
 */

/** GET /api/expenses — the same Expense shape the screens use, plus the file link and reversal details. */
export type ApiExpense = Expense & {
  receiptUrl?: string;
  reversed?: boolean;
  reversedAt?: string;
  reversedBy?: string;
  reverseReason?: string;
  createdAt: string;
};

/** GET /api/expenses?... — all optional. */
export type ExpenseListQuery = {
  search?: string;
  /** YYYY-MM */
  month?: string;
  category?: ExpenseCategory;
  paidVia?: ExpensePaymentMethod;
  /** YYYY-MM-DD */
  from?: string;
  to?: string;
  includeReversed?: boolean;
  limit?: number;
};

/** POST /api/expenses — the Add Expense form. The API gives the reference and saves who recorded it. */
export type ExpenseInput = {
  /** YYYY-MM-DD, default today. */
  date?: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  paidVia: ExpensePaymentMethod;
  notes?: string;
  /** File name of the receipt, shown in the table. */
  receiptName?: string;
  /** Path from POST /api/files/expenses. */
  receiptUrl?: string;
};

/** POST /api/expenses/:id/reverse */
export type ReverseExpenseRequest = { id: string; reason: string };