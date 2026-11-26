"use client";

import Link from "next/link";
import { useState } from "react";
import { Users, Plus, Search } from "lucide-react";

import PageHeader from "@/components/ui/PageHeader";
import StatusBadge from "@/components/ui/StatusBadge";
import { formatCustomerCurrency } from "@/data/customers/customers";
import { formatDate } from "@/lib/format";
import { useCustomers } from "@/hooks/useBusinessData";

export default function CustomersView() {
  const customers = useCustomers();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");

  const rows = customers.filter((customer) => {
    const text = `${customer.name} ${customer.phone} ${customer.area}`.toLowerCase();
    const matches =
      filter === "All" ||
      (filter === "Outstanding" ? customer.outstanding > 0 : customer.status === filter);
    return text.includes(search.trim().toLowerCase()) && matches;
  });

  const receivable = customers.reduce((total, customer) => total + Math.max(0, customer.outstanding), 0);

  return (
    <div className="space-y-7">
      <PageHeader
        breadcrumbs={[
          { label: "Sales", href: "/dashboard/pos" },
          { label: "Customers" },
        ]}
        eyebrow="Customer Management"
        icon={Users}
        title="Customers"
        description="Farmers and businesses. Totals and balances come from their sales and credit ledger."
        actions={
          <Link
            href="/dashboard/customers?view=new"
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#1E5A3B] px-5 text-sm font-semibold text-white hover:bg-[#16462D]"
          >
            <Plus size={17} /> Add Customer
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Customers", value: String(customers.length) },
          { label: "With outstanding balance", value: String(customers.filter((item) => item.outstanding > 0).length) },
          { label: "Total receivable", value: formatCustomerCurrency(receivable) },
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
            placeholder="Search by name, phone or area..."
            aria-label="Search customers"
            className="h-11 w-full rounded-lg border border-[#DCE2D9] bg-white pl-10 pr-3 text-sm outline-none focus:border-[#287B4B]"
          />
        </div>
        <select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter customers" className="h-11 rounded-lg border border-[#DCE2D9] bg-white px-3 text-sm">
          <option value="All">All customers</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
          <option value="Outstanding">Outstanding balance</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E1E4DD] bg-white">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-[#F2F0EC]">
            <tr>
              {["Customer", "Phone", "Area", "Total purchases", "Outstanding", "Last purchase", "Status"].map((heading) => (
                <th key={heading} className="px-5 py-4 text-xs font-bold uppercase tracking-wide text-[#44554A]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((customer) => (
              <tr key={customer.id} className="border-t border-[#EDF0EB]">
                <td className="px-5 py-4">
                  <Link href={`/dashboard/customers?view=details&id=${encodeURIComponent(customer.id)}`} className="font-semibold text-[#1E5A3B] hover:underline">
                    {customer.name}
                  </Link>
                </td>
                <td className="px-5 py-4 text-[#58695D]">{customer.phone}</td>
                <td className="px-5 py-4 text-[#58695D]">{customer.area}</td>
                <td className="px-5 py-4 font-semibold">{formatCustomerCurrency(customer.totalPurchases)}</td>
                <td className={`px-5 py-4 font-semibold ${customer.outstanding > 0 ? "text-[#A56811]" : "text-[#287B4B]"}`}>
                  {formatCustomerCurrency(customer.outstanding)}
                </td>
                <td className="px-5 py-4 text-[#58695D]">{customer.lastPurchase ? formatDate(customer.lastPurchase) : "—"}</td>
                <td className="px-5 py-4">
                  <StatusBadge tone={customer.status === "Active" ? "success" : "neutral"}>{customer.status}</StatusBadge>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={7} className="py-12 text-center text-sm text-[#718075]">No customers found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}