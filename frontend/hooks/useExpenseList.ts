import type { Expense } from "@/data/expenses/expenses";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useGetExpensesQuery } from "@/redux/services/expensesApi";

/** Same empty list every render while loading, so screens do not re-render for nothing. */
const NO_EXPENSES: Expense[] = [];

/** Reports and the cash summary need every expense, not only the latest 500 (the API default). */
const EXPENSE_LIMIT = 5000;

/**
 * Expenses (Module 15), newest first, from GET /api/expenses for roles with "expenses.view".
 * Reversed expenses are not in the list, so they never count in a total.
 * Used by the Expenses page, Payments & Cash, Close Cash Day and the reports. They all send
 * the same request, so RTK Query loads it only once.
 */
export function useExpenseList() {
  const { status, session, can } = useAuthSession();
  const canLoad = status === "signed-in" && session?.mfaEnabled === true && can("expenses.view");

  const query = useGetExpensesQuery({ limit: EXPENSE_LIMIT }, { skip: !canLoad });

  return {
    expenses: canLoad ? (query.data ?? NO_EXPENSES) : NO_EXPENSES,
    isLoading: status === "loading" || (canLoad && query.isLoading),
    error: canLoad ? query.error : undefined,
  };
}