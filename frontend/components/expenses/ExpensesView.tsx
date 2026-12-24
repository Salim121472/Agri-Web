"use client";

import Link from "next/link";
import { useState } from "react";
import { Receipt, Plus } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import {
  expenseCategories,
  formatExpenseCurrency,
  getMonthlySummary,
} from "@/data/expenses/expenses";
import { todayISO } from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useExpenseList } from "@/hooks/useExpenseList";

export default function ExpensesView() {
  // Expenses from the API (Module 15).
  const { expenses, isLoading, error } = useExpenseList();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [category, setCategory] = useState("All");

  const summary = getMonthlySummary(expenses, month);
  const rows = expenses
    .filter((item) => item.date.startsWith(month) && (category === "All" || item.category === category))
    .sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Finance", href: "/dashboard" },
          { label: "Expenses" },
        ]}
        eyebrow="Expenses"
        icon={Receipt}
        title="Expenses"
        description="Rent, salaries, electricity, transport and other costs. Used for net profit and the cash summary."
        actions={
          <Link href="/dashboard/expenses?view=new" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white">
            <Plus size={17} /> Add Expense
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-[#667368]">
          Month
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="ml-2 h-10 rounded-lg border border-[#DCE4DC] px-3 text-sm" />
        </label>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category" className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm">
          <option value="All">All categories</option>
          {expenseCategories.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          ["Total this month", formatExpenseCurrency(summary.total)],
          ["Expenses recorded", String(summary.count)],
          ["Largest category", summary.largestCategory ? `${summary.largestCategory} · ${formatExpenseCurrency(summary.largestAmount)}` : "—"],
        ].map(([label, value]) => (
          <section key={label} className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <p className="text-xs font-semibold text-[#718075]">{label}</p>
            <p className="mt-2 text-xl font-bold text-[#192B20]">{value}</p>
          </section>
        ))}
      </div>

      {summary.byCategory.size > 0 && (
        <div className="flex flex-wrap gap-2">
          {[...summary.byCategory.entries()].map(([name, amount]) => (
            <span key={name} className="rounded-full border border-[#DCE4DC] bg-white px-3 py-1.5 text-xs">
              {name}: <strong>{formatExpenseCurrency(amount)}</strong>
            </span>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {["Date", "Category", "Description", "Paid via", "Amount", "Receipt", "By"].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-3 whitespace-nowrap">{formatDate(item.date)}</td>
                <td className="px-5 py-3">{item.category}</td>
                <td className="px-5 py-3">
                  {item.description}
                  {item.notes && <span className="block text-xs text-[#718075]">{item.notes}</span>}
                </td>
                <td className="px-5 py-3">{item.paidVia}</td>
                <td className="px-5 py-3 font-semibold">{formatExpenseCurrency(item.amount)}</td>
                <td className="px-5 py-3 text-xs">{item.receiptName ?? "—"}</td>
                <td className="px-5 py-3 text-xs">{item.recordedBy ?? "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="py-12 text-center text-sm text-[#718075]">{isLoading ? "Loading expenses..." : error ? getApiErrorMessage(error) : "No expenses for this month."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}