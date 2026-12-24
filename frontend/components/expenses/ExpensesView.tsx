"use client";

import Link from "next/link";
import { useState } from "react";
import { Receipt, Plus } from "lucide-react";

import FileLink from "@/components/ui/FileLink";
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
import { useReverseExpenseMutation } from "@/redux/services/expensesApi";

export default function ExpensesView() {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [category, setCategory] = useState("All");
  // Expenses of this month from the API (Module 15). Reversed ones are shown but never counted.
  const { expenses, activeExpenses, isLoading, error } = useExpenseList(month);

  // Reversing a wrong expense.
  const [reverseOnApi, { isLoading: isReversing }] = useReverseExpenseMutation();
  const [reverseId, setReverseId] = useState("");
  const [reverseReason, setReverseReason] = useState("");
  const [reverseError, setReverseError] = useState("");
  const [message, setMessage] = useState("");

  const summary = getMonthlySummary(activeExpenses, month);
  const rows = expenses
    .filter((item) => item.date.startsWith(month) && (category === "All" || item.category === category))
    .sort((a, b) => b.date.localeCompare(a.date));
  const reverseItem = rows.find((item) => item.id === reverseId && !item.reversed);

  /** POST /api/expenses/:id/reverse — undo a wrong expense. Nothing is deleted. */
  async function handleReverse() {
    setReverseError("");
    setMessage("");
    if (reverseReason.trim().length < 5) return setReverseError("Please enter a clear reason.");

    try {
      const reversed = await reverseOnApi({ id: reverseId, reason: reverseReason.trim() }).unwrap();
      setReverseId("");
      setReverseReason("");
      setMessage(`Expense ${reversed.reference} (${formatExpenseCurrency(reversed.amount)}) was reversed and no longer counts.`);
    } catch (reverseFailure) {
      setReverseError(getApiErrorMessage(reverseFailure));
    }
  }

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

      {message && <p role="status" className="rounded-lg bg-[#E8F3EA] p-3 text-sm text-[#1E5A3B]">{message}</p>}

      {/* Reverse a wrong expense */}
      {reverseItem && (
        <section className="space-y-3 rounded-xl border border-[#E7C2BD] bg-white p-4">
          <p className="text-sm font-semibold text-[#A34E45]">
            Reverse expense {reverseItem.reference}: {reverseItem.description} ({formatExpenseCurrency(reverseItem.amount)})
          </p>
          <p className="text-xs text-[#718075]">
            The expense is kept for records but no longer counts in totals, profit or the cash summary. Use this only for a mistake.
          </p>
          <textarea
            rows={2}
            value={reverseReason}
            onChange={(e) => setReverseReason(e.target.value)}
            placeholder="Reason (required)"
            aria-label="Reason for reversing"
            className="w-full rounded-lg border border-[#DCE4DC] p-2 text-sm"
          />
          {reverseError && <p role="alert" className="text-xs text-red-600">{reverseError}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={isReversing} onClick={handleReverse} className="h-10 rounded-lg bg-[#A34E45] px-4 text-xs font-semibold text-white">
              Reverse expense
            </button>
            <button type="button" onClick={() => setReverseId("")} className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-4 text-xs font-semibold text-[#26392B]">
              Keep it
            </button>
          </div>
        </section>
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
                  {item.reversed ? (
                    <span className="block text-xs font-semibold text-[#A34E45]">
                      Reversed — not counted
                      {item.reverseReason && (
                        <span className="block font-normal text-[#718075]">
                          {item.reversedBy && `${item.reversedBy}: `}
                          {item.reverseReason}
                        </span>
                      )}
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setReverseId(item.id);
                        setReverseReason("");
                        setReverseError("");
                        setMessage("");
                      }}
                      className="block text-xs font-semibold text-[#A34E45] hover:underline"
                    >
                      Reverse
                    </button>
                  )}
                </td>
                <td className="px-5 py-3">{item.paidVia}</td>
                <td className="px-5 py-3 font-semibold">{formatExpenseCurrency(item.amount)}</td>
                <td className="px-5 py-3 text-xs">
                  {item.receiptUrl ? <FileLink path={item.receiptUrl} label={item.receiptName ?? "View receipt"} /> : (item.receiptName ?? "—")}
                </td>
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