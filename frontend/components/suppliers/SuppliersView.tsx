"use client";

import Link from "next/link";
import { useState } from "react";
import { Truck, Plus, Search } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatSupplierCurrency } from "@/data/suppliers/suppliers";
import { formatDate } from "@/lib/format";
import { useSuppliers } from "@/hooks/useSuppliers";
import { useAuthSession } from "@/hooks/useAuthSession";

export default function SuppliersView() {
  const suppliers = useSuppliers();
  const { can } = useAuthSession();
  // Purchase totals and payables are financial data: hidden from Inventory Staff.
  const canSeeMoney = can("payments.view");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");

  const rows = suppliers.filter((supplier) => {
    const text = `${supplier.name} ${supplier.phone} ${supplier.email ?? ""}`.toLowerCase();
    const matchesStatus =
      status === "All" ||
      (status === "Payable due" ? supplier.payable > 0 : supplier.status === status);

    return text.includes(search.trim().toLowerCase()) && matchesStatus;
  });

  const totalPayable = suppliers.reduce((total, supplier) => total + supplier.payable, 0);

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Purchasing", href: "/dashboard/purchases" },
          { label: "Suppliers" },
        ]}
        eyebrow="Supplier Management"
        icon={Truck}
        title="Suppliers"
        description={
          canSeeMoney
            ? "Contacts, purchase history, products supplied and what the shop owes each supplier."
            : "Supplier contacts and the products they supply."
        }
        actions={
          can("purchases.view") && (
            <Link
              href="/dashboard/suppliers?view=new"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]"
            >
              <Plus size={17} /> Add Supplier
            </Link>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Suppliers", value: String(suppliers.length) },
          { label: "Active", value: String(suppliers.filter((item) => item.status === "Active").length) },
          ...(canSeeMoney ? [{ label: "Total payable", value: formatSupplierCurrency(totalPayable) }] : []),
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
            placeholder="Search by name, phone or email..."
            aria-label="Search suppliers"
            className="h-11 w-full rounded-lg border border-[#DCE2D9] bg-white pl-10 pr-3 text-sm outline-none focus:border-[#287B4B]"
          />
        </div>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          aria-label="Filter suppliers"
          className="h-11 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm"
        >
          <option value="All">All suppliers</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          {canSeeMoney && <option value="Payable due">Payable due</option>}
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {[
                "Supplier",
                "Phone",
                "Products supplied",
                ...(canSeeMoney ? ["Total purchases", "Payable"] : []),
                "Last purchase",
                "Status",
              ].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((supplier) => (
              <tr key={supplier.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-4">
                  <Link
                    href={`/dashboard/suppliers?view=details&id=${encodeURIComponent(supplier.id)}`}
                    className="font-semibold text-[#1E5A3B] hover:underline"
                  >
                    {supplier.name}
                  </Link>
                </td>
                <td className="px-5 py-4 text-[#58695D]">{supplier.phone}</td>
                <td className="px-5 py-4">{supplier.productIds.length}</td>
                {canSeeMoney && (
                  <>
                    <td className="px-5 py-4 font-semibold">{formatSupplierCurrency(supplier.totalPurchases)}</td>
                    <td className={`px-5 py-4 font-semibold ${supplier.payable > 0 ? "text-[#A56811]" : "text-[#287B4B]"}`}>
                      {formatSupplierCurrency(supplier.payable)}
                    </td>
                  </>
                )}
                <td className="px-5 py-4 text-[#58695D]">
                  {supplier.lastPurchase ? formatDate(supplier.lastPurchase) : "—"}
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap gap-1">
                    <StatusBadge tone={supplier.status === "Active" ? "success" : "neutral"}>
                      {supplier.status}
                    </StatusBadge>
                    {canSeeMoney && supplier.payable > 0 && <StatusBadge tone="warning">Payable due</StatusBadge>}
                  </div>
                </td>
              </tr>
            ))}

            {rows.length === 0 && (
              <tr>
                <td colSpan={canSeeMoney ? 7 : 5} className="py-12 text-center text-sm text-[#718075]">
                  No suppliers found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {canSeeMoney && (
        <p className="text-center text-xs text-[#919D92]">
          Totals and payables are calculated from received purchases and supplier payments.
        </p>
      )}
    </div>
  );
}