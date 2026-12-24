"use client";

import Link from "next/link";
import { useState } from "react";
import { Wallet } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatCashCurrency } from "@/data/payments/cashManagement";
import { todayISO } from "@/data/inventory/ledger";
import { formatDate } from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useCashDay } from "@/hooks/useCashClosures";

export default function PaymentsCashView() {
  const [date, setDate] = useState(todayISO());
  const [method, setMethod] = useState("All");
  const [type, setType] = useState("All");

  // GET /api/cash?date= (Module 13): the API adds up the day, opening cash comes from the last closed day.
  const { day, error } = useCashDay(date);
  const closed = day?.closure;

  const rows = (day?.transactions ?? []).filter(
    (item) =>
      (method === "All" || item.method === method) &&
      (type === "All" || item.type === type)
  );

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Finance", href: "/dashboard" },
          { label: "Payments & Cash" },
        ]}
        eyebrow="Payments & Cash"
        icon={Wallet}
        title="Payments & cash"
        description="All money in and out, built from sales, customer payments, supplier payments and expenses."
        actions={
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/payments?view=suppliers" className="inline-flex h-11 items-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold text-[#1E5A3B]">
              Supplier payments
            </Link>
            <Link href="/dashboard/credit-ledger" className="inline-flex h-11 items-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold text-[#1E5A3B]">
              Customer payments
            </Link>
            <Link href={`/dashboard/payments?view=close&date=${date}`} className="inline-flex h-11 items-center rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white">
              Close cash day
            </Link>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-semibold text-[#667368]">
          Day{" "}
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="ml-2 h-10 rounded-lg border border-[#DCE4DC] px-3 text-sm" />
        </label>
        {day &&
          (closed ? (
            <StatusBadge tone="success">Day closed by {closed.closedBy}</StatusBadge>
          ) : (
            <StatusBadge tone="warning">Day open</StatusBadge>
          ))}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ["Opening cash", day?.openingCash],
          ["Cash in", day?.cashIn],
          ["Cash out", day?.cashOut],
          ["Expected in till", day?.expectedTill],
          ["Cash sales", day?.cashSales],
          ["Bank receipts", day?.bankReceipts],
          ["Card receipts", day?.cardReceipts],
          ["Credit collections", day?.creditCollections],
        ].map(([label, value]) => (
          <section key={label} className="rounded-xl border border-[#DCE4DC] bg-white p-4">
            <p className="text-xs font-semibold text-[#718075]">{label}</p>
            <p className="mt-2 text-xl font-bold text-[#192B20]">{value === undefined ? "—" : formatCashCurrency(Number(value))}</p>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Filter by method" className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm">
          <option value="All">All methods</option>
          <option value="Cash">Cash</option>
          <option value="Bank">Bank</option>
          <option value="Card">Card</option>
        </select>
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type" className="h-10 rounded-lg border border-[#DCE4DC] bg-white px-3 text-sm">
          <option value="All">All types</option>
          {["Sale", "Credit payment", "Supplier payment", "Expense", "Refund", "Supplier refund"].map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {["Time", "Reference", "Type", "Party", "Method", "In", "Out"].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((item) => (
              <tr key={item.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-3 text-[#58695D]">{item.time || "—"}</td>
                <td className="px-5 py-3 font-semibold">{item.reference}</td>
                <td className="px-5 py-3">{item.type}</td>
                <td className="px-5 py-3">{item.party}</td>
                <td className="px-5 py-3">{item.method}</td>
                <td className="px-5 py-3 font-semibold text-[#287B4B]">{item.direction === "In" ? formatCashCurrency(item.amount) : ""}</td>
                <td className="px-5 py-3 font-semibold text-[#C15143]">{item.direction === "Out" ? formatCashCurrency(item.amount) : ""}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="py-12 text-center text-sm text-[#718075]">
                {error
                  ? getApiErrorMessage(error)
                  : !date
                    ? "Choose a day."
                    : day
                      ? `No money movements on ${formatDate(date)}.`
                      : "Loading money movements..."}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}