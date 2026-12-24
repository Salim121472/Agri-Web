import { useMemo } from "react";

import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetExpensesQuery } from "@/redux/services/expensesApi";
import type { ApiExpense } from "@/types/expenses";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_EXPENSES: ApiExpense[] = [];

/** Every expense of the month, not only the latest 500 (the API default). */
const EXPENSE_LIMIT = 5000;

/**
 * Expenses (Module 15) of one month (YYYY-MM), newest first, from GET /api/expenses for roles with
 * "expenses.view". Reversed expenses are kept in the list with `reversed: true`; they never count.
 */
export function useExpenseList(month: string) {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("expenses.view");

  const { currentData, error } = useGetExpensesQuery(
    { month: month || undefined, includeReversed: true, limit: EXPENSE_LIMIT },
    { skip: !canLoad }
  );
  const expenses = canLoad ? (currentData ?? NO_EXPENSES) : NO_EXPENSES;

  return {
    /** Every expense, reversed ones included (marked). */
    expenses,
    /** Expenses that count in the totals (reversed ones left out). */
    activeExpenses: useMemo(() => expenses.filter((expense) => !expense.reversed), [expenses]),
    isLoading: status === "loading" || (canLoad && !currentData && !error),
    error: canLoad ? error : undefined,
  };
}