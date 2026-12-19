"use client";

import Link from "next/link";
import { CheckCircle2, Printer } from "lucide-react";

import SaleReceipt from "@/components/sales/SaleReceipt";
import { useSaleList } from "@/hooks/useSaleList";

/** Shown right after a sale is completed: receipt with print and "new sale". */
export default function CompleteSaleView({ saleId }: { saleId: string }) {
  // Sales from the API (Module 11), then the browser-saved demo sales.
  const { sales, isLoading } = useSaleList();
  const sale = sales.find((item) => item.id === saleId);

  // Wait for the sales from the API before saying "not found".
  if (!sale && isLoading) return null;

  if (!sale) {
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Sale not found</h1>
        <Link href="/dashboard/pos" className="text-sm font-semibold text-[#1E5A3B]">← Back to POS</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CFE4D2] bg-[#E8F3EA] p-4">
        <p className="flex items-center gap-2 text-sm font-semibold text-[#1E5A3B]">
          <CheckCircle2 size={18} /> Sale {sale.invoiceNumber} completed. Stock and records were updated.
        </p>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#1E5A3B] bg-white px-4 text-xs font-semibold text-[#1E5A3B]">
            <Printer size={15} /> Print receipt
          </button>
          <Link href="/dashboard/pos" className="inline-flex h-10 items-center rounded-lg bg-[#1E5A3B] px-4 text-xs font-semibold text-white">
            New sale
          </Link>
        </div>
      </div>

      <SaleReceipt sale={sale} />
    </div>
  );
}