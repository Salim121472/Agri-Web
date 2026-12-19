"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Printer, Search } from "lucide-react";

import SaleReceipt from "./SaleReceipt";
import StatusBadge from "@/components/ui/StatusBadge";
import {
  cancelSale,
  getSaleTotal,
  formatSaleCurrency,
} from "@/data/sales/sales";
import { logAudit } from "@/data/audit-logs/auditLogs";
import { formatDate } from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useSaleList } from "@/hooks/useSaleList";
import { useCancelSaleMutation } from "@/redux/services/salesApi";

export default function SalesHistoryView({ saleId }: { saleId?: string }) {
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales, apiIds, isLoading } = useSaleList();
  const [cancelOnApi, { isLoading: isCancelling }] = useCancelSaleMutation();
  const { session, can } = useAuthSession();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const selected = sales.find((sale) => sale.id === saleId);

  /** Database sale: POST /api/sales/:id/cancel. Demo sale: cancelled in the browser as before. */
  async function handleCancel(id: string) {
    setError("");

    if (!apiIds.has(id)) {
      const result = cancelSale(id, reason, session?.name ?? "Unknown");
      setError(result ?? "");
      return;
    }

    if (reason.trim().length < 5) return setError("Please enter a clear cancellation reason.");
    try {
      const cancelled = await cancelOnApi({ id, reason: reason.trim() }).unwrap();
      logAudit(session?.name ?? "Unknown", "Sale cancelled", `${cancelled.invoiceNumber} (${formatSaleCurrency(cancelled.total)}): ${reason.trim()}`);
    } catch (cancelError) {
      setError(getApiErrorMessage(cancelError));
    }
  }

  if (saleId) {
    // Wait for the sales from the API before saying "not found".
    if (!selected && isLoading) return null;

    if (!selected) {
      return (
        <div className="space-y-4">
          <h1 className="text-xl font-semibold">Sale not found</h1>
          <Link href="/dashboard/pos?view=sales" className="text-sm font-semibold text-[#1E5A3B]">← Back to sales</Link>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard/pos?view=sales" className="inline-flex items-center gap-2 text-xs font-semibold text-[#1E5A3B]">
            <ArrowLeft size={16} /> Back to sales
          </Link>
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-xs font-semibold text-[#1E5A3B]">
            <Printer size={15} /> Print receipt
          </button>
        </div>

        <SaleReceipt sale={selected} />

        {selected.status === "Cancelled" && (
          <p className="no-print mx-auto max-w-[420px] text-xs text-[#58695D]">
            Cancelled by {selected.cancelledBy}: {selected.cancelReason}. Stock was returned to the original batches
            {selected.paymentMethod === "Credit" ? " and the credit entry was reversed" : " and the payment is shown as a refund"}.
          </p>
        )}

        {selected.status === "Completed" && selected.orderNumber && (
          <p className="no-print mx-auto max-w-[420px] text-xs text-[#58695D]">
            This sale came from online order {selected.orderNumber}. To reverse it, mark the order Returned in Online Orders.
          </p>
        )}

        {selected.status === "Completed" && !selected.orderNumber && can("sales.cancel") && (
          <section className="no-print mx-auto max-w-[420px] space-y-3 rounded-xl border border-[#E7C2BD] bg-white p-4">
            <p className="text-sm font-semibold text-[#A34E45]">Cancel this sale</p>
            <p className="text-xs text-[#718075]">
              The sale is kept for records. Stock goes back to the same batches, credit is reversed and money taken becomes a refund.
            </p>
            <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" className="w-full rounded-lg border border-[#DCE4DC] p-2 text-sm" />
            {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
            <button
              type="button"
              disabled={isCancelling}
              onClick={() => handleCancel(selected.id)}
              className="h-10 rounded-lg bg-[#A34E45] px-4 text-xs font-semibold text-white"
            >
              Cancel sale
            </button>
          </section>
        )}
      </div>
    );
  }

  const rows = sales.filter((sale) => {
    const text = `${sale.invoiceNumber} ${sale.customerName}`.toLowerCase();
    return text.includes(search.trim().toLowerCase()) && (status === "All" || sale.status === status);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/dashboard/pos" className="text-xs font-semibold text-[#1E5A3B] hover:underline">← Back to POS</Link>
          <h1 className="mt-3 text-[26px] font-semibold tracking-tight text-[#192B20]">Sales history</h1>
          <p className="mt-1 text-xs text-[#718075]">Every completed and cancelled sale. Sales are never deleted.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={17} className="absolute left-3 top-3 text-[#879288]" />
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice or customer..." aria-label="Search sales" className="h-11 w-full rounded-lg border border-[#DCE2D9] bg-white pl-10 pr-3 text-sm" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter sales" className="h-11 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm">
          <option value="All">All sales</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {["Invoice", "Date", "Customer", "Items", "Total", "Payment", "Cashier", "Status"].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((sale) => (
              <tr key={sale.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-4">
                  <Link href={`/dashboard/pos?view=sales&id=${encodeURIComponent(sale.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">{sale.invoiceNumber}</Link>
                </td>
                <td className="px-5 py-4 whitespace-nowrap">{formatDate(sale.date)} {sale.time}</td>
                <td className="px-5 py-4">{sale.customerName}</td>
                <td className="px-5 py-4">{sale.items.reduce((total, item) => total + item.quantity, 0)}</td>
                <td className="px-5 py-4 font-semibold">{formatSaleCurrency(getSaleTotal(sale))}</td>
                <td className="px-5 py-4">{sale.paymentMethod}</td>
                <td className="px-5 py-4">{sale.cashier}</td>
                <td className="px-5 py-4"><StatusBadge tone={sale.status === "Completed" ? "success" : "neutral"}>{sale.status}</StatusBadge></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="py-12 text-center text-sm text-[#718075]">No sales yet. Complete a sale in the POS.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}