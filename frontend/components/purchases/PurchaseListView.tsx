"use client";

import Link from "next/link";
import { useState } from "react";
import { ShoppingCart, Plus, Search } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import {
  getPurchaseTotal,
  getPaymentStatus,
  formatPurchaseCurrency,
  type PurchaseStatus,
} from "@/data/purchases/purchases";
import { formatDate } from "@/lib/format";
import { usePurchaseList } from "@/hooks/usePurchaseList";
import { useSupplierList } from "@/hooks/useSupplierList";

const statusTones = { Draft: "warning", Received: "success", Cancelled: "neutral" } as const;
const paymentTones = { Unpaid: "danger", Partial: "warning", Paid: "success" } as const;

export default function PurchaseListView() {
  // Purchases and suppliers from the API (Modules 9 and 8), then the browser-saved demo records.
  const { purchases } = usePurchaseList();
  const { suppliers } = useSupplierList();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"All" | PurchaseStatus>("All");

  const supplierName = (id: string) =>
    suppliers.find((supplier) => supplier.id === id)?.name ?? "Unknown supplier";

  const rows = purchases
    .filter((purchase) => {
      const text = `${purchase.purchaseNumber} ${purchase.supplierInvoice} ${supplierName(purchase.supplierId)}`.toLowerCase();
      return text.includes(search.trim().toLowerCase()) && (status === "All" || purchase.status === status);
    })
    .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.purchaseNumber.localeCompare(a.purchaseNumber));

  const drafts = purchases.filter((purchase) => purchase.status === "Draft");

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Purchasing", href: "/dashboard" },
          { label: "Purchases" },
        ]}
        eyebrow="Purchasing"
        icon={ShoppingCart}
        title="Purchases"
        description="Supplier invoices. Drafts add no stock; receiving a purchase creates its batches."
        actions={
          <div className="flex flex-wrap gap-3">
            <Link href="/dashboard/suppliers" className="inline-flex h-11 items-center rounded-lg border border-[#DCE4DC] bg-white px-5 text-sm font-semibold text-[#1E5A3B]">
              Suppliers
            </Link>
            <Link href="/dashboard/purchases?view=new" className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]">
              <Plus size={17} /> New Purchase
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Drafts waiting to be received", value: String(drafts.length) },
          { label: "Value of drafts", value: formatPurchaseCurrency(drafts.reduce((total, item) => total + getPurchaseTotal(item), 0)) },
          {
            label: "Unpaid on received invoices",
            value: formatPurchaseCurrency(
              purchases
                .filter((item) => item.status === "Received")
                .reduce((total, item) => total + getPurchaseTotal(item) - item.paidAmount, 0)
            ),
          },
        ].map((card) => (
          <section key={card.label} className="rounded-xl border border-[#DCE4DC] bg-white p-5">
            <p className="text-xs font-semibold text-[#718075]">{card.label}</p>
            <p className="mt-2 text-2xl font-bold text-[#192B20]">{card.value}</p>
          </section>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search size={17} className="absolute left-3 top-3 text-[#879288]" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search purchase, invoice or supplier..."
            aria-label="Search purchases"
            className="h-11 w-full rounded-lg border border-[#DCE2D9] bg-white pl-10 pr-3 text-sm outline-none focus:border-[#287B4B]"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as "All" | PurchaseStatus)}
          aria-label="Filter by status"
          className="h-11 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm"
        >
          <option value="All">All statuses</option>
          <option value="Draft">Draft</option>
          <option value="Received">Received</option>
          <option value="Cancelled">Cancelled</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {["Purchase", "Supplier", "Invoice", "Date", "Items", "Total", "Payment", "Status"].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((purchase) => (
              <tr key={purchase.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-4">
                  <Link href={`/dashboard/purchases?view=details&id=${encodeURIComponent(purchase.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                    {purchase.purchaseNumber}
                  </Link>
                </td>
                <td className="px-5 py-4">
                  <Link href={`/dashboard/suppliers?view=details&id=${encodeURIComponent(purchase.supplierId)}`} className="hover:underline">
                    {supplierName(purchase.supplierId)}
                  </Link>
                </td>
                <td className="px-5 py-4 text-[#58695D]">{purchase.supplierInvoice}</td>
                <td className="px-5 py-4 whitespace-nowrap text-[#58695D]">{formatDate(purchase.invoiceDate)}</td>
                <td className="px-5 py-4">{purchase.items.length}</td>
                <td className="px-5 py-4 font-semibold">{formatPurchaseCurrency(getPurchaseTotal(purchase))}</td>
                <td className="px-5 py-4"><StatusBadge tone={paymentTones[getPaymentStatus(purchase)]}>{getPaymentStatus(purchase)}</StatusBadge></td>
                <td className="px-5 py-4"><StatusBadge tone={statusTones[purchase.status]}>{purchase.status}</StatusBadge></td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-12 text-center text-sm text-[#718075]">No purchases found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}