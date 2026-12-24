import { authApi } from "@/redux/services/authApi";
import type {
  ApiExpense,
  ExpenseInput,
  ExpenseListQuery,
  ReverseExpenseRequest,
} from "@/types/expenses";

/*
 * Module 15 — Expenses API (every route needs "expenses.view").
 * injectEndpoints adds these to the same API as auth, so they share the base URL,
 * the "Authorization: Bearer" header and the automatic token refresh in authApi.ts.
 *
 * Tags: saving or reversing an expense reloads the expenses ("Expense"). The Expenses page,
 * Payments & Cash, Close Cash Day and the reports all read that list, so they update too.
 */
export const expensesApi = authApi
  .enhanceEndpoints({ addTagTypes: ["Expense"] })
  .injectEndpoints({
    endpoints: (builder) => ({
      /** Expenses, newest first. Reversed ones are left out unless includeReversed is true. */
      getExpenses: builder.query<ApiExpense[], ExpenseListQuery | void>({
        query: (params) => ({ url: "/expenses", params: params ?? undefined }),
        providesTags: ["Expense"],
      }),

      createExpense: builder.mutation<ApiExpense, ExpenseInput>({
        query: (body) => ({ url: "/expenses", method: "POST", body }),
        invalidatesTags: ["Expense"],
      }),

      /** Undoes a wrong expense. It stays in the history and stops counting. */
      reverseExpense: builder.mutation<ApiExpense, ReverseExpenseRequest>({
        query: ({ id, ...body }) => ({ url: `/expenses/${id}/reverse`, method: "POST", body }),
        invalidatesTags: ["Expense"],
      }),
    }),
  });

export const {
  useGetExpensesQuery,
  useCreateExpenseMutation,
  useReverseExpenseMutation,
} = expensesApi;