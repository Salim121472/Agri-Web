
import type { Metadata } from "next";

import ExpensesView from "@/components/expenses/ExpensesView";
import AddExpenseForm from "@/components/expenses/AddExpenseForm";

export const metadata: Metadata = {
  title: "Expenses | Agribusiness",
  description:
    "Track business expenses, operating costs, categories and payment methods.",
};

type ExpensesPageProps = {
  searchParams: Promise<{
    view?: string;
  }>;
};

export default async function ExpensesPage({
  searchParams,
}: ExpensesPageProps) {
  const { view } = await searchParams;

  if (view === "new") {
    return <AddExpenseForm />;
  }

  return <ExpensesView />;
}
